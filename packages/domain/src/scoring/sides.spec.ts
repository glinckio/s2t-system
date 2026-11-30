import { describe, expect, it } from 'vitest';
import { isSideSwitchDue, sideSwitchPoint } from './sides.js';

describe('side switch', () => {
  it('happens at the middle of the set', () => {
    expect(sideSwitchPoint(21)).toBe(11);
    expect(sideSwitchPoint(15)).toBe(8);
    expect(sideSwitchPoint(25)).toBe(13);
  });

  it('is due when the first team reaches 11', () => {
    expect(isSideSwitchDue({ a: 10, b: 4 }, { a: 11, b: 4 }, 21, false)).toBe(true);
    expect(isSideSwitchDue({ a: 9, b: 10 }, { a: 9, b: 11 }, 21, false)).toBe(true);
    expect(isSideSwitchDue({ a: 7, b: 6 }, { a: 8, b: 6 }, 15, false)).toBe(true);
  });

  it('happens only once per set', () => {
    expect(isSideSwitchDue({ a: 11, b: 4 }, { a: 11, b: 5 }, 21, false)).toBe(false);
    expect(isSideSwitchDue({ a: 11, b: 10 }, { a: 11, b: 11 }, 21, false)).toBe(false);
    expect(isSideSwitchDue({ a: 3, b: 3 }, { a: 4, b: 3 }, 21, false)).toBe(false);
    expect(isSideSwitchDue({ a: 0, b: 0 }, { a: 0, b: 0 }, 21, false)).toBe(false);
  });

  it('is never due once the set is over', () => {
    expect(isSideSwitchDue({ a: 10, b: 0 }, { a: 11, b: 0 }, 11, true)).toBe(false);
  });
});
