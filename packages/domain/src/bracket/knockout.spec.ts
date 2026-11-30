import { describe, expect, it } from 'vitest';
import type { StandingRow } from '../standings/standings.js';
import { buildFirstRound, type Seeded } from './bracket.js';
import {
  decodeSource,
  encodeSource,
  groupsNeedingDraw,
  nextSlot,
  planKnockout,
} from './knockout.js';

const q = (teamId: string, groupIndex: number, position: number): Seeded => ({
  teamId,
  source: { kind: 'GROUP', groupIndex, position },
});

const row = (teamId: string, rank: number, tiedByDraw = false): StandingRow => ({
  teamId,
  rank,
  played: 0,
  wins: 0,
  losses: 0,
  setsWon: 0,
  setsLost: 0,
  pointsFor: 0,
  pointsAgainst: 0,
  tiedByDraw,
});

describe('source encoding', () => {
  it('round-trips seed sources', () => {
    expect(decodeSource(encodeSource({ kind: 'SEED', seed: 3 }))).toEqual({
      kind: 'SEED',
      seed: 3,
    });
    expect(decodeSource('S:0')).toBeNull();
    expect(decodeSource('S:1:2')).toBeNull();
  });

  it('round-trips group and winner sources', () => {
    const g = { kind: 'GROUP', groupIndex: 1, position: 2 } as const;
    const w = { kind: 'WINNER', round: 8, position: 3 } as const;
    expect(encodeSource(g)).toBe('G:1:2');
    expect(encodeSource(w)).toBe('W:8:3');
    expect(decodeSource('G:1:2')).toEqual(g);
    expect(decodeSource('W:8:3')).toEqual(w);
  });

  it('rejects malformed values', () => {
    expect(decodeSource('X:1:2')).toBeNull();
    expect(decodeSource('G:a:2')).toBeNull();
    expect(decodeSource('')).toBeNull();
  });
});

describe('nextSlot', () => {
  it('maps positions into the next round', () => {
    expect(nextSlot(8, 0)).toEqual({ round: 4, position: 0, side: 'A' });
    expect(nextSlot(8, 1)).toEqual({ round: 4, position: 0, side: 'B' });
    expect(nextSlot(8, 5)).toEqual({ round: 4, position: 2, side: 'B' });
    expect(nextSlot(4, 1)).toEqual({ round: 2, position: 0, side: 'B' });
    expect(nextSlot(2, 0)).toBeNull();
  });
});

describe('planKnockout', () => {
  it('creates semifinals and final for 4 qualifiers', () => {
    const plan = planKnockout(
      buildFirstRound([q('1A', 0, 1), q('1B', 1, 1), q('2A', 0, 2), q('2B', 1, 2)]),
    );
    expect(plan.map((m) => [m.round, m.position, m.teamAId, m.teamBId])).toEqual([
      [4, 0, '1A', '2B'],
      [4, 1, '1B', '2A'],
      [2, 0, null, null],
    ]);
    expect(plan[0]!.sourceA).toEqual({ kind: 'GROUP', groupIndex: 0, position: 1 });
    expect(plan[2]!.sourceA).toEqual({ kind: 'WINNER', round: 4, position: 0 });
    expect(plan[2]!.sourceB).toEqual({ kind: 'WINNER', round: 4, position: 1 });
  });

  it('only a final for 2 qualifiers', () => {
    const plan = planKnockout(buildFirstRound([q('1A', 0, 1), q('1B', 1, 1)]));
    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({ round: 2, teamAId: '1A', teamBId: '1B' });
  });

  it('places bye teams directly in the next round', () => {
    // 6 qualifiers → bracket of 8, seeds 1 and 2 get byes.
    const seeded = [
      q('S1', 0, 1),
      q('S2', 1, 1),
      q('S3', 2, 1),
      q('S4', 0, 2),
      q('S5', 1, 2),
      q('S6', 2, 2),
    ];
    const plan = planKnockout(buildFirstRound(seeded));
    const quarterfinals = plan.filter((m) => m.round === 8);
    expect(quarterfinals).toHaveLength(2);
    const semis = plan.filter((m) => m.round === 4);
    expect(semis).toHaveLength(2);
    expect(semis[0]).toMatchObject({ teamAId: 'S1', teamBId: null });
    expect(semis[0]!.sourceA).toEqual({ kind: 'GROUP', groupIndex: 0, position: 1 });
    expect(semis[1]).toMatchObject({ teamAId: 'S2', teamBId: null });
    expect(plan.filter((m) => m.round === 2)).toHaveLength(1);
    // Every qualifier appears exactly once in the plan.
    const placed = plan.flatMap((m) => [m.teamAId, m.teamBId]).filter((t) => t !== null);
    expect([...placed].sort()).toEqual(['S1', 'S2', 'S3', 'S4', 'S5', 'S6']);
  });

  it('every non-first-round slot is filled by a bye team or a previous winner', () => {
    const seeded = Array.from({ length: 5 }, (_, i) => q(`S${i + 1}`, i % 3, i < 3 ? 1 : 2));
    const plan = planKnockout(buildFirstRound(seeded));
    const exists = new Set(plan.map((m) => `${m.round}:${m.position}`));
    for (const match of plan) {
      for (const [team, source] of [
        [match.teamAId, match.sourceA],
        [match.teamBId, match.sourceB],
      ] as const) {
        if (source.kind === 'WINNER') {
          expect(team).toBeNull();
          expect(exists.has(`${source.round}:${source.position}`)).toBe(true);
        } else {
          expect(team).not.toBeNull();
        }
      }
    }
  });
});

describe('groupsNeedingDraw', () => {
  it('flags draws inside qualifying places', () => {
    const groups = [
      [row('A1', 1, true), row('A2', 2, true), row('A3', 3)],
      [row('B1', 1), row('B2', 2), row('B3', 3)],
    ];
    expect(groupsNeedingDraw(groups, 4)).toEqual([0]);
  });

  it('flags a draw at the position of the last qualifiers (best 3rds)', () => {
    // 2 groups, 5 qualify: 1st and 2nd of each + the best 3rd → 3rd places matter.
    const groups = [
      [row('A1', 1), row('A2', 2), row('A3', 3, true), row('A4', 4, true)],
      [row('B1', 1), row('B2', 2), row('B3', 3), row('B4', 4)],
    ];
    expect(groupsNeedingDraw(groups, 5)).toEqual([0]);
  });

  it('ignores draws below the cut', () => {
    const groups = [
      [row('A1', 1), row('A2', 2), row('A3', 3, true), row('A4', 4, true)],
      [row('B1', 1), row('B2', 2), row('B3', 3), row('B4', 4)],
    ];
    expect(groupsNeedingDraw(groups, 4)).toEqual([]);
  });
});
