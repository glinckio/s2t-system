import { nextSlot, planCourtQueues, type QueueMatch } from '@s2t/domain';
import { DivisionRules } from '@s2t/shared';
import type { Db } from './division-context.js';

/** The event happens in Brazil (no daylight saving time since 2019). */
const BRAZIL_OFFSET = '-03:00';

/**
 * Recomputes the automatic court queues of a tournament and stores, for every match not
 * started yet, its court and projected start (`scheduledAt`). Started and finished matches
 * are kept as they are. Called after anything that changes what can be played next.
 * Match versions are not bumped: the queue is a projection, not a scoring change.
 */
export async function replanQueues(tx: Db, tournamentId: string, now = new Date()) {
  const tournament = await tx.tournament.findUnique({
    where: { id: tournamentId },
    select: {
      status: true,
      date: true,
      firstMatchTime: true,
      courts: {
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          divisions: { orderBy: { sortOrder: 'asc' }, select: { divisionId: true } },
        },
      },
      divisions: { select: { id: true, rules: true } },
    },
  });
  if (!tournament || tournament.status === 'FINISHED') return;

  const matches = await tx.match.findMany({
    where: { division: { tournamentId } },
    select: {
      id: true,
      divisionId: true,
      stage: true,
      round: true,
      position: true,
      status: true,
      courtId: true,
      scheduledAt: true,
      startedAt: true,
      finishedAt: true,
      teamAId: true,
      teamBId: true,
      teamASourceLabel: true,
      teamBSourceLabel: true,
      winnerNextMatchId: true,
      loserNextMatchId: true,
    },
  });

  // ── Dependencies: what must be over before each match can be played ──
  const after = new Map<string, Set<string>>(matches.map((m) => [m.id, new Set()]));
  const groupMatches = new Map<string, string[]>();
  for (const m of matches) {
    if (m.stage !== 'GROUP') continue;
    const list = groupMatches.get(m.divisionId) ?? [];
    list.push(m.id);
    groupMatches.set(m.divisionId, list);
  }
  const bracketIndex = new Map(
    matches
      .filter((m) => m.stage === 'KNOCKOUT')
      .map((m) => [`${m.divisionId}:${m.round}:${m.position}`, m.id]),
  );
  for (const m of matches) {
    // Explicit routing (double elimination): winner and loser feed other matches.
    for (const target of [m.winnerNextMatchId, m.loserNextMatchId]) {
      if (target) after.get(target)?.add(m.id);
    }
    // Single-elimination bracket: the winner feeds the next round by position.
    if (m.stage === 'KNOCKOUT' && !m.winnerNextMatchId) {
      const slot = nextSlot(m.round, m.position);
      const target = slot && bracketIndex.get(`${m.divisionId}:${slot.round}:${slot.position}`);
      if (target) after.get(target)!.add(m.id);
    }
    // The bracket after a group stage needs the whole group stage.
    const fromGroups = [m.teamASourceLabel, m.teamBSourceLabel].some((s) => s?.startsWith('G:'));
    if (m.stage !== 'GROUP' && fromGroups) {
      for (const id of groupMatches.get(m.divisionId) ?? []) after.get(m.id)!.add(id);
    }
  }

  // ── Play order inside a division: group rounds, then bracket depth ──
  const depth = new Map<string, number>();
  const depthOf = (id: string): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    depth.set(id, 0); // guards against cycles
    let d = 0;
    for (const dep of after.get(id) ?? []) d = Math.max(d, depthOf(dep) + 1);
    depth.set(id, d);
    return d;
  };
  const queueMatches: QueueMatch[] = matches.map((m) => ({
    id: m.id,
    divisionId: m.divisionId,
    status: m.status,
    courtId: m.courtId,
    startedAt: m.startedAt,
    finishedAt: m.finishedAt,
    teamIds: [m.teamAId, m.teamBId],
    order: m.stage === 'GROUP' ? m.round : 1000 + depthOf(m.id),
    position: m.position,
    after: [...after.get(m.id)!],
  }));

  const day = tournament.date?.toISOString().slice(0, 10);
  const start = day ? new Date(`${day}T${tournament.firstMatchTime}:00${BRAZIL_OFFSET}`) : now;
  const slots = planCourtQueues({
    courts: tournament.courts.map((c) => ({
      id: c.id,
      divisionIds: c.divisions.map((d) => d.divisionId),
    })),
    matches: queueMatches,
    minutesByDivision: new Map(
      tournament.divisions.map((d) => [d.id, DivisionRules.parse(d.rules).estimatedMatchMinutes]),
    ),
    start,
    now,
  });

  // ── Store the projection (only matches not started yet, only when it changed) ──
  const planned = new Map(slots.map((s) => [s.matchId, s]));
  for (const m of matches) {
    if (m.status !== 'SCHEDULED') continue;
    const slot = planned.get(m.id);
    const courtId = slot?.courtId ?? null;
    const scheduledAt = slot?.startsAt ?? null;
    if (m.courtId === courtId && m.scheduledAt?.getTime() === scheduledAt?.getTime()) continue;
    await tx.match.update({ where: { id: m.id }, data: { courtId, scheduledAt } });
  }
}
