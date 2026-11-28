import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { UserRole } from '@s2t/shared';
import type { Request } from 'express';

export const IS_PUBLIC = 'isPublic';
export const ROLES = 'roles';

/** Skips authentication for the route or controller. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Restricts the route to the given roles (authentication is always required). */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES, roles);

export interface RequestUser {
  id: string;
  role: UserRole;
}

export type AuthenticatedRequest = Request & { user?: RequestUser };

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): RequestUser => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    return request.user!;
  },
);
