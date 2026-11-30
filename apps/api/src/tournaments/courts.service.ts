import { Injectable } from '@nestjs/common';
import type { CourtDivisionsOrderRequest, CourtRequest } from '@s2t/shared';
import { replanQueues } from '../competition/queue.js';
import { conflict, notFound, unprocessable } from '../common/app-exception.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import { DomainEventsService } from '../events/domain-events.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class CourtsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: DomainEventsService,
  ) {}

  list(tournamentId: string) {
    return this.prisma.court.findMany({
      where: { tournamentId },
      orderBy: { sortOrder: 'asc' },
      include: { divisions: { orderBy: { sortOrder: 'asc' }, select: { divisionId: true } } },
    });
  }

  /** New order of the divisions a court plays (same divisions). Queues follow. */
  async orderDivisions(id: string, input: CourtDivisionsOrderRequest) {
    const court = await this.prisma.court.findUnique({
      where: { id },
      select: { tournamentId: true, divisions: { select: { divisionId: true } } },
    });
    if (!court) throw notFound('court');
    const current = new Set(court.divisions.map((d) => d.divisionId));
    const next = new Set(input.divisionIds);
    if (current.size !== next.size || [...next].some((d) => !current.has(d))) {
      throw unprocessable('COURT_DIVISIONS_MISMATCH');
    }
    await this.prisma.$transaction(async (tx) => {
      for (const [sortOrder, divisionId] of input.divisionIds.entries()) {
        await tx.courtDivision.update({
          where: { courtId_divisionId: { courtId: id, divisionId } },
          data: { sortOrder },
        });
      }
      await replanQueues(tx, court.tournamentId);
    });
    this.events.publish(
      { type: 'tournament.updated', tournamentId: court.tournamentId },
      { type: 'schedule.updated', tournamentId: court.tournamentId },
    );
  }

  async create(tournamentId: string, input: CourtRequest) {
    const exists = await this.prisma.tournament.count({ where: { id: tournamentId } });
    if (!exists) throw notFound('tournament');
    await this.assertScorekeeper(input.scorekeeperId);
    const court = await this.withUniqueName(input.name, () =>
      this.prisma.court.create({ data: { tournamentId, ...input } }),
    );
    this.events.publish({ type: 'tournament.updated', tournamentId });
    return court;
  }

  async update(id: string, input: CourtRequest) {
    await this.assertScorekeeper(input.scorekeeperId);
    const court = await this.withUniqueName(input.name, () =>
      this.prisma.court.update({ where: { id }, data: input }),
    );
    this.events.publish({ type: 'tournament.updated', tournamentId: court.tournamentId });
    return court;
  }

  async remove(id: string): Promise<void> {
    // Matches keep existing with court = null (onDelete: SetNull) and show up as unassigned.
    const court = await this.prisma.$transaction(async (tx) => {
      const deleted = await tx.court.delete({ where: { id } });
      await replanQueues(tx, deleted.tournamentId);
      return deleted;
    });
    this.events.publish(
      { type: 'tournament.updated', tournamentId: court.tournamentId },
      { type: 'schedule.updated', tournamentId: court.tournamentId },
    );
  }

  private async assertScorekeeper(userId: string | null | undefined): Promise<void> {
    if (!userId) return;
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw notFound('user');
  }

  private async withUniqueName<T>(name: string, run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('COURT_NAME_TAKEN', { name });
      throw error;
    }
  }
}
