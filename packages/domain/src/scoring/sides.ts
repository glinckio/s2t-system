import type { SetScore } from './types.js';

/**
 * Points at which the teams switch sides: once per set, when the first team reaches the
 * middle of the set (11 in a set to 21, 8 in a set to 15). No other switch in that set.
 */
export function sideSwitchPoint(target: number): number {
  return Math.floor(target / 2) + 1;
}

/**
 * True when the point that turned `before` into `after` (same set) made the first team
 * reach the switch point. Later points in the set never trigger it again.
 */
export function isSideSwitchDue(
  before: SetScore,
  after: SetScore,
  target: number,
  setFinished: boolean,
): boolean {
  if (setFinished) return false;
  const point = sideSwitchPoint(target);
  return Math.max(before.a, before.b) < point && Math.max(after.a, after.b) >= point;
}
