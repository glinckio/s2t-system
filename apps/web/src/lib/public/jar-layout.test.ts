import { describe, expect, it } from 'vitest';
import { jarLayout } from './jar-layout';

describe('jarLayout', () => {
  it('returns one ball per athlete, all inside the jar', () => {
    for (const count of [1, 4, 30, 95, 250]) {
      const balls = jarLayout(count);
      expect(balls).toHaveLength(count);
      for (const ball of balls) {
        expect(ball.left).toBeGreaterThanOrEqual(0);
        expect(ball.left + ball.size).toBeLessThanOrEqual(100);
        expect(ball.bottom + ball.size).toBeLessThanOrEqual(100);
      }
    }
  });

  it('shrinks the balls as the jar fills up', () => {
    const [few] = jarLayout(10);
    const [many] = jarLayout(200);
    expect(few!.size).toBeGreaterThan(many!.size);
  });

  it('is empty without athletes', () => {
    expect(jarLayout(0)).toEqual([]);
  });
});
