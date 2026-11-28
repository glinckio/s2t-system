import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { AppException } from '../common/app-exception.js';
import { ENV, type Env } from '../config/env.js';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Cloudflare Turnstile verification. Disabled when no secret is configured (dev/test). */
@Injectable()
export class CaptchaService {
  private readonly logger = new Logger(CaptchaService.name);

  constructor(@Inject(ENV) private readonly env: Env) {}

  async verify(token: string | undefined, remoteIp: string | undefined): Promise<void> {
    const secret = this.env.TURNSTILE_SECRET_KEY;
    if (!secret) return;
    if (!token) throw new AppException(HttpStatus.BAD_REQUEST, 'CAPTCHA_FAILED');

    const body = new URLSearchParams({ secret, response: token });
    if (remoteIp) body.set('remoteip', remoteIp);

    try {
      const res = await fetch(VERIFY_URL, {
        method: 'POST',
        body,
        signal: AbortSignal.timeout(5000),
      });
      const data = (await res.json()) as { success?: boolean };
      if (data.success === true) return;
    } catch (error) {
      this.logger.warn(`Turnstile verification failed: ${String(error)}`);
    }
    throw new AppException(HttpStatus.BAD_REQUEST, 'CAPTCHA_FAILED');
  }
}
