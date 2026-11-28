import { ErrorCode } from '@s2t/shared';
import { DomainError } from '../errors/domain-error.js';

export interface GroupTeam {
  id: string;
  /** 1 = strongest. Null/undefined = unseeded (drawn randomly after seeded teams). */
  seed?: number | null;
}

/** Random source in [0, 1). Injected so draws are reproducible in tests. */
export type Rng = () => number;

/** Minimum teams per group (a group needs at least one match). */
export const MIN_TEAMS_PER_GROUP = 2;

/** 0 → "A", 1 → "B", ..., 25 → "Z", 26 → "AA". */
export function groupLabel(index: number): string {
  let label = '';
  let n = index;
  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return label;
}

/**
 * Splits teams into groups using serpentine distribution
 * (A B C C B A A B C ...), so seeds are spread evenly and group sizes differ by at most 1.
 * Seeded teams go first by seed; unseeded teams are shuffled with `rng`.
 */
export function distributeIntoGroups(
  teams: readonly GroupTeam[],
  groupCount: number,
  rng: Rng = Math.random,
): string[][] {
  if (!Number.isInteger(groupCount) || groupCount < 1) {
    throw new DomainError(ErrorCode.GROUPS_INVALID_COUNT, { groupCount });
  }
  if (teams.length < groupCount * MIN_TEAMS_PER_GROUP) {
    throw new DomainError(ErrorCode.GROUPS_NOT_ENOUGH_TEAMS, {
      teams: teams.length,
      required: groupCount * MIN_TEAMS_PER_GROUP,
    });
  }

  const seeded = teams
    .filter((t) => t.seed != null)
    .sort((a, b) => a.seed! - b.seed! || a.id.localeCompare(b.id));
  const unseeded = shuffle(
    teams.filter((t) => t.seed == null),
    rng,
  );
  const ordered = [...seeded, ...unseeded];

  const groups: string[][] = Array.from({ length: groupCount }, () => []);
  ordered.forEach((team, index) => {
    const row = Math.floor(index / groupCount);
    const col = index % groupCount;
    const groupIndex = row % 2 === 0 ? col : groupCount - 1 - col;
    groups[groupIndex]!.push(team.id);
  });
  return groups;
}

export interface RoundRobinRound {
  round: number;
  pairs: [string, string][];
  /** Team resting this round (odd number of teams). */
  bye: string | null;
}

/**
 * Round-robin schedule (circle method): every team meets every other exactly once,
 * no team plays twice in the same round. n teams → n-1 rounds (n even) or n rounds (n odd).
 * Sides alternate across rounds to balance first/second listing.
 */
export function roundRobinRounds(teamIds: readonly string[]): RoundRobinRound[] {
  if (teamIds.length < 2) return [];
  const slots: (string | null)[] = [...teamIds];
  if (slots.length % 2 === 1) slots.push(null);

  const n = slots.length;
  const rounds: RoundRobinRound[] = [];
  let rotation = [...slots];

  for (let r = 0; r < n - 1; r++) {
    const pairs: [string, string][] = [];
    let bye: string | null = null;
    for (let i = 0; i < n / 2; i++) {
      const home = rotation[i] ?? null;
      const away = rotation[n - 1 - i] ?? null;
      if (home === null || away === null) {
        bye = home ?? away;
        continue;
      }
      const flip = i === 0 ? r % 2 === 1 : false;
      pairs.push(flip ? [away, home] : [home, away]);
    }
    rounds.push({ round: r + 1, pairs, bye });
    // keep first slot fixed, rotate the rest clockwise
    rotation = [rotation[0] ?? null, rotation[n - 1] ?? null, ...rotation.slice(1, n - 1)];
  }
  return rounds;
}

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}
