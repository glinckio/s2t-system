import { overallTable } from '@s2t/domain';
import type { LiveMatch, PublicDivision, PublicTournament } from '@s2t/shared';
import { compareMatches } from '@/lib/format';

/** One court row on a carousel slide: what is being played now and what comes next. */
export interface CourtLane {
  courtId: string | null;
  courtName: string | null;
  current: LiveMatch | null;
  next: LiveMatch[];
}

export interface CarouselSlide {
  division: PublicDivision;
  /** Empty when the division has nothing left to play right now. */
  lanes: CourtLane[];
  liveCount: number;
  /** Final placings once the division is decided (shown instead of the courts). */
  podium: Podium | null;
}

const isOpen = (m: LiveMatch) => m.status === 'IN_PROGRESS' || m.status === 'SCHEDULED';

/**
 * Live carousel: one slide per division that already has matches. Divisions with live
 * matches come first, then those with matches still to play; inside a slide, one lane per
 * court (court order), with the match in progress and the next ones. Divisions with nothing
 * left to play right now (decided, or waiting for the next stage) come last, without lanes:
 * the screen shows their podium or final standings instead of disappearing.
 */
export function buildSlides(tournament: PublicTournament, maxNext = 2): CarouselSlide[] {
  const courtOrder = new Map(tournament.courts.map((c) => [c.id, c]));
  const slides: CarouselSlide[] = [];

  for (const division of tournament.divisions) {
    if (division.matches.length === 0) continue;
    const open = division.matches.filter(isOpen).sort(compareMatches);
    if (open.length === 0) {
      slides.push({ division, lanes: [], liveCount: 0, podium: podiumFor(division) });
      continue;
    }

    const byCourt = new Map<string | null, LiveMatch[]>();
    for (const match of open) {
      const key = match.courtId && courtOrder.has(match.courtId) ? match.courtId : null;
      byCourt.set(key, [...(byCourt.get(key) ?? []), match]);
    }

    const lanes: CourtLane[] = [...byCourt.entries()]
      .sort(([a], [b]) => {
        if (a === null) return 1;
        if (b === null) return -1;
        return courtOrder.get(a)!.sortOrder - courtOrder.get(b)!.sortOrder;
      })
      .map(([courtId, matches]) => {
        const current = matches.find((m) => m.status === 'IN_PROGRESS') ?? null;
        return {
          courtId,
          courtName: courtId ? courtOrder.get(courtId)!.name : null,
          current,
          next: matches.filter((m) => m !== current && m.status === 'SCHEDULED').slice(0, maxNext),
        };
      });

    slides.push({
      division,
      lanes,
      liveCount: open.filter((m) => m.status === 'IN_PROGRESS').length,
      podium: null,
    });
  }

  return slides.sort(
    (a, b) =>
      Number(b.liveCount > 0) - Number(a.liveCount > 0) ||
      Number(b.lanes.length > 0) - Number(a.lanes.length > 0) ||
      a.division.sortOrder - b.division.sortOrder,
  );
}

export interface Podium {
  champion: string;
  runnerUp: string | null;
  /** Beach volleyball has no 3rd-place match: both semifinal losers share 3rd. */
  third: string[];
}

const closed = (m: LiveMatch) => m.status === 'FINISHED' || m.status === 'WALKOVER';
const loserOf = (m: LiveMatch) => (m.winnerId === m.teamAId ? m.teamBId : m.teamAId);

/** Final placings of a division, or null while it is still being played. */
export function podiumFor(division: PublicDivision): Podium | null {
  // Double elimination: grand final decides 1st and 2nd; the losers-bracket final, 3rd.
  const grandFinal = division.matches.find((m) => m.stage === 'GRAND_FINAL');
  if (grandFinal) {
    if (!closed(grandFinal) || !grandFinal.winnerId) return null;
    const losers = division.matches.filter((m) => m.stage === 'LOSERS');
    const lastRound = Math.max(...losers.map((m) => m.round));
    const losersFinal = losers.find((m) => m.round === lastRound);
    const third = losersFinal && closed(losersFinal) ? loserOf(losersFinal) : null;
    return {
      champion: grandFinal.winnerId,
      runnerUp: loserOf(grandFinal),
      third: third ? [third] : [],
    };
  }

  const knockout = division.matches.filter((m) => m.stage === 'KNOCKOUT');
  if (knockout.length > 0) {
    const final = knockout.find((m) => m.round === 2);
    if (!final || !closed(final) || !final.winnerId) return null;
    const semis = knockout.filter((m) => m.round === 4 && closed(m));
    return {
      champion: final.winnerId,
      runnerUp: loserOf(final),
      third: semis.map(loserOf).filter((id): id is string => id !== null),
    };
  }

  // Round robin: the table decides it, once every match is closed.
  const group = division.groups[0];
  if (division.rules.format !== 'ROUND_ROBIN' || division.groups.length !== 1 || !group) {
    return null;
  }
  if (!division.matches.every(closed) || division.matches.length === 0) return null;
  const [first, second, third] = group.rows;
  if (!first) return null;
  return {
    champion: first.teamId,
    runnerUp: second?.teamId ?? null,
    third: third ? [third.teamId] : [],
  };
}

/**
 * Teams currently inside the qualifying places of the overall table ("groups +
 * elimination"), to highlight them in the group tables. Empty for other formats.
 */
export function qualifiedTeams(division: PublicDivision): Set<string> {
  const stage = division.rules.format === 'GROUPS_KNOCKOUT' ? division.rules.groupStage : undefined;
  if (!stage || division.groups.length === 0) return new Set();
  const table = overallTable(division.groups.map((g) => g.rows));
  return new Set(table.slice(0, stage.qualifiers).map((row) => row.teamId));
}
