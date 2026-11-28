import { createHash, randomBytes } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser, UserRole } from '@s2t/shared';
import { AppException } from '../common/app-exception.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { getDummyHash, verifyPassword } from './password.js';

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
}

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async login(email: string, password: string): Promise<{ user: AuthUser; tokens: IssuedTokens }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Always run argon2 so response time does not reveal whether the email exists.
    const valid = await verifyPassword(user?.passwordHash ?? (await getDummyHash()), password);
    if (!user || !valid || !user.active) {
      throw new AppException(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS');
    }
    return { user: toAuthUser(user), tokens: await this.issueTokens(user.id, user.role) };
  }

  /** Rotates the refresh token. Reusing a revoked token revokes every session of the user. */
  async refresh(
    refreshToken: string | undefined,
  ): Promise<{ user: AuthUser; tokens: IssuedTokens }> {
    if (!refreshToken) throw new AppException(HttpStatus.UNAUTHORIZED, 'INVALID_REFRESH_TOKEN');

    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(refreshToken) },
      include: { user: true },
    });
    if (!stored) throw new AppException(HttpStatus.UNAUTHORIZED, 'INVALID_REFRESH_TOKEN');

    if (stored.revokedAt) {
      await this.revokeAll(stored.userId);
      throw new AppException(HttpStatus.UNAUTHORIZED, 'INVALID_REFRESH_TOKEN');
    }
    if (stored.expiresAt <= new Date() || !stored.user.active) {
      throw new AppException(HttpStatus.UNAUTHORIZED, 'INVALID_REFRESH_TOKEN');
    }

    // Conditional update guards against two concurrent refreshes with the same token.
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) {
      await this.revokeAll(stored.userId);
      throw new AppException(HttpStatus.UNAUTHORIZED, 'INVALID_REFRESH_TOKEN');
    }

    return {
      user: toAuthUser(stored.user),
      tokens: await this.issueTokens(stored.user.id, stored.user.role),
    };
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async me(userId: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.active) throw new AppException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED');
    return toAuthUser(user);
  }

  verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    return this.jwt.verifyAsync<AccessTokenPayload>(token);
  }

  private async issueTokens(userId: string, role: UserRole): Promise<IssuedTokens> {
    const accessToken = await this.jwt.signAsync({
      sub: userId,
      role,
    } satisfies AccessTokenPayload);
    const refreshToken = randomBytes(32).toString('base64url');
    const refreshExpiresAt = new Date(Date.now() + this.env.REFRESH_TTL_DAYS * 86_400_000);
    await this.prisma.refreshToken.create({
      data: { userId, tokenHash: sha256(refreshToken), expiresAt: refreshExpiresAt },
    });
    return { accessToken, refreshToken, refreshExpiresAt };
  }

  private async revokeAll(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

function toAuthUser(user: { id: string; email: string; name: string; role: UserRole }): AuthUser {
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}
