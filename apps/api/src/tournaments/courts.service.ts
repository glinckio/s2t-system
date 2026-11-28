import { Injectable } from '@nestjs/common';
import type { CourtRequest } from '@s2t/shared';
import { conflict, notFound } from '../common/app-exception.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class CourtsService {
  constructor(private readonly prisma: PrismaService) {}

  list(tournamentId: string) {
    return this.prisma.court.findMany({ where: { tournamentId }, orderBy: { sortOrder: 'asc' } });
  }

  async create(tournamentId: string, input: CourtRequest) {
    const exists = await this.prisma.tournament.count({ where: { id: tournamentId } });
    if (!exists) throw notFound('tournament');
    await this.assertScorekeeper(input.scorekeeperId);
    return this.withUniqueName(input.name, () =>
      this.prisma.court.create({ data: { tournamentId, ...input } }),
    );
  }

  async update(id: string, input: CourtRequest) {
    await this.assertScorekeeper(input.scorekeeperId);
    return this.withUniqueName(input.name, () =>
      this.prisma.court.update({ where: { id }, data: input }),
    );
  }

  async remove(id: string): Promise<void> {
    // Matches keep existing with court = null (onDelete: SetNull) and show up as unassigned.
    await this.prisma.court.delete({ where: { id } });
  }

  private async assertScorekeeper(userId: string | null | undefined): Promise<void> {
    if (!userId) return;
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw notFound('user');
  }

  private async withUniqueName<T>(name: string, run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('COURT_NAME_TAKEN', { name });
      throw error;
    }
  }
}
