import { describe, expect, it } from 'vitest';
import { isSideSwitchDue, sideSwitchInterval } from './sides.js';

describe('side switch', () => {
  it('uses 7 for sets to 21 and 5 for shorter sets', () => {
    expect(sideSwitchInterval(21)).toBe(7);
    expect(sideSwitchInterval(25)).toBe(7);
    expect(sideSwitchInterval(15)).toBe(5);
  });

  it('is due on multiples of the interval', () => {
    expect(isSideSwitchDue({ a: 4, b: 3 }, 21, false)).toBe(true);
    expect(isSideSwitchDue({ a: 10, b: 4 }, 21, false)).toBe(true);
    expect(isSideSwitchDue({ a: 4, b: 4 }, 21, false)).toBe(false);
    expect(isSideSwitchDue({ a: 3, b: 2 }, 15, false)).toBe(true);
    expect(isSideSwitchDue({ a: 0, b: 0 }, 21, false)).toBe(false);
  });

  it('is never due once the set is over', () => {
    expect(isSideSwitchDue({ a: 21, b: 14 }, 21, true)).toBe(false);
  });
});
