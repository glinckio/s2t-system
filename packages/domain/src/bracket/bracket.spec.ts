import { describe, expect, it } from 'vitest';
import type { StandingRow } from '../standings/standings.js';
import { expectDomainError } from '../test-utils.js';
import {
  bracketSeedOrder,
  bracketSizeFor,
  buildFirstRound,
  overallTable,
  rankQualifiers,
  type Seeded,
  seedTeams,
} from './bracket.js';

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

const q = (teamId: string, groupIndex: number, position: number): Seeded => ({
  teamId,
  source: { kind: 'GROUP', groupIndex, position },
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

describe('overallTable / rankQualifiers', () => {
  it('orders by position, then win rate, then point ratio, then group', () => {
    const groups = [
      [row('A1', 3, 3), row('A2', 2, 3, 70, 50), row('A3', 0)],
      [row('B1', 2, 2), row('B2', 1, 2), row('B3', 0, 2)],
      [row('C1', 3, 3, 63, 40), row('C2', 2, 3, 70, 60), row('C3', 0)],
    ];
    const ranked = rankQualifiers(groups, 6).map((x) => x.teamId);
    // 1sts all 100%: C1 best ratio (63/40); A1 and B1 equal (60/60) → group order.
    // 2nds: A2 and C2 67% (A2 better ratio), B2 50%.
    expect(ranked).toEqual(['C1', 'A1', 'B1', 'A2', 'C2', 'B2']);
    expect(overallTable(groups).map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('takes the best 3rd places when the total does not divide by the groups', () => {
    // 3 groups of 4, 8 qualifiers: 1st and 2nd of every group + the two best 3rds.
    const groups = [
      [row('A1', 3), row('A2', 2), row('A3', 1, 3, 55, 60), row('A4', 0)],
      [row('B1', 3), row('B2', 2), row('B3', 1, 3, 58, 60), row('B4', 0)],
      [row('C1', 3), row('C2', 2), row('C3', 1, 3, 50, 60), row('C4', 0)],
    ];
    const ranked = rankQualifiers(groups, 8);
    expect(ranked.map((x) => x.teamId).slice(6)).toEqual(['B3', 'A3']);
    expect(ranked[6]!.source).toEqual({ kind: 'GROUP', groupIndex: 1, position: 3 });
  });

  it('compares groups of different sizes by rates, not totals', () => {
    // A3 won 1 of 3 (33%), B3 won 1 of 2 (50%): B3 is the better 3rd.
    const groups = [
      [row('A1', 3), row('A2', 2), row('A3', 1, 3), row('A4', 0)],
      [row('B1', 2, 2), row('B2', 1, 2), row('B3', 1, 2)],
    ];
    expect(rankQualifiers(groups, 5).at(-1)!.teamId).toBe('B3');
  });

  it('handles zero denominators (no points conceded, no matches played)', () => {
    const groups = [
      [row('A1', 1, 1, 21, 0)],
      [row('B1', 1, 1, 21, 5)],
      [row('C1', 0, 0, 0, 0)],
      [row('D1', 1, 1, 21, 0)],
    ];
    // A1 and D1 infinite ratio (tie → group order), B1 finite, C1 never played.
    expect(rankQualifiers(groups, 4).map((x) => x.teamId)).toEqual(['A1', 'D1', 'B1', 'C1']);
  });

  it('validates qualifiers', () => {
    expectDomainError(
      () => rankQualifiers([[row('A1', 1)], [row('B1', 1), row('B2', 0)]], 4),
      'BRACKET_QUALIFIERS_EXCEED_TEAMS',
    );
    expectDomainError(
      () => rankQualifiers([[row('A1', 1), row('A2', 0)]], 1),
      'BRACKET_NOT_ENOUGH_QUALIFIERS',
    );
  });
});

describe('seedTeams', () => {
  it('puts seeded teams first, then the rest in random order', () => {
    const teams = [
      { id: 'x', seed: null },
      { id: 'b', seed: 2 },
      { id: 'y', seed: null },
      { id: 'a', seed: 1 },
    ];
    const seeds = seedTeams(teams, () => 0);
    expect(seeds.map((s) => s.teamId).slice(0, 2)).toEqual(['a', 'b']);
    expect(
      seeds
        .map((s) => s.teamId)
        .slice(2)
        .sort(),
    ).toEqual(['x', 'y']);
    expect(seeds[0]!.source).toEqual({ kind: 'SEED', seed: 1 });
    expect(seeds[3]!.source).toEqual({ kind: 'SEED', seed: 4 });
  });

  it('needs at least 2 teams', () => {
    expectDomainError(() => seedTeams([{ id: 'a', seed: null }]), 'BRACKET_NOT_ENOUGH_QUALIFIERS');
  });
});

describe('buildFirstRound', () => {
  it('pairs by campaign: best × worst', () => {
    const round = buildFirstRound([q('1A', 0, 1), q('1B', 1, 1), q('2A', 0, 2), q('2B', 1, 2)]);
    expect(round.size).toBe(4);
    expect(round.pairs.map((p) => [p.a.teamId, p.b?.teamId])).toEqual([
      ['1A', '2B'],
      ['1B', '2A'],
    ]);
  });

  it('gives byes to top seeds when not a power of 2', () => {
    const seeded = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'].map((id, i) => q(id, i % 3, 1));
    const round = buildFirstRound(seeded);
    expect(round.size).toBe(8);
    const byes = round.pairs.filter((p) => p.b === null).map((p) => p.a.teamId);
    expect(byes).toEqual(['S1', 'S2']);
  });

  it('keeps the campaign order even when two teams of the same group meet', () => {
    const seeded = ['S1', 'S2', 'S3', 'S4'].map((id) => q(id, 0, 1));
    expect(buildFirstRound(seeded).pairs.map((p) => [p.a.teamId, p.b?.teamId])).toEqual([
      ['S1', 'S4'],
      ['S2', 'S3'],
    ]);
  });

  it('requires at least 2 qualifiers', () => {
    expectDomainError(() => buildFirstRound([q('S1', 0, 1)]), 'BRACKET_NOT_ENOUGH_QUALIFIERS');
  });

  it('sizes brackets to the next power of 2', () => {
    expect([2, 3, 5, 8, 9].map(bracketSizeFor)).toEqual([2, 4, 8, 8, 16]);
  });
});
