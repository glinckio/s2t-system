import { HealthResponse } from '@s2t/shared';
import type { Response } from 'express';
import { vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { HealthController } from './health.controller.js';

const res = () =>
  ({ status: vi.fn() }) as unknown as Response & { status: ReturnType<typeof vi.fn> };
const prisma = (query: () => Promise<unknown>) =>
  ({ $queryRaw: vi.fn(query) }) as unknown as PrismaService;

describe('HealthController', () => {
  it('returns a valid liveness payload', () => {
    const result = new HealthController(prisma(() => Promise.resolve(1))).check();
    expect(HealthResponse.parse(result).status).toBe('ok');
  });

  it('is ready when the database answers', async () => {
    const r = res();
    const result = await new HealthController(prisma(() => Promise.resolve(1))).ready(r);
    expect(result.status).toBe('ok');
    expect(r.status).not.toHaveBeenCalled();
  });

  it('answers 503 when the database is down', async () => {
    const r = res();
    const result = await new HealthController(
      prisma(() => Promise.reject(new Error('ECONNREFUSED'))),
    ).ready(r);
    expect(result.status).toBe('error');
    expect(r.status).toHaveBeenCalledWith(503);
  });
});
