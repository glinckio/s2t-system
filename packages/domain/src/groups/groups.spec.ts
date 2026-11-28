import { describe, expect, it } from 'vitest';
import { expectDomainError } from '../test-utils.js';
import { distributeIntoGroups, groupLabel, roundRobinRounds } from './groups.js';

/** Deterministic pseudo-random generator for reproducible draws. */
function seededRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 2 ** 32;
    return s / 2 ** 32;
  };
}

const teams = (n: number, seeded = 0) =>
  Array.from({ length: n }, (_, i) => ({ id: `T${i + 1}`, seed: i < seeded ? i + 1 : null }));

describe('groupLabel', () => {
  it('uses letters, then double letters', () => {
    expect([0, 1, 25, 26, 27].map(groupLabel)).toEqual(['A', 'B', 'Z', 'AA', 'AB']);
  });
});

describe('distributeIntoGroups', () => {
  it('spreads seeds in serpentine order', () => {
    const groups = distributeIntoGroups(teams(8, 8), 2);
    expect(groups).toEqual([
      ['T1', 'T4', 'T5', 'T8'],
      ['T2', 'T3', 'T6', 'T7'],
    ]);
  });

  it('keeps group sizes within 1 and uses every team once', () => {
    const input = teams(11, 3);
    const groups = distributeIntoGroups(input, 3, seededRng(42));
    const sizes = groups.map((g) => g.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect(groups.flat().sort()).toEqual(input.map((t) => t.id).sort());
  });

  it('places top seeds in different groups', () => {
    const groups = distributeIntoGroups(teams(9, 3), 3, seededRng(1));
    expect(groups.map((g) => g[0])).toEqual(['T1', 'T2', 'T3']);
  });

  it('is reproducible with the same rng seed', () => {
    const a = distributeIntoGroups(teams(10), 2, seededRng(7));
    const b = distributeIntoGroups(teams(10), 2, seededRng(7));
    expect(a).toEqual(b);
  });

  it('validates group count and team count', () => {
    expectDomainError(() => distributeIntoGroups(teams(4), 0), 'GROUPS_INVALID_COUNT');
    expectDomainError(() => distributeIntoGroups(teams(4), 1.5), 'GROUPS_INVALID_COUNT');
    const err = expectDomainError(
      () => distributeIntoGroups(teams(5), 3),
      'GROUPS_NOT_ENOUGH_TEAMS',
    );
    expect(err.details).toEqual({ teams: 5, required: 6 });
  });
});

describe('roundRobinRounds', () => {
  const allPairs = (ids: string[]) =>
    ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b].sort().join('-'))).sort();

  it.each([2, 3, 4, 5, 6, 7, 8])('every pair meets exactly once (%i teams)', (n) => {
    const ids = teams(n).map((t) => t.id);
    const rounds = roundRobinRounds(ids);
    expect(rounds).toHaveLength(n % 2 === 0 ? n - 1 : n);
    const played = rounds.flatMap((r) => r.pairs.map((p) => [...p].sort().join('-'))).sort();
    expect(played).toEqual(allPairs(ids));
  });

  it('no team plays twice in a round; odd count gets one bye per round', () => {
    const ids = teams(5).map((t) => t.id);
    const rounds = roundRobinRounds(ids);
    for (const round of rounds) {
      const inRound = round.pairs.flat();
      expect(new Set(inRound).size).toBe(inRound.length);
      expect(round.bye).not.toBeNull();
      expect(inRound).not.toContain(round.bye);
    }
    expect(new Set(rounds.map((r) => r.bye)).size).toBe(5);
  });

  it('returns nothing for fewer than 2 teams', () => {
    expect(roundRobinRounds(['T1'])).toEqual([]);
  });
});
