import { Injectable } from '@nestjs/common';
import { findScheduleConflicts, type ScheduledMatch } from '@s2t/domain';
import { DivisionRules, type ScheduleRequest } from '@s2t/shared';
import { conflict, notFound, unprocessable } from '../common/app-exception.js';
import { assertVersionedUpdate } from '../common/prisma-errors.js';
import { DomainEventsService } from '../events/domain-events.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ScheduleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: DomainEventsService,
  ) {}

  /**
   * Applies court/time changes atomically. The whole tournament schedule is checked:
   * no two matches on the same court at once, no team in two matches at once.
   */
  async apply(tournamentId: string, input: ScheduleRequest) {
    await this.prisma.$transaction(async (tx) => {
      const tournament = await tx.tournament.findUnique({
        where: { id: tournamentId },
        select: { status: true, courts: { select: { id: true } } },
      });
      if (!tournament) throw notFound('tournament');
      if (tournament.status === 'FINISHED') throw conflict('TOURNAMENT_INVALID_TRANSITION');

      const courtIds = new Set(tournament.courts.map((c) => c.id));
      for (const item of input.items) {
        if (item.courtId && !courtIds.has(item.courtId)) {
          throw unprocessable('COURT_NOT_IN_TOURNAMENT', { courtId: item.courtId });
        }
      }

      const all = await tx.match.findMany({
        where: { division: { tournamentId } },
        select: {
          id: true,
          courtId: true,
          scheduledAt: true,
          teamAId: true,
          teamBId: true,
          divisionId: true,
          division: { select: { rules: true } },
        },
      });
      const byId = new Map(all.map((m) => [m.id, m]));
      for (const item of input.items) {
        if (!byId.has(item.matchId)) throw notFound('match');
      }

      const changes = new Map(input.items.map((i) => [i.matchId, i]));
      const durations = new Map<string, number>();
      const planned: ScheduledMatch[] = all.map((m) => {
        const change = changes.get(m.id);
        let minutes = durations.get(m.divisionId);
        if (minutes === undefined) {
          minutes = DivisionRules.parse(m.division.rules).estimatedMatchMinutes;
          durations.set(m.divisionId, minutes);
        }
        return {
          id: m.id,
          courtId: change ? change.courtId : m.courtId,
          startsAt: change ? change.scheduledAt : m.scheduledAt,
          durationMinutes: minutes,
          teamIds: [m.teamAId, m.teamBId],
        };
      });

      const conflicts = findScheduleConflicts(planned).filter((c) =>
        c.matchIds.some((id) => changes.has(id)),
      );
      if (conflicts.length > 0) throw conflict('SCHEDULE_CONFLICT', { conflicts });

      for (const item of input.items) {
        const { count } = await tx.match.updateMany({
          where: { id: item.matchId, version: item.version },
          data: { courtId: item.courtId, scheduledAt: item.scheduledAt, version: { increment: 1 } },
        });
        await assertVersionedUpdate(
          count,
          () => tx.match.findUnique({ where: { id: item.matchId }, select: { version: true } }),
          'match',
        );
      }
    });

    this.events.publish({ type: 'schedule.updated', tournamentId });
  }
}
