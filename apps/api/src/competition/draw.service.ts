import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  DomainError,
  buildFirstRound,
  canGenerateMatches,
  distributeIntoGroups,
  encodeSource,
  groupLabel,
  planDoubleElimination,
  planKnockout,
  roundRobinRounds,
  type Seeded,
  seedTeams,
} from '@s2t/domain';
import { ErrorCode } from '@s2t/shared';
import { conflict, unprocessable } from '../common/app-exception.js';
import { DomainEventsService } from '../events/domain-events.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type Db, loadDivisionContext } from './division-context.js';
import { replanQueues } from './queue.js';

/** Cryptographically random draw (fairness: nobody can predict or replay it). */
const secureRng = () => randomInt(0, 2 ** 32) / 2 ** 32;

@Injectable()
export class DrawService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: DomainEventsService,
  ) {}

  /**
   * Builds the competition from the CONFIRMED teams, by format: groups (or one table) with
   * every round-robin match, or the whole bracket for single elimination.
   */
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

      switch (ctx.rules.format) {
        case 'ROUND_ROBIN':
          await createGroups(tx, divisionId, distributeIntoGroups(teams, 1, secureRng));
          break;
        case 'GROUPS_KNOCKOUT': {
          const { groupCount, qualifiers } = ctx.rules.groupStage!;
          if (qualifiers > teams.length) {
            throw new DomainError(ErrorCode.BRACKET_QUALIFIERS_EXCEED_TEAMS, {
              teams: teams.length,
              qualifiers,
            });
          }
          await createGroups(tx, divisionId, distributeIntoGroups(teams, groupCount, secureRng));
          break;
        }
        case 'SINGLE_ELIMINATION': {
          // Straight bracket: seeds first, the rest drawn; byes go to the top seeds.
          const plan = planKnockout(buildFirstRound(seedTeams(teams, secureRng)));
          await tx.match.createMany({
            data: plan.map((m) => ({
              divisionId,
              stage: 'KNOCKOUT' as const,
              round: m.round,
              position: m.position,
              teamAId: m.teamAId,
              teamBId: m.teamBId,
              teamASourceLabel: encodeSource(m.sourceA),
              teamBSourceLabel: encodeSource(m.sourceB),
            })),
          });
          break;
        }
        case 'DOUBLE_ELIMINATION':
          await createDoubleElimination(tx, divisionId, seedTeams(teams, secureRng));
          break;
        default:
          throw unprocessable('FORMAT_NOT_AVAILABLE', { format: ctx.rules.format });
      }

      await tx.division.update({
        where: { id: divisionId },
        data: { drawOrder: [], version: { increment: 1 } },
      });
      await replanQueues(tx, ctx.tournamentId);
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
      await replanQueues(tx, ctx.tournamentId);
      return ctx.tournamentId;
    });

    this.events.publish(
      { type: 'draw.updated', tournamentId, divisionId },
      { type: 'schedule.updated', tournamentId },
    );
  }
}

/** Creates the groups and every round-robin match inside each one. */
async function createGroups(tx: Db, divisionId: string, groups: string[][]): Promise<void> {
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
}

const STAGE_OF = { WINNERS: 'KNOCKOUT', LOSERS: 'LOSERS', GRAND_FINAL: 'GRAND_FINAL' } as const;

/**
 * Winners bracket + losers bracket + grand final. Every match stores where its winner and
 * loser go next, because a double elimination cannot be derived from round/position.
 */
async function createDoubleElimination(
  tx: Db,
  divisionId: string,
  seeded: Seeded[],
): Promise<void> {
  const plan = planDoubleElimination(seeded);
  const ids = new Map<string, string>();
  for (const m of plan) {
    const created = await tx.match.create({
      data: {
        divisionId,
        stage: STAGE_OF[m.bracket],
        round: m.round,
        position: m.position,
        teamAId: m.teamAId,
        teamBId: m.teamBId,
        teamASourceLabel: encodeSource(m.sourceA),
        teamBSourceLabel: encodeSource(m.sourceB),
      },
      select: { id: true },
    });
    ids.set(m.key, created.id);
  }
  for (const m of plan) {
    if (!m.winnerTo && !m.loserTo) continue;
    await tx.match.update({
      where: { id: ids.get(m.key)! },
      data: {
        winnerNextMatchId: m.winnerTo ? ids.get(m.winnerTo.key)! : null,
        winnerNextSide: m.winnerTo?.side ?? null,
        loserNextMatchId: m.loserTo ? ids.get(m.loserTo.key)! : null,
        loserNextSide: m.loserTo?.side ?? null,
      },
    });
  }
}
