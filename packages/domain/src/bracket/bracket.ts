import { ErrorCode } from '@s2t/shared';
import { DomainError } from '../errors/domain-error.js';
import type { StandingRow } from '../standings/standings.js';
import type { SlotSource } from './knockout.js';

/** One line of the overall table built after the group stage. */
export interface OverallRow {
  teamId: string;
  groupIndex: number;
  /** Final position inside its group (1-based). */
  position: number;
  wins: number;
  played: number;
  pointsFor: number;
  pointsAgainst: number;
  /** Overall rank (1-based). */
  rank: number;
}

/** A team entering the bracket, in seed order (index 0 = seed 1). */
export interface Seeded {
  teamId: string;
  /** Where it comes from, shown while the slot is empty ("1º Grupo A", "Cabeça de chave 1"…). */
  source: SlotSource;
}

export interface BracketPair {
  a: Seeded;
  /** Null = bye (A advances automatically). */
  b: Seeded | null;
}

export interface FirstRound {
  /** Bracket size (power of 2): 2 = final, 4 = semifinals, 8 = quarterfinals... */
  size: number;
  pairs: BracketPair[];
}

/**
 * Overall table after the group stage (group standings already ordered).
 * All 1st places come first, then all 2nd places, and so on. Within the same position:
 * win rate, then point ratio (both fractions, so groups of 3 and 4 compare fairly),
 * then group order.
 */
export function overallTable(groupStandings: readonly (readonly StandingRow[])[]): OverallRow[] {
  const rows = groupStandings.flatMap((rows, groupIndex) =>
    rows.map((row, i) => ({
      teamId: row.teamId,
      groupIndex,
      position: i + 1,
      wins: row.wins,
      played: row.played,
      pointsFor: row.pointsFor,
      pointsAgainst: row.pointsAgainst,
      rank: 0,
    })),
  );
  rows.sort(
    (x, y) =>
      x.position - y.position ||
      compareFractionDesc(x.wins, x.played, y.wins, y.played) ||
      compareFractionDesc(x.pointsFor, x.pointsAgainst, y.pointsFor, y.pointsAgainst) ||
      x.groupIndex - y.groupIndex,
  );
  rows.forEach((row, i) => (row.rank = i + 1));
  return rows;
}

/**
 * The `qualifiers` best teams of the overall table, in seed order ("por campanha").
 * Example: 3 groups of 4 and 8 qualifiers → the 1st and 2nd of every group plus the two
 * best 3rd places.
 */
export function rankQualifiers(
  groupStandings: readonly (readonly StandingRow[])[],
  qualifiers: number,
): Seeded[] {
  const table = overallTable(groupStandings);
  if (qualifiers > table.length) {
    throw new DomainError(ErrorCode.BRACKET_QUALIFIERS_EXCEED_TEAMS, {
      teams: table.length,
      qualifiers,
    });
  }
  if (qualifiers < 2) {
    throw new DomainError(ErrorCode.BRACKET_NOT_ENOUGH_QUALIFIERS, { count: qualifiers });
  }
  return table.slice(0, qualifiers).map((row) => ({
    teamId: row.teamId,
    source: { kind: 'GROUP', groupIndex: row.groupIndex, position: row.position },
  }));
}

/**
 * Seed order for a straight bracket (single elimination): teams with a seed number first
 * (1 = strongest), then the others in a random order.
 */
export function seedTeams(
  teams: readonly { id: string; seed: number | null }[],
  rng: () => number = Math.random,
): Seeded[] {
  const seeded = teams
    .filter((t) => t.seed !== null)
    .sort((a, b) => a.seed! - b.seed! || a.id.localeCompare(b.id));
  const rest = teams.filter((t) => t.seed === null);
  // Fisher–Yates with the injected RNG (crypto in the API, deterministic in tests).
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  const ordered = [...seeded, ...rest];
  if (ordered.length < 2) {
    throw new DomainError(ErrorCode.BRACKET_NOT_ENOUGH_QUALIFIERS, { count: ordered.length });
  }
  return ordered.map((t, i) => ({ teamId: t.id, source: { kind: 'SEED', seed: i + 1 } }));
}

/** Standard bracket order so seeds 1 and 2 can only meet in the final: 8 → [1,8,4,5,2,7,3,6]. */
export function bracketSeedOrder(size: number): number[] {
  if (size < 2 || (size & (size - 1)) !== 0) throw new RangeError('size must be a power of 2 ≥ 2');
  if (size === 2) return [1, 2];
  return bracketSeedOrder(size / 2).flatMap((seed) => [seed, size + 1 - seed]);
}

/** Smallest bracket (power of 2) that fits `teams`. */
export function bracketSizeFor(teams: number): number {
  let size = 2;
  while (size < teams) size *= 2;
  return size;
}

/**
 * First-round pairs by campaign: seed 1 × last seed, seed 2 × second to last…
 * When the count is not a power of 2, the missing seeds become byes for the top seeds.
 */
export function buildFirstRound(seeded: readonly Seeded[]): FirstRound {
  if (seeded.length < 2) {
    throw new DomainError(ErrorCode.BRACKET_NOT_ENOUGH_QUALIFIERS, { count: seeded.length });
  }
  const size = bracketSizeFor(seeded.length);
  const order = bracketSeedOrder(size);
  const pairs: BracketPair[] = [];
  for (let i = 0; i < order.length; i += 2) {
    pairs.push({ a: seeded[order[i]! - 1]!, b: seeded[order[i + 1]! - 1] ?? null });
  }
  return { size, pairs };
}

/** Descending comparison of n1/d1 vs n2/d2 without floats (d = 0 → infinite if n > 0, else 0). */
function compareFractionDesc(n1: number, d1: number, n2: number, d2: number): number {
  const inf1 = d1 === 0 && n1 > 0;
  const inf2 = d2 === 0 && n2 > 0;
  if (inf1 || inf2) return Number(inf2) - Number(inf1);
  return n2 * (d1 || 1) - n1 * (d2 || 1);
}
