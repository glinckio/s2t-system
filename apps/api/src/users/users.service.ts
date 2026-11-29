import { Injectable } from '@nestjs/common';
import type { CreateUserRequest, UpdateUserRequest } from '@s2t/shared';
import { hashPassword } from '../auth/password.js';
import { conflict, notFound, unprocessable } from '../common/app-exception.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';

const userSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  active: true,
  createdAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.user.findMany({
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
      select: userSelect,
    });
  }

  async create(input: CreateUserRequest) {
    try {
      return await this.prisma.user.create({
        data: {
          email: input.email,
          name: input.name,
          role: input.role,
          passwordHash: await hashPassword(input.password),
        },
        select: userSelect,
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('EMAIL_TAKEN', { email: input.email });
      throw error;
    }
  }

  async update(id: string, input: UpdateUserRequest, actorId: string) {
    // An admin cannot lock themself out (deactivate or demote own account).
    if (id === actorId && (input.active === false || (input.role && input.role !== 'ADMIN'))) {
      throw unprocessable('CANNOT_MODIFY_SELF');
    }
    const exists = await this.prisma.user.count({ where: { id } });
    if (!exists) throw notFound('user');

    const { password, ...fields } = input;
    const user = await this.prisma.user.update({
      where: { id },
      data: { ...fields, ...(password ? { passwordHash: await hashPassword(password) } : {}) },
      select: userSelect,
    });
    // Deactivation or password change ends every session of that user.
    if (input.active === false || password) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return user;
  }
}
