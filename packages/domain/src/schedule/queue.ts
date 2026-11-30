/**
 * Automatic court queues.
 *
 * Each court has an ordered list of divisions. A court plays its first division until that
 * division has no match left, then moves to the next one. A division shared by several
 * courts spreads its matches over them, and different divisions play in parallel on
 * different courts. The planner simulates the day from the current state and returns, for
 * every match not started yet, the court and the projected start time. It is re-run after
 * every change (draw, match start/finish, corrections), so delays push the projection.
 */

export interface QueueCourt {
  id: string;
  /** Divisions played on this court, in order. */
  divisionIds: readonly string[];
}

export interface QueueMatch {
  id: string;
  divisionId: string;
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'FINISHED' | 'WALKOVER';
  courtId: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  /** Teams already known (null while a bracket slot is open). */
  teamIds: readonly (string | null)[];
  /** Play order inside the division: group round, then bracket depth. Lower first. */
  order: number;
  position: number;
  /** Matches that must be finished before this one can be played. */
  after: readonly string[];
}

export interface QueueInput {
  courts: readonly QueueCourt[];
  matches: readonly QueueMatch[];
  /** Expected match duration per division (minutes). */
  minutesByDivision: ReadonlyMap<string, number>;
  /** First match of the day. */
  start: Date;
  /** Current time (projection never starts in the past). */
  now: Date;
}

export interface PlannedSlot {
  matchId: string;
  courtId: string;
  startsAt: Date;
}

const MINUTE = 60_000;

export function planCourtQueues(input: QueueInput): PlannedSlot[] {
  const base = Math.max(input.start.getTime(), input.now.getTime());
  const minutes = (divisionId: string) => input.minutesByDivision.get(divisionId) ?? 40;

  const ends = new Map<string, number>(); // projected end of every match placed so far
  const teamFree = new Map<string, number>(); // when each team is free again
  const teamLastEnd = new Map<string, number>(); // to avoid back-to-back matches
  const courtFree = new Map<string, number>(input.courts.map((c) => [c.id, base]));

  const busy = (teamIds: readonly (string | null)[], until: number) => {
    for (const team of teamIds) {
      if (!team) continue;
      teamFree.set(team, Math.max(teamFree.get(team) ?? 0, until));
      teamLastEnd.set(team, Math.max(teamLastEnd.get(team) ?? 0, until));
    }
  };

  // Played and running matches are facts: they only set the starting point.
  const pending: QueueMatch[] = [];
  for (const m of input.matches) {
    if (m.status === 'FINISHED' || m.status === 'WALKOVER') {
      ends.set(m.id, m.finishedAt?.getTime() ?? base);
    } else if (m.status === 'IN_PROGRESS') {
      const end = Math.max(base, (m.startedAt?.getTime() ?? base) + minutes(m.divisionId) * MINUTE);
      ends.set(m.id, end);
      busy(m.teamIds, end);
      if (m.courtId && courtFree.has(m.courtId)) {
        courtFree.set(m.courtId, Math.max(courtFree.get(m.courtId)!, end));
      }
    } else {
      pending.push(m);
    }
  }

  const byOrder = (a: QueueMatch, b: QueueMatch) => a.order - b.order || a.position - b.position;
  const remaining = new Map<string, QueueMatch[]>(); // pending matches per division
  for (const m of [...pending].sort(byOrder)) {
    const list = remaining.get(m.divisionId) ?? [];
    list.push(m);
    remaining.set(m.divisionId, list);
  }

  const slots: PlannedSlot[] = [];
  const stuck = new Set<string>(); // courts that cannot progress right now

  while (true) {
    // The court that becomes free first, among those that still have something to play.
    let court: QueueCourt | null = null;
    let division: string | null = null;
    for (const c of input.courts) {
      if (stuck.has(c.id)) continue;
      const current = c.divisionIds.find((d) => (remaining.get(d)?.length ?? 0) > 0);
      if (!current) continue;
      if (!court || courtFree.get(c.id)! < courtFree.get(court.id)!) {
        court = c;
        division = current;
      }
    }
    if (!court || !division) break;

    const free = courtFree.get(court.id)!;
    let best: { match: QueueMatch; start: number; score: number } | null = null;
    for (const m of remaining.get(division)!) {
      // Not ready until every match it depends on has a projected end.
      let ready = free;
      let blocked = false;
      for (const dep of m.after) {
        const end = ends.get(dep);
        if (end === undefined) {
          blocked = true;
          break;
        }
        ready = Math.max(ready, end);
      }
      if (blocked) continue;
      for (const team of m.teamIds) if (team) ready = Math.max(ready, teamFree.get(team) ?? 0);
      // Prefer giving a team a rest: back-to-back matches only when nothing else fits.
      const tired = m.teamIds.some((t) => t && teamLastEnd.get(t) === ready);
      // Stability: a match already queued on another court stays there unless that clearly
      // helps the day (scorekeepers and players already see where they play next).
      const elsewhere = m.courtId !== null && m.courtId !== court.id;
      const half = (minutes(m.divisionId) * MINUTE) / 2;
      const score = ready + (tired ? half : 0) + (elsewhere ? half : 0);
      if (!best || score < best.score) best = { match: m, start: ready, score };
    }

    if (!best) {
      // Everything left here waits for matches not placed yet (on other courts): try later.
      stuck.add(court.id);
      continue;
    }

    const { match, start } = best;
    const end = start + minutes(match.divisionId) * MINUTE;
    slots.push({ matchId: match.id, courtId: court.id, startsAt: new Date(start) });
    ends.set(match.id, end);
    busy(match.teamIds, end);
    courtFree.set(court.id, end);
    const list = remaining.get(division)!;
    list.splice(list.indexOf(match), 1);
    stuck.clear(); // a new end time may unblock other courts
  }

  return slots;
}
