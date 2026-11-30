import type { StandingRow } from '../standings/standings.js';
import type { Side } from '../scoring/types.js';
import { type FirstRound, overallTable } from './bracket.js';

/** Where a knockout slot's team comes from. */
export type SlotSource =
  | { kind: 'GROUP'; groupIndex: number; position: number }
  | { kind: 'SEED'; seed: number }
  | { kind: 'WINNER'; round: number; position: number }
  /** Double elimination: loser of a winners-bracket match. */
  | { kind: 'LOSER'; round: number; position: number }
  /** Double elimination: winner of a losers-bracket match (round = 1..n). */
  | { kind: 'LOSERS_WINNER'; round: number; position: number };

export interface PlannedKnockoutMatch {
  /** Round size: 8 = quarterfinal, 4 = semifinal, 2 = final. */
  round: number;
  /** Order inside the round (0-based). */
  position: number;
  teamAId: string | null;
  teamBId: string | null;
  sourceA: SlotSource;
  sourceB: SlotSource;
}

/** Language-neutral encoding stored in the DB; the web app renders it in pt-BR. */
export function encodeSource(source: SlotSource): string {
  switch (source.kind) {
    case 'GROUP':
      return `G:${source.groupIndex}:${source.position}`;
    case 'SEED':
      return `S:${source.seed}`;
    case 'WINNER':
      return `W:${source.round}:${source.position}`;
    case 'LOSER':
      return `L:${source.round}:${source.position}`;
    case 'LOSERS_WINNER':
      return `R:${source.round}:${source.position}`;
  }
}

export function decodeSource(value: string): SlotSource | null {
  const [kind, a, b] = value.split(':');
  const x = Number(a);
  if (kind === 'S')
    return Number.isInteger(x) && x > 0 && b === undefined ? { kind: 'SEED', seed: x } : null;
  const y = Number(b);
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  if (kind === 'G') return { kind: 'GROUP', groupIndex: x, position: y };
  if (kind === 'W') return { kind: 'WINNER', round: x, position: y };
  if (kind === 'L') return { kind: 'LOSER', round: x, position: y };
  if (kind === 'R') return { kind: 'LOSERS_WINNER', round: x, position: y };
  return null;
}

/** Slot of the next match that the winner of (round, position) fills. Null after the final. */
export function nextSlot(
  round: number,
  position: number,
): { round: number; position: number; side: Side } | null {
  if (round <= 2) return null;
  return {
    round: round / 2,
    position: Math.floor(position / 2),
    side: position % 2 === 0 ? 'A' : 'B',
  };
}

/**
 * Expands the first round into every knockout match up to the final.
 * Bye pairs create no match: the team goes straight to its next-round slot.
 */
export function planKnockout(firstRound: FirstRound): PlannedKnockoutMatch[] {
  const matches = new Map<string, PlannedKnockoutMatch>();
  const key = (round: number, position: number) => `${round}:${position}`;

  for (let round = firstRound.size / 2; round >= 2; round /= 2) {
    for (let position = 0; position < round / 2; position++) {
      matches.set(key(round, position), {
        round,
        position,
        teamAId: null,
        teamBId: null,
        sourceA: { kind: 'WINNER', round: round * 2, position: position * 2 },
        sourceB: { kind: 'WINNER', round: round * 2, position: position * 2 + 1 },
      });
    }
  }

  const first: PlannedKnockoutMatch[] = [];
  firstRound.pairs.forEach((pair, position) => {
    const sourceA = pair.a.source;
    if (pair.b) {
      first.push({
        round: firstRound.size,
        position,
        teamAId: pair.a.teamId,
        teamBId: pair.b.teamId,
        sourceA,
        sourceB: pair.b.source,
      });
      return;
    }
    // Bye: place the team directly in the next round.
    const slot = nextSlot(firstRound.size, position)!;
    const target = matches.get(key(slot.round, slot.position))!;
    if (slot.side === 'A') {
      target.teamAId = pair.a.teamId;
      target.sourceA = sourceA;
    } else {
      target.teamBId = pair.a.teamId;
      target.sourceB = sourceA;
    }
  });

  return [...first, ...matches.values()].sort(
    (x, y) => y.round - x.round || x.position - y.position,
  );
}

/**
 * Groups whose unresolved draw (tiedByDraw) can change who qualifies or the bracket seeds.
 * The overall table compares teams position by position (all 1st places, then 2nd…), so
 * every position down to the last qualifying one matters: a flagged team there means the
 * admin must record the draw first.
 */
export function groupsNeedingDraw(
  groupStandings: readonly (readonly StandingRow[])[],
  qualifiers: number,
): number[] {
  const table = overallTable(groupStandings);
  const lastQualifier = table[Math.min(qualifiers, table.length) - 1];
  if (!lastQualifier) return [];
  const result: number[] = [];
  groupStandings.forEach((rows, groupIndex) => {
    if (rows.slice(0, lastQualifier.position).some((r) => r.tiedByDraw)) result.push(groupIndex);
  });
  return result;
}
