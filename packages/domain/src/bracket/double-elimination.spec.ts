import { describe, expect, it } from 'vitest';
import { expectDomainError } from '../test-utils.js';
import type { Seeded } from './bracket.js';
import { planDoubleElimination, type PlannedEliminationMatch } from './double-elimination.js';
import { decodeSource, encodeSource } from './knockout.js';

const seeds = (n: number): Seeded[] =>
  Array.from({ length: n }, (_, i) => ({
    teamId: `T${i + 1}`,
    source: { kind: 'SEED', seed: i + 1 },
  }));

const strength = (team: string) => Number(team.slice(1));

/**
 * Plays the whole plan: the better seed wins unless `upset` says otherwise.
 * Returns losses per team, the champion and which matches could be played.
 */
function simulate(
  plan: PlannedEliminationMatch[],
  upset: (a: string, b: string) => boolean = () => false,
) {
  const slots = new Map(plan.map((m) => [m.key, { a: m.teamAId, b: m.teamBId }]));
  const losses = new Map<string, number>();
  const played = new Set<string>();
  let champion: string | null = null;
  for (let guard = 0; guard < plan.length * 2 && played.size < plan.length; guard++) {
    for (const match of plan) {
      const slot = slots.get(match.key)!;
      if (played.has(match.key) || !slot.a || !slot.b) continue;
      const strongerA = strength(slot.a) < strength(slot.b);
      const aWins = upset(slot.a, slot.b) ? !strongerA : strongerA;
      const [winner, loser] = aWins ? [slot.a, slot.b] : [slot.b, slot.a];
      losses.set(loser, (losses.get(loser) ?? 0) + 1);
      played.add(match.key);
      const place = (target: PlannedEliminationMatch['winnerTo'], team: string) => {
        if (!target) return;
        const next = slots.get(target.key)!;
        if (target.side === 'A') next.a = team;
        else next.b = team;
      };
      place(match.winnerTo, winner);
      place(match.loserTo, loser);
      if (match.bracket === 'GRAND_FINAL') champion = winner;
    }
  }
  return { losses, champion, played };
}

describe('planDoubleElimination', () => {
  it('builds winners, losers and grand final for 4 teams', () => {
    const plan = planDoubleElimination(seeds(4));
    expect(plan.map((m) => m.key)).toEqual(['W4-0', 'W4-1', 'W2-0', 'L1-0', 'L2-0', 'GF']);
    expect(plan.find((m) => m.key === 'W4-0')).toMatchObject({
      teamAId: 'T1',
      teamBId: 'T4',
      winnerTo: { key: 'W2-0', side: 'A' },
      loserTo: { key: 'L1-0', side: 'A' },
    });
    // Losers final: survivor of round 1 vs loser of the winners final.
    expect(plan.find((m) => m.key === 'L2-0')).toMatchObject({
      sourceA: { kind: 'LOSERS_WINNER', round: 1, position: 0 },
      sourceB: { kind: 'LOSER', round: 2, position: 0 },
      winnerTo: { key: 'GF', side: 'B' },
    });
    expect(plan.find((m) => m.key === 'GF')).toMatchObject({
      sourceA: { kind: 'WINNER', round: 2, position: 0 },
      sourceB: { kind: 'LOSERS_WINNER', round: 2, position: 0 },
      winnerTo: null,
    });
  });

  it('has 2n − 2 matches and the right number of losers rounds', () => {
    for (const n of [3, 4, 5, 6, 7, 8, 11, 16]) {
      expect(planDoubleElimination(seeds(n)), `n=${n}`).toHaveLength(2 * n - 2);
    }
    const eight = planDoubleElimination(seeds(8));
    expect(new Set(eight.filter((m) => m.bracket === 'LOSERS').map((m) => m.round))).toEqual(
      new Set([1, 2, 3, 4]),
    );
  });

  it('resolves byes in both brackets (3 teams)', () => {
    const plan = planDoubleElimination(seeds(3));
    // Seed 1 skips the semifinal, so no loser drops from that empty match.
    expect(plan.map((m) => m.key)).toEqual(['W4-1', 'W2-0', 'L2-0', 'GF']);
    // The emptied losers round 1 disappears: the only losers match is shown as round 1.
    expect(plan.find((m) => m.key === 'L2-0')!.round).toBe(1);
    expect(plan.find((m) => m.key === 'GF')!.sourceB).toEqual({
      kind: 'LOSERS_WINNER',
      round: 1,
      position: 0,
    });
    expect(plan.find((m) => m.key === 'W2-0')).toMatchObject({ teamAId: 'T1', teamBId: null });
    expect(plan.find((m) => m.key === 'W4-1')!.loserTo).toEqual({ key: 'L2-0', side: 'A' });
    expect(plan.find((m) => m.key === 'L2-0')!.sourceA).toEqual({
      kind: 'LOSER',
      round: 4,
      position: 1,
    });
  });

  it('every team leaves only after two losses (the grand final loser may have one)', () => {
    for (const n of [3, 4, 5, 6, 7, 8, 12, 16]) {
      for (const upset of [
        () => false,
        // The weaker team wins whenever its seed is odd: many different paths.
        (a: string, b: string) => strength(b) % 2 === 1 && strength(a) < strength(b),
      ]) {
        const plan = planDoubleElimination(seeds(n));
        const { losses, champion, played } = simulate(plan, upset);
        expect(played.size, `n=${n} every match is playable`).toBe(plan.length);
        expect(champion, `n=${n}`).not.toBeNull();
        const teams = seeds(n).map((s) => s.teamId);
        for (const team of teams) {
          const count = losses.get(team) ?? 0;
          if (team === champion) expect(count).toBeLessThanOrEqual(1);
          else expect(count, `n=${n} ${team}`).toBeGreaterThanOrEqual(1);
          expect(count, `n=${n} ${team}`).toBeLessThanOrEqual(2);
        }
        // Only the winners-bracket champion losing the grand final leaves with one loss.
        const oneLoss = teams.filter((t) => t !== champion && losses.get(t) === 1);
        expect(oneLoss.length, `n=${n}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('wires every empty slot from exactly one earlier match', () => {
    for (const n of [5, 6, 12]) {
      const plan = planDoubleElimination(seeds(n));
      const feeds = new Map<string, number>();
      for (const m of plan) {
        for (const target of [m.winnerTo, m.loserTo]) {
          if (!target) continue;
          const key = `${target.key}:${target.side}`;
          feeds.set(key, (feeds.get(key) ?? 0) + 1);
        }
      }
      for (const m of plan) {
        expect(feeds.get(`${m.key}:A`) ?? 0, `n=${n} ${m.key}:A`).toBe(m.teamAId ? 0 : 1);
        expect(feeds.get(`${m.key}:B`) ?? 0, `n=${n} ${m.key}:B`).toBe(m.teamBId ? 0 : 1);
      }
    }
  });

  it('needs at least 3 teams and round-trips the new sources', () => {
    expectDomainError(() => planDoubleElimination(seeds(2)), 'BRACKET_NOT_ENOUGH_QUALIFIERS');
    for (const source of [
      { kind: 'LOSER', round: 8, position: 3 },
      { kind: 'LOSERS_WINNER', round: 2, position: 1 },
    ] as const) {
      expect(decodeSource(encodeSource(source))).toEqual(source);
    }
  });
});
