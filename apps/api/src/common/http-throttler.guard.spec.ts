import { describe, expect, it } from 'vitest';
import { HttpThrottlerGuard } from './http-throttler.guard.js';

/** Exposes the protected tracker without booting Nest. */
class TestGuard extends HttpThrottlerGuard {
  constructor() {
    super({ throttlers: [] }, {} as never, {} as never);
  }
  tracker(req: Record<string, unknown>) {
    return this.getTracker(req);
  }
}

describe('HttpThrottlerGuard tracker', () => {
  const guard = new TestGuard();

  it('counts logged-in users per account, whatever their IP', async () => {
    const a = await guard.tracker({ ip: '200.1.1.1', user: { id: 'u1', role: 'SCOREKEEPER' } });
    const b = await guard.tracker({ ip: '200.1.1.1', user: { id: 'u2', role: 'SCOREKEEPER' } });
    expect(a).toBe('user:u1');
    expect(b).toBe('user:u2');
  });

  it('counts anonymous visitors per IP', async () => {
    expect(await guard.tracker({ ip: '200.1.1.1' })).toBe('ip:200.1.1.1');
  });
});
