import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { HealthResponse } from '@s2t/shared';
import type { Response } from 'express';
import { Public } from '../common/decorators.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DB_TIMEOUT_MS = 2000;

@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Liveness: the process answers (used by the host to restart a stuck container). */
  @Get()
  check(): HealthResponse {
    return payload('ok');
  }

  /** Readiness: the database answers too (point the uptime monitor here). 503 otherwise. */
  @Get('ready')
  async ready(@Res({ passthrough: true }) res: Response): Promise<HealthResponse> {
    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), DB_TIMEOUT_MS)),
      ]);
      return payload('ok');
    } catch {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
      return payload('error');
    }
  }
}

function payload(status: HealthResponse['status']): HealthResponse {
  return { status, uptime: process.uptime(), timestamp: new Date().toISOString() };
}
