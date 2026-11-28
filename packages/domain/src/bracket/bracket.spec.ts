import { describe, expect, it } from 'vitest';
import type { StandingRow } from '../standings/standings.js';
import { expectDomainError } from '../test-utils.js';
import { bracketSeedOrder, buildFirstRound, rankQualifiers, type Qualifier } from './bracket.js';

const row = (teamId: string, wins: number, played = 3, pf = 60, pa = 60): StandingRow => ({
  teamId,
  rank: 0,
  played,
  wins,
  losses: played - wins,
  setsWon: wins,
  setsLost: played - wins,
  pointsFor: pf,
  pointsAgainst: pa,
  tiedByDraw: false,
});

const q = (teamId: string, groupIndex: number, position: number): Qualifier => ({
  teamId,
  groupIndex,
  position,
  wins: 0,
  played: 0,
  pointsFor: 0,
  pointsAgainst: 0,
});

describe('bracketSeedOrder', () => {
  it('builds standard seeding', () => {
    expect(bracketSeedOrder(2)).toEqual([1, 2]);
    expect(bracketSeedOrder(4)).toEqual([1, 4, 2, 3]);
    expect(bracketSeedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });

  it('rejects non power of 2', () => {
    expect(() => bracketSeedOrder(6)).toThrow(RangeError);
    expect(() => bracketSeedOrder(1)).toThrow(RangeError);
  });
});

describe('rankQualifiers', () => {
  it('orders by position, then win rate, then point ratio, then group', () => {
    const groups = [
      [row('A1', 3, 3), row('A2', 2, 3, 70, 50), row('A3', 0)],
      [row('B1', 2, 2), row('B2', 1, 2), row('B3', 0, 2)],
      [row('C1', 3, 3, 63, 40), row('C2', 2, 3, 70, 60), row('C3', 0)],
    ];
    const ranked = rankQualifiers(groups, 2).map((x) => x.teamId);
    // 1sts all 100%: C1 best ratio (63/40); A1 and B1 equal (60/60) → group order.
    // 2nds: A2 and C2 67% (A2 better ratio), B2 50%.
    expect(ranked).toEqual(['C1', 'A1', 'B1', 'A2', 'C2', 'B2']);
  });

  it('handles zero denominators (no points conceded, no matches played)', () => {
    const groups = [
      [row('A1', 1, 1, 21, 0)],
      [row('B1', 1, 1, 21, 5)],
      [row('C1', 0, 0, 0, 0)],
      [row('D1', 1, 1, 21, 0)],
    ];
    // A1 and D1 infinite ratio (tie → group order), B1 finite, C1 never played.
    expect(rankQualifiers(groups, 1).map((x) => x.teamId)).toEqual(['A1', 'D1', 'B1', 'C1']);
  });

  it('validates qualifiers', () => {
    expectDomainError(
      () => rankQualifiers([[row('A1', 1)], [row('B1', 1), row('B2', 0)]], 2),
      'BRACKET_QUALIFIERS_EXCEED_GROUP',
    );
    expectDomainError(() => rankQualifiers([[row('A1', 1)]], 1), 'BRACKET_NOT_ENOUGH_QUALIFIERS');
  });
});

describe('buildFirstRound', () => {
  it('pairs 1st vs 2nd of other group with 2 groups', () => {
    const round = buildFirstRound([q('1A', 0, 1), q('1B', 1, 1), q('2A', 0, 2), q('2B', 1, 2)]);
    expect(round.size).toBe(4);
    expect(round.pairs.map((p) => [p.a.teamId, p.b?.teamId])).toEqual([
      ['1A', '2B'],
      ['1B', '2A'],
    ]);
  });

  it('gives byes to top seeds when not a power of 2', () => {
    const seeded = [
      q('S1', 0, 1),
      q('S2', 1, 1),
      q('S3', 2, 1),
      q('S4', 0, 2),
      q('S5', 1, 2),
      q('S6', 2, 2),
    ];
    const round = buildFirstRound(seeded);
    expect(round.size).toBe(8);
    const byes = round.pairs.filter((p) => p.b === null).map((p) => p.a.teamId);
    expect(byes).toEqual(['S1', 'S2']);
  });

  it('swaps opponents to avoid same-group first-round match', () => {
    // seeds 3 (group 2) vs 6 (group 2) would clash; swap with 5 (another 2nd place).
    const seeded = [
      q('S1', 0, 1),
      q('S2', 1, 1),
      q('S3', 2, 1),
      q('S4', 0, 2),
      q('S5', 1, 2),
      q('S6', 2, 2),
    ];
    const round = buildFirstRound(seeded);
    for (const pair of round.pairs) {
      if (pair.b) expect(pair.a.groupIndex).not.toBe(pair.b.groupIndex);
    }
    expect(
      round.pairs
        .flatMap((p) => [p.a.teamId, p.b?.teamId])
        .filter((id): id is string => id !== undefined)
        .sort((a, b) => a.localeCompare(b)),
    ).toEqual(['S1', 'S2', 'S3', 'S4', 'S5', 'S6']);
  });

  it('requires at least 2 qualifiers', () => {
    expectDomainError(() => buildFirstRound([q('S1', 0, 1)]), 'BRACKET_NOT_ENOUGH_QUALIFIERS');
  });
});
