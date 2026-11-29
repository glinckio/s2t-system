import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import type { AuthenticatedRequest } from './decorators.js';

const SLOW_MS = 1000;
const logger = new Logger('HTTP');

/**
 * Logs failed (5xx) and slow requests: method, path (no query string), status, duration,
 * user id. Never bodies, cookies or query strings (they may carry personal data).
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = performance.now();
  res.on('finish', () => {
    const ms = Math.round(performance.now() - start);
    if (res.statusCode < 500 && ms < SLOW_MS) return;
    const entry = {
      method: req.method,
      path: req.path,
      status: res.statusCode,
      ms,
      user: (req as AuthenticatedRequest).user?.id,
    };
    if (res.statusCode >= 500) logger.error(entry);
    else logger.warn(entry);
  });
  next();
}
