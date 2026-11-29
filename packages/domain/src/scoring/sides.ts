import type { SetScore } from './types.js';

/**
 * Beach volleyball side switch interval: every 7 points in sets played to 21,
 * every 5 points in shorter sets (e.g. the deciding set to 15).
 */
export function sideSwitchInterval(target: number): number {
  return target >= 21 ? 7 : 5;
}

/**
 * True when the teams must switch sides right now: the sum of points is a positive
 * multiple of the interval and the set is not over yet.
 */
export function isSideSwitchDue(set: SetScore, target: number, setFinished: boolean): boolean {
  if (setFinished) return false;
  const total = set.a + set.b;
  return total > 0 && total % sideSwitchInterval(target) === 0;
}
