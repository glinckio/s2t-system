import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  DomainError,
  canGenerateMatches,
  distributeIntoGroups,
  groupLabel,
  roundRobinRounds,
} from '@s2t/domain';
import { ErrorCode } from '@s2t/shared';
import { conflict } from '../common/app-exception.js';
import { DomainEventsService } from '../events/domain-events.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { loadDivisionContext } from './division-context.js';

/** Cryptographically random draw (fairness: nobody can predict or replay it). */
const secureRng = () => randomInt(0, 2 ** 32) / 2 ** 32;

@Injectable()
export class DrawService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: DomainEventsService,
  ) {}

  /** Splits CONFIRMED teams into groups and creates every round-robin match. */
  async generate(divisionId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const ctx = await loadDivisionContext(tx, divisionId);
      if (!canGenerateMatches(ctx.tournamentStatus)) throw conflict('DRAW_NOT_ALLOWED');
      if ((await tx.match.count({ where: { divisionId } })) > 0) {
        throw conflict('DRAW_ALREADY_GENERATED');
      }

      const teams = await tx.team.findMany({
        where: { divisionId, registrationStatus: 'CONFIRMED' },
        select: { id: true, seed: true },
      });
      const groups = distributeIntoGroups(teams, ctx.rules.groupStage.groupCount, secureRng);

      const { qualifiersPerGroup } = ctx.rules.groupStage;
      if (qualifiersPerGroup > 0) {
        const smallest = Math.min(...groups.map((g) => g.length));
        if (smallest < qualifiersPerGroup) {
          throw new DomainError(ErrorCode.BRACKET_QUALIFIERS_EXCEED_GROUP, {
            groupSize: smallest,
            qualifiersPerGroup,
          });
        }
        if (qualifiersPerGroup * groups.length < 2) {
          throw new DomainError(ErrorCode.BRACKET_NOT_ENOUGH_QUALIFIERS);
        }
      }

      for (const [index, teamIds] of groups.entries()) {
        const group = await tx.group.create({
          data: {
            divisionId,
            name: groupLabel(index),
            sortOrder: index,
            teams: { create: teamIds.map((teamId) => ({ teamId })) },
          },
        });
        const matches = roundRobinRounds(teamIds).flatMap((round) =>
          round.pairs.map(([teamAId, teamBId], position) => ({
            divisionId,
            groupId: group.id,
            stage: 'GROUP' as const,
            round: round.round,
            position,
            teamAId,
            teamBId,
          })),
        );
        await tx.match.createMany({ data: matches });
      }

      await tx.division.update({
        where: { id: divisionId },
        data: { drawOrder: [], version: { increment: 1 } },
      });
      return ctx.tournamentId;
    });

    this.events.publish(
      { type: 'draw.updated', tournamentId: result, divisionId },
      { type: 'schedule.updated', tournamentId: result },
    );
  }

  /** Undo the draw while nothing has been played (e.g. a team was confirmed late). */
  async remove(divisionId: string) {
    const tournamentId = await this.prisma.$transaction(async (tx) => {
      const ctx = await loadDivisionContext(tx, divisionId);
      if (!canGenerateMatches(ctx.tournamentStatus)) throw conflict('DRAW_LOCKED');
      const played = await tx.match.count({
        where: { divisionId, OR: [{ status: { not: 'SCHEDULED' } }, { rallies: { some: {} } }] },
      });
      if (played > 0) throw conflict('DRAW_LOCKED');

      await tx.match.deleteMany({ where: { divisionId } });
      await tx.group.deleteMany({ where: { divisionId } });
      await tx.division.update({
        where: { id: divisionId },
        data: { drawOrder: [], version: { increment: 1 } },
      });
      return ctx.tournamentId;
    });

    this.events.publish(
      { type: 'draw.updated', tournamentId, divisionId },
      { type: 'schedule.updated', tournamentId },
    );
  }
}
