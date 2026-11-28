import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@s2t/shared';
import { AppException } from '../common/app-exception.js';
import { type AuthenticatedRequest, IS_PUBLIC, ROLES } from '../common/decorators.js';
import { AuthService } from './auth.service.js';
import { ACCESS_COOKIE } from './cookies.js';

/**
 * Global guard: every route requires a valid access token (cookie or Bearer header)
 * unless marked @Public(). @Roles() further restricts by role.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // The realtime gateway is public and read-only; only HTTP routes are authenticated.
    if (context.getType() !== 'http') return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = extractToken(request);
    if (!token) throw new AppException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED');

    try {
      const payload = await this.auth.verifyAccessToken(token);
      request.user = { id: payload.sub, role: payload.role };
    } catch {
      throw new AppException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED');
    }

    const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES, targets);
    if (roles && !roles.includes(request.user.role)) {
      throw new AppException(HttpStatus.FORBIDDEN, 'FORBIDDEN');
    }
    return true;
  }
}

function extractToken(request: AuthenticatedRequest): string | undefined {
  const header = request.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  const cookie = (request.cookies as Record<string, unknown> | undefined)?.[ACCESS_COOKIE];
  return typeof cookie === 'string' ? cookie : undefined;
}
