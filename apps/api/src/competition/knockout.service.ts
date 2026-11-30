import { Injectable } from '@nestjs/common';
import {
  buildFirstRound,
  encodeSource,
  groupsNeedingDraw,
  nextSlot,
  planKnockout,
  rankQualifiers,
} from '@s2t/domain';
import type { MatchStage } from '@s2t/shared';
import type { Side } from '@s2t/domain';
import { conflict, unprocessable } from '../common/app-exception.js';
import { DomainEventsService } from '../events/domain-events.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { loadDivisionContext, type Db } from './division-context.js';
import { replanQueues } from './queue.js';
import { computeDivisionStandings } from './standings.service.js';

interface KnockoutSlotMatch {
  id: string;
  divisionId: string;
  stage: MatchStage;
  round: number;
  position: number;
  teamAId: string | null;
  teamBId: string | null;
  winnerNextMatchId: string | null;
  winnerNextSide: Side | null;
  loserNextMatchId: string | null;
  loserNextSide: Side | null;
}

@Injectable()
export class KnockoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: DomainEventsService,
  ) {}

  /** Builds the whole bracket from final group standings (admin action). */
  async generate(divisionId: string) {
    const tournamentId = await this.prisma.$transaction(async (tx) => {
      const ctx = await loadDivisionContext(tx, divisionId);
      // Only "groups + knockout" builds its bracket after the group stage.
      const groupStage = ctx.rules.format === 'GROUPS_KNOCKOUT' ? ctx.rules.groupStage : undefined;
      if (!groupStage || !ctx.rules.knockoutMatchRules) {
        throw unprocessable('KNOCKOUT_NOT_CONFIGURED');
      }
      if (ctx.tournamentStatus !== 'IN_PROGRESS') throw conflict('TOURNAMENT_NOT_IN_PROGRESS');
      if ((await tx.match.count({ where: { divisionId, stage: 'KNOCKOUT' } })) > 0) {
        throw conflict('KNOCKOUT_ALREADY_GENERATED');
      }
      const pending = await tx.match.count({
        where: { divisionId, stage: 'GROUP', status: { in: ['SCHEDULED', 'IN_PROGRESS'] } },
      });
      if (pending > 0) throw conflict('GROUP_MATCHES_PENDING', { pending });

      const standings = await computeDivisionStandings(tx, divisionId);
      const needDraw = groupsNeedingDraw(
        standings.map((g) => g.rows),
        groupStage.qualifiers,
      );
      if (needDraw.length > 0) {
        throw conflict('STANDINGS_DRAW_REQUIRED', {
          groups: needDraw.map((i) => standings[i]!.name),
        });
      }

      // Overall table → the N best, seeded by campaign (1st × last…).
      const seeded = rankQualifiers(
        standings.map((g) => g.rows),
        groupStage.qualifiers,
      );
      const plan = planKnockout(buildFirstRound(seeded));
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
      await replanQueues(tx, ctx.tournamentId);
      return ctx.tournamentId;
    });

    this.events.publish(
      { type: 'draw.updated', tournamentId, divisionId },
      { type: 'schedule.updated', tournamentId },
    );
  }

  /** Removes the bracket while no knockout match has been played (e.g. draw was corrected). */
  async remove(divisionId: string) {
    const tournamentId = await this.prisma.$transaction(async (tx) => {
      const ctx = await loadDivisionContext(tx, divisionId);
      const played = await tx.match.count({
        where: {
          divisionId,
          stage: 'KNOCKOUT',
          OR: [{ status: { not: 'SCHEDULED' } }, { rallies: { some: {} } }],
        },
      });
      if (played > 0) throw conflict('DRAW_LOCKED');
      await tx.match.deleteMany({ where: { divisionId, stage: 'KNOCKOUT' } });
      await replanQueues(tx, ctx.tournamentId);
      return ctx.tournamentId;
    });
    this.events.publish(
      { type: 'draw.updated', tournamentId, divisionId },
      { type: 'schedule.updated', tournamentId },
    );
  }
}

/**
 * Moves the teams of a finished match forward (or clears them with winnerId = null when
 * the result is undone): the winner to its next match, and in a double elimination the
 * loser to the losers bracket. Fails if a target match already started with a different
 * team there. Returns the ids of the matches that changed (for realtime events).
 */
export async function advanceFromMatch(
  tx: Db,
  match: KnockoutSlotMatch,
  winnerId: string | null,
): Promise<string[]> {
  if (match.stage === 'GROUP') return [];
  const changed: string[] = [];

  if (match.winnerNextMatchId && match.winnerNextSide) {
    const id = await fillSlot(tx, match.winnerNextMatchId, match.winnerNextSide, winnerId);
    if (id) changed.push(id);
  } else if (match.stage === 'KNOCKOUT') {
    // Single elimination: the next slot follows from round/position.
    const slot = nextSlot(match.round, match.position);
    if (slot) {
      const next = await tx.match.findFirst({
        where: {
          divisionId: match.divisionId,
          stage: 'KNOCKOUT',
          round: slot.round,
          position: slot.position,
        },
        select: { id: true },
      });
      if (next) {
        const id = await fillSlot(tx, next.id, slot.side, winnerId);
        if (id) changed.push(id);
      }
    }
  }

  if (match.loserNextMatchId && match.loserNextSide) {
    const loserId =
      winnerId === null ? null : winnerId === match.teamAId ? match.teamBId : match.teamAId;
    const id = await fillSlot(tx, match.loserNextMatchId, match.loserNextSide, loserId);
    if (id) changed.push(id);
  }
  return changed;
}

/** Sets one side of a scheduled match. Returns its id when something changed. */
async function fillSlot(
  tx: Db,
  matchId: string,
  side: Side,
  teamId: string | null,
): Promise<string | null> {
  const next = await tx.match.findUnique({
    where: { id: matchId },
    select: {
      id: true,
      status: true,
      teamAId: true,
      teamBId: true,
      _count: { select: { rallies: true } },
    },
  });
  if (!next) return null;
  const current = side === 'A' ? next.teamAId : next.teamBId;
  if (current === teamId) return null;
  if (next.status !== 'SCHEDULED' || next._count.rallies > 0) {
    throw conflict('MATCH_NEXT_ALREADY_STARTED', { nextMatchId: next.id });
  }
  await tx.match.update({
    where: { id: next.id },
    data: {
      ...(side === 'A' ? { teamAId: teamId } : { teamBId: teamId }),
      version: { increment: 1 },
    },
  });
  return next.id;
}
