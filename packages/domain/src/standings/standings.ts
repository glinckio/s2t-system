import type { SetScore, Side } from '../scoring/types.js';

/** A closed match (finished or walkover) between two teams of the same group. */
export interface StandingsMatch {
  teamAId: string;
  teamBId: string;
  sets: readonly SetScore[];
  winner: Side;
}

export interface StandingsOptions {
  /**
   * Order used when every criterion is tied (CBV: draw). The admin performs the draw
   * and the result is persisted; without it teams fall back to id order and are flagged.
   */
  drawOrder?: readonly string[];
}

export interface StandingRow {
  teamId: string;
  rank: number;
  played: number;
  wins: number;
  losses: number;
  setsWon: number;
  setsLost: number;
  pointsFor: number;
  pointsAgainst: number;
  /** True when this team's position depends on a draw (admin must confirm). */
  tiedByDraw: boolean;
}

interface Stats {
  teamId: string;
  played: number;
  wins: number;
  losses: number;
  setsWon: number;
  setsLost: number;
  pointsFor: number;
  pointsAgainst: number;
}

/**
 * Group standings following CBV beach volleyball criteria:
 * 1. wins; 2. point ratio (points for / points against);
 * 3. head-to-head among tied teams (mini-table for 3+ teams, re-applied to any
 *    smaller subgroup that remains tied); 4. draw.
 */
export function computeStandings(
  teamIds: readonly string[],
  matches: readonly StandingsMatch[],
  options: StandingsOptions = {},
): StandingRow[] {
  const members = new Set(teamIds);
  const groupMatches = matches.filter((m) => members.has(m.teamAId) && members.has(m.teamBId));
  const overall = aggregate(teamIds, groupMatches);
  const drawn = new Set<string>();

  const ordered = splitBy(teamIds, (a, b) => byWins(overall, a, b)).flatMap((winsTier) =>
    winsTier.length === 1
      ? winsTier
      : splitBy(winsTier, (a, b) => byRatio(overall, a, b)).flatMap((ratioTier) =>
          ratioTier.length === 1
            ? ratioTier
            : resolveHeadToHead(ratioTier, groupMatches, options, drawn),
        ),
  );

  return ordered.map((teamId, index) => {
    const s = overall.get(teamId)!;
    return {
      teamId,
      rank: index + 1,
      played: s.played,
      wins: s.wins,
      losses: s.losses,
      setsWon: s.setsWon,
      setsLost: s.setsLost,
      pointsFor: s.pointsFor,
      pointsAgainst: s.pointsAgainst,
      tiedByDraw: drawn.has(teamId),
    };
  });
}

/**
 * Mini-table among `tied` using only their mutual matches.
 * Criteria are applied one at a time (wins, then point ratio); as soon as one of them
 * splits the group, every smaller tier restarts from scratch with only its own teams.
 * Exported for tests.
 */
export function resolveHeadToHead(
  tied: readonly string[],
  matches: readonly StandingsMatch[],
  options: StandingsOptions = {},
  drawn: Set<string> = new Set(),
): string[] {
  const members = new Set(tied);
  const mutual = matches.filter((m) => members.has(m.teamAId) && members.has(m.teamBId));
  const mini = aggregate(tied, mutual);

  const criteria: Comparator[] = [(a, b) => byWins(mini, a, b), (a, b) => byRatio(mini, a, b)];
  for (const criterion of criteria) {
    const tiers = splitBy(tied, criterion);
    if (tiers.length > 1) {
      return tiers.flatMap((tier) =>
        tier.length === 1 ? tier : resolveHeadToHead(tier, matches, options, drawn),
      );
    }
  }
  return draw(tied, options, drawn);
}

function draw(tied: readonly string[], options: StandingsOptions, drawn: Set<string>): string[] {
  const order = options.drawOrder ?? [];
  const position = (id: string) => {
    const index = order.indexOf(id);
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };
  const allDrawn = tied.every((id) => order.includes(id));
  const sorted = [...tied].sort((a, b) => position(a) - position(b) || a.localeCompare(b));
  if (!allDrawn) sorted.forEach((id) => drawn.add(id));
  return sorted;
}

function aggregate(teamIds: readonly string[], matches: readonly StandingsMatch[]) {
  const stats = new Map<string, Stats>(
    teamIds.map((teamId) => [
      teamId,
      {
        teamId,
        played: 0,
        wins: 0,
        losses: 0,
        setsWon: 0,
        setsLost: 0,
        pointsFor: 0,
        pointsAgainst: 0,
      },
    ]),
  );

  for (const match of matches) {
    const a = stats.get(match.teamAId);
    const b = stats.get(match.teamBId);
    if (!a || !b) continue;
    a.played += 1;
    b.played += 1;
    const [winner, loser] = match.winner === 'A' ? [a, b] : [b, a];
    winner.wins += 1;
    loser.losses += 1;
    for (const set of match.sets) {
      a.pointsFor += set.a;
      a.pointsAgainst += set.b;
      b.pointsFor += set.b;
      b.pointsAgainst += set.a;
      if (set.a > set.b) {
        a.setsWon += 1;
        b.setsLost += 1;
      } else if (set.b > set.a) {
        b.setsWon += 1;
        a.setsLost += 1;
      }
    }
  }
  return stats;
}

type Comparator = (a: string, b: string) => number;

/** Sorts (stable) and groups consecutive items the comparator considers equal. */
function splitBy(items: readonly string[], compare: Comparator): string[][] {
  const sorted = [...items].sort(compare);
  const tiers: string[][] = [];
  for (const item of sorted) {
    const tier = tiers.at(-1);
    if (tier && compare(tier[0]!, item) === 0) tier.push(item);
    else tiers.push([item]);
  }
  return tiers;
}

function byWins(stats: Map<string, Stats>, a: string, b: string): number {
  return stats.get(b)!.wins - stats.get(a)!.wins;
}

/**
 * Descending point ratio compared as exact fractions (no float rounding).
 * Points against = 0 with points for > 0 is an infinite ratio; 0/0 counts as 0.
 */
function byRatio(stats: Map<string, Stats>, a: string, b: string): number {
  const x = stats.get(a)!;
  const y = stats.get(b)!;
  const xInfinite = x.pointsAgainst === 0 && x.pointsFor > 0;
  const yInfinite = y.pointsAgainst === 0 && y.pointsFor > 0;
  if (xInfinite || yInfinite) return Number(yInfinite) - Number(xInfinite);
  const xAgainst = x.pointsAgainst === 0 ? 1 : x.pointsAgainst;
  const yAgainst = y.pointsAgainst === 0 ? 1 : y.pointsAgainst;
  return y.pointsFor * xAgainst - x.pointsFor * yAgainst;
}
