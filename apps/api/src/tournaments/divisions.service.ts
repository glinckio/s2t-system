import { Injectable } from '@nestjs/common';
import {
  type CreateDivisionRequest,
  type DivisionRules,
  PLAYABLE_FORMATS,
  type UpdateDivisionRequest,
} from '@s2t/shared';
import { conflict, notFound, unprocessable } from '../common/app-exception.js';
import { assertVersionedUpdate, isUniqueViolation } from '../common/prisma-errors.js';
import { DomainEventsService } from '../events/domain-events.service.js';
import { replanQueues } from '../competition/queue.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';

/** Divisions are editable until matches exist or the tournament starts. */
const EDITABLE_STATUSES = ['DRAFT', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED'] as const;

@Injectable()
export class DivisionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: DomainEventsService,
    private readonly storage: StorageService,
  ) {}

  list(tournamentId: string) {
    return this.prisma.division.findMany({
      where: { tournamentId },
      orderBy: { sortOrder: 'asc' },
      include: {
        _count: { select: { teams: true, matches: true } },
        courts: { select: { courtId: true } },
      },
    });
  }

  async get(id: string) {
    const division = await this.prisma.division.findUnique({ where: { id } });
    if (!division) throw notFound('division');
    return division;
  }

  async create(tournamentId: string, input: CreateDivisionRequest) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      select: { status: true },
    });
    if (!tournament) throw notFound('tournament');
    if (!isEditable(tournament.status)) throw conflict('DIVISION_LOCKED');
    assertPlayable(input.rules);
    this.storage.assertOwnedUrl(input.bannerUrl);

    const { courtIds, ...data } = input;
    try {
      const division = await this.prisma.$transaction(async (tx) => {
        const created = await tx.division.create({ data: { tournamentId, ...data } });
        await syncCourts(tx, tournamentId, created.id, courtIds);
        await replanQueues(tx, tournamentId);
        return created;
      });
      this.events.publish(
        { type: 'tournament.updated', tournamentId },
        { type: 'schedule.updated', tournamentId },
      );
      return division;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict('DIVISION_ALREADY_EXISTS', {
          modality: input.modality,
          category: input.category,
        });
      }
      throw error;
    }
  }

  async update(id: string, input: UpdateDivisionRequest) {
    const { version, courtIds, ...data } = input;
    this.storage.assertOwnedUrl(data.bannerUrl);
    const division = await this.loadForChange(id);
    // Draw order is the only thing that may change after matches exist (tie resolution).
    const changesStructure = data.rules !== undefined;
    if (changesStructure && (division.hasMatches || !division.editable)) {
      throw conflict('DIVISION_LOCKED');
    }
    if (data.rules) {
      assertPlayable(data.rules);
      const confirmed = await this.prisma.team.count({
        where: { divisionId: id, registrationStatus: 'CONFIRMED' },
      });
      if (data.rules.maxTeams < confirmed) {
        throw conflict('DIVISION_MAX_TEAMS_TOO_LOW', { confirmed });
      }
    }

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.division.updateMany({
        where: { id, version },
        data: { ...data, version: { increment: 1 } },
      });
      await assertVersionedUpdate(
        count,
        () => tx.division.findUnique({ where: { id }, select: { version: true } }),
        'division',
      );
      // Courts can change at any time (even during the tournament): the queues follow.
      if (courtIds) await syncCourts(tx, division.tournamentId, id, courtIds);
      if (courtIds || data.rules) await replanQueues(tx, division.tournamentId);
    });
    this.events.publish(
      { type: 'tournament.updated', tournamentId: division.tournamentId },
      { type: 'schedule.updated', tournamentId: division.tournamentId },
    );
    return this.get(id);
  }

  async remove(id: string): Promise<void> {
    const division = await this.loadForChange(id);
    if (division.hasMatches || !division.editable) throw conflict('DIVISION_LOCKED');
    if (division.teamCount > 0) throw conflict('DIVISION_HAS_TEAMS');
    await this.prisma.division.delete({ where: { id } });
    this.events.publish({ type: 'tournament.updated', tournamentId: division.tournamentId });
  }

  private async loadForChange(id: string) {
    const division = await this.prisma.division.findUnique({
      where: { id },
      select: {
        tournamentId: true,
        tournament: { select: { status: true } },
        _count: { select: { matches: true, teams: true } },
      },
    });
    if (!division) throw notFound('division');
    return {
      tournamentId: division.tournamentId,
      editable: isEditable(division.tournament.status),
      hasMatches: division._count.matches > 0,
      teamCount: division._count.teams,
    };
  }
}

function isEditable(status: string): boolean {
  return (EDITABLE_STATUSES as readonly string[]).includes(status);
}

/** Double elimination is announced in the form but cannot be played yet. */
function assertPlayable(rules: DivisionRules): void {
  if (!PLAYABLE_FORMATS.includes(rules.format)) {
    throw unprocessable('FORMAT_NOT_AVAILABLE', { format: rules.format });
  }
}

/**
 * Makes the division play on exactly `courtIds`. A court that gains the division puts it
 * at the end of its own order; courts not listed drop it.
 */
async function syncCourts(
  tx: Prisma.TransactionClient,
  tournamentId: string,
  divisionId: string,
  courtIds: readonly string[],
): Promise<void> {
  const valid = await tx.court.findMany({
    where: { tournamentId, id: { in: [...courtIds] } },
    select: { id: true },
  });
  if (valid.length !== new Set(courtIds).size) {
    throw unprocessable('COURT_NOT_IN_TOURNAMENT', { courtIds });
  }
  await tx.courtDivision.deleteMany({ where: { divisionId, courtId: { notIn: [...courtIds] } } });
  const existing = await tx.courtDivision.findMany({
    where: { divisionId },
    select: { courtId: true },
  });
  const have = new Set(existing.map((e) => e.courtId));
  for (const courtId of new Set(courtIds)) {
    if (have.has(courtId)) continue;
    const last = await tx.courtDivision.aggregate({
      where: { courtId },
      _max: { sortOrder: true },
    });
    await tx.courtDivision.create({
      data: { courtId, divisionId, sortOrder: (last._max.sortOrder ?? -1) + 1 },
    });
  }
}
