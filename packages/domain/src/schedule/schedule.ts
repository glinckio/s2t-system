export interface ScheduledMatch {
  id: string;
  courtId: string | null;
  startsAt: Date | null;
  durationMinutes: number;
  /** Known teams (null while a knockout slot is still undefined). */
  teamIds: readonly (string | null)[];
}

export type ScheduleConflict =
  | { type: 'COURT'; courtId: string; matchIds: [string, string] }
  | { type: 'TEAM'; teamId: string; matchIds: [string, string] };

/**
 * Finds overlapping matches on the same court and teams scheduled in two matches at once.
 * Matches without court or start time are ignored for the respective check.
 */
export function findScheduleConflicts(matches: readonly ScheduledMatch[]): ScheduleConflict[] {
  const timed = matches.filter((m) => m.startsAt !== null);
  const conflicts: ScheduleConflict[] = [];

  for (let i = 0; i < timed.length; i++) {
    for (let j = i + 1; j < timed.length; j++) {
      const a = timed[i]!;
      const b = timed[j]!;
      if (!overlaps(a, b)) continue;
      const matchIds: [string, string] = [a.id, b.id];

      if (a.courtId !== null && a.courtId === b.courtId) {
        conflicts.push({ type: 'COURT', courtId: a.courtId, matchIds });
      }
      const teamsB = new Set(b.teamIds.filter((t): t is string => t !== null));
      for (const teamId of new Set(a.teamIds)) {
        if (teamId !== null && teamsB.has(teamId)) {
          conflicts.push({ type: 'TEAM', teamId, matchIds });
        }
      }
    }
  }
  return conflicts;
}

function overlaps(a: ScheduledMatch, b: ScheduledMatch): boolean {
  const aStart = a.startsAt!.getTime();
  const bStart = b.startsAt!.getTime();
  const aEnd = aStart + a.durationMinutes * 60_000;
  const bEnd = bStart + b.durationMinutes * 60_000;
  return aStart < bEnd && bStart < aEnd;
}
