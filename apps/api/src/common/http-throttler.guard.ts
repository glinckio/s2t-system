import { type ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AuthenticatedRequest } from './decorators.js';

/**
 * Rate limits HTTP routes only (socket messages are read-only room joins, capped per socket).
 *
 * Logged-in users are counted per account, anonymous visitors per IP. At the venue every
 * scorekeeper and spectator shares one public IP (same Wi-Fi), and behind the web proxy the
 * API may see one IP for everybody; per-account keys keep one busy court from blocking another.
 * Must run after AuthGuard (registered right after it in AuthModule) so `request.user` is set.
 */
@Injectable()
export class HttpThrottlerGuard extends ThrottlerGuard {
  override canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return Promise.resolve(true);
    return super.canActivate(context);
  }

  protected override getTracker(req: Record<string, unknown>): Promise<string> {
    const { user, ip } = req as unknown as AuthenticatedRequest;
    return Promise.resolve(user ? `user:${user.id}` : `ip:${ip ?? 'unknown'}`);
  }
}
