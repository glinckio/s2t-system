import { ErrorCode } from '@s2t/shared';
import { DomainError } from '../errors/domain-error.js';
import type { StandingRow } from '../standings/standings.js';

export interface Qualifier {
  teamId: string;
  groupIndex: number;
  /** Final position inside its group (1-based). */
  position: number;
  wins: number;
  played: number;
  pointsFor: number;
  pointsAgainst: number;
}

export interface BracketPair {
  a: Qualifier;
  /** Null = bye (A advances automatically). */
  b: Qualifier | null;
}

export interface FirstRound {
  /** Bracket size (power of 2): 2 = final, 4 = semifinals, 8 = quarterfinals... */
  size: number;
  pairs: BracketPair[];
}

/**
 * Takes the top `qualifiersPerGroup` of each group (standings already ordered) and seeds
 * them: all 1st places first, then 2nd places, etc. Within the same position: win rate,
 * then point ratio, then group order.
 */
export function rankQualifiers(
  groupStandings: readonly (readonly StandingRow[])[],
  qualifiersPerGroup: number,
): Qualifier[] {
  for (const [groupIndex, rows] of groupStandings.entries()) {
    if (rows.length < qualifiersPerGroup) {
      throw new DomainError(ErrorCode.BRACKET_QUALIFIERS_EXCEED_GROUP, {
        groupIndex,
        groupSize: rows.length,
        qualifiersPerGroup,
      });
    }
  }

  const qualifiers = groupStandings.flatMap((rows, groupIndex) =>
    rows.slice(0, qualifiersPerGroup).map((row, i): Qualifier => ({
      teamId: row.teamId,
      groupIndex,
      position: i + 1,
      wins: row.wins,
      played: row.played,
      pointsFor: row.pointsFor,
      pointsAgainst: row.pointsAgainst,
    })),
  );

  if (qualifiers.length < 2) {
    throw new DomainError(ErrorCode.BRACKET_NOT_ENOUGH_QUALIFIERS, { count: qualifiers.length });
  }

  return qualifiers.sort(
    (x, y) =>
      x.position - y.position ||
      compareFractionDesc(x.wins, x.played, y.wins, y.played) ||
      compareFractionDesc(x.pointsFor, x.pointsAgainst, y.pointsFor, y.pointsAgainst) ||
      x.groupIndex - y.groupIndex,
  );
}

/** Standard bracket order so seeds 1 and 2 can only meet in the final: 8 → [1,8,4,5,2,7,3,6]. */
export function bracketSeedOrder(size: number): number[] {
  if (size < 2 || (size & (size - 1)) !== 0) throw new RangeError('size must be a power of 2 ≥ 2');
  if (size === 2) return [1, 2];
  return bracketSeedOrder(size / 2).flatMap((seed) => [seed, size + 1 - seed]);
}

/**
 * Builds first-round pairs. Missing seeds become byes for the top seeds.
 * Tries to avoid teams from the same group meeting in the first round by swapping
 * opponents of the same group position between pairs.
 */
export function buildFirstRound(seeded: readonly Qualifier[]): FirstRound {
  if (seeded.length < 2) {
    throw new DomainError(ErrorCode.BRACKET_NOT_ENOUGH_QUALIFIERS, { count: seeded.length });
  }
  let size = 2;
  while (size < seeded.length) size *= 2;

  const order = bracketSeedOrder(size);
  const pairs: BracketPair[] = [];
  for (let i = 0; i < order.length; i += 2) {
    const a = seeded[order[i]! - 1]!;
    const b = seeded[order[i + 1]! - 1] ?? null;
    pairs.push({ a, b });
  }

  avoidSameGroupClashes(pairs);
  return { size, pairs };
}

function avoidSameGroupClashes(pairs: BracketPair[]): void {
  const clashes = (p: BracketPair) => p.b !== null && p.a.groupIndex === p.b.groupIndex;

  for (const pair of pairs) {
    if (!clashes(pair)) continue;
    const swapWith = pairs.find(
      (other) =>
        other !== pair &&
        other.b !== null &&
        other.b.position === pair.b!.position &&
        other.b.groupIndex !== pair.a.groupIndex &&
        pair.b!.groupIndex !== other.a.groupIndex,
    );
    if (swapWith) [pair.b, swapWith.b] = [swapWith.b, pair.b];
  }
}

/** Descending comparison of n1/d1 vs n2/d2 without floats (d = 0 → infinite if n > 0, else 0). */
function compareFractionDesc(n1: number, d1: number, n2: number, d2: number): number {
  const inf1 = d1 === 0 && n1 > 0;
  const inf2 = d2 === 0 && n2 > 0;
  if (inf1 || inf2) return Number(inf2) - Number(inf1);
  return n2 * (d1 || 1) - n1 * (d2 || 1);
}
