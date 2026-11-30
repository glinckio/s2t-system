import { HttpStatus, Injectable } from '@nestjs/common';
import {
  computeMatchState,
  replayRallies,
  undoLastRally,
  validateFinalScore,
  walkoverScore,
  type SetScore,
  type Side,
} from '@s2t/domain';
import type {
  ManualScoreRequest,
  PointRequest,
  ReopenRequest,
  UndoRequest,
  VersionRequest,
  WalkoverRequest,
} from '@s2t/shared';
import { AppException, conflict, notFound } from '../common/app-exception.js';
import type { RequestUser } from '../common/decorators.js';
import { assertVersionedUpdate } from '../common/prisma-errors.js';
import { type DomainEvent, DomainEventsService } from '../events/domain-events.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { loadDivisionContext, rulesForStage, type Db } from './division-context.js';
import { advanceFromMatch } from './knockout.service.js';
import { replanQueues } from './queue.js';
import { matchViewSelect } from './competition-queries.service.js';
import { isClosed, parseSets } from './match-mapping.js';

const matchSelect = {
  id: true,
  divisionId: true,
  stage: true,
  round: true,
  position: true,
  status: true,
  teamAId: true,
  teamBId: true,
  winnerId: true,
  winnerNextMatchId: true,
  winnerNextSide: true,
  loserNextMatchId: true,
  loserNextSide: true,
  sets: true,
  version: true,
  startedAt: true,
  court: { select: { scorekeeperId: true } },
} satisfies Prisma.MatchSelect;

type LoadedMatch = Prisma.MatchGetPayload<{ select: typeof matchSelect }>;

interface Outcome {
  tournamentId: string;
  divisionId: string;
  matchIds: string[];
  /** Standings change only when a group match opens/closes or its closed score changes. */
  standingsChanged: boolean;
  /** The match started, finished or reopened: court queues were recomputed. */
  queueChanged?: boolean;
}

@Injectable()
export class ScoringService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: DomainEventsService,
  ) {}

  start(matchId: string, input: VersionRequest, user: RequestUser) {
    return this.mutate(matchId, input.version, user, NEVER, async (tx, match, ctx) => {
      requireInProgress(ctx.tournamentStatus);
      requireTeams(match);
      if (match.status !== 'SCHEDULED') throw invalidTransition(match.status, 'IN_PROGRESS');
      await this.save(tx, match, { status: 'IN_PROGRESS', startedAt: new Date() });
      return { matchIds: [match.id], standingsChanged: false };
    });
  }

  /** Match started by mistake: back to scheduled while no point was scored. */
  unstart(matchId: string, input: VersionRequest, user: RequestUser) {
    return this.mutate(matchId, input.version, user, NEVER, async (tx, match) => {
      if (match.status !== 'IN_PROGRESS') throw invalidTransition(match.status, 'SCHEDULED');
      if ((await tx.matchRally.count({ where: { matchId } })) > 0)
        throw conflict('MATCH_HAS_POINTS');
      await this.save(tx, match, { status: 'SCHEDULED', startedAt: null });
      return { matchIds: [match.id], standingsChanged: false };
    });
  }

  point(matchId: string, input: PointRequest, user: RequestUser) {
    // Retry of a point already recorded (lost response / offline queue): no-op.
    const alreadyApplied = async (tx: Db) =>
      input.clientActionId !== undefined &&
      (await tx.matchRally.count({
        where: { matchId, clientActionId: input.clientActionId },
      })) > 0;

    return this.mutate(matchId, input.version, user, alreadyApplied, async (tx, match, ctx) => {
      if (isClosed(match.status)) throw conflict('MATCH_ALREADY_FINISHED');
      if (match.status !== 'IN_PROGRESS') throw invalidTransition(match.status, 'IN_PROGRESS');
      const rules = rulesForStage(ctx.rules, match.stage);

      const rallies = await loadRallies(tx, matchId);
      const sets = replayRallies([...rallies, input.side], rules);
      await tx.matchRally.create({
        data: {
          matchId,
          sequence: rallies.length + 1,
          side: input.side,
          clientActionId: input.clientActionId ?? null,
          createdById: user.id,
        },
      });

      const state = computeMatchState(sets, rules);
      const winnerId = state.winner ? teamOf(match, state.winner) : null;
      await this.save(tx, match, {
        sets: toJson(sets),
        ...(state.finished ? { status: 'FINISHED', winnerId, finishedAt: new Date() } : {}),
      });

      const matchIds = [match.id];
      if (state.finished) await pushNext(tx, match, winnerId, matchIds);
      return { matchIds, standingsChanged: state.finished && match.stage === 'GROUP' };
    });
  }

  undo(matchId: string, input: UndoRequest, user: RequestUser) {
    // Retry of an undo whose rally is already gone: no-op.
    const alreadyApplied = async (tx: Db) =>
      input.sequence !== undefined &&
      (await tx.matchRally.count({ where: { matchId, sequence: input.sequence } })) === 0;

    return this.mutate(matchId, input.version, user, alreadyApplied, async (tx, match, ctx) => {
      if (match.status !== 'IN_PROGRESS' && match.status !== 'FINISHED') {
        throw invalidTransition(match.status, 'IN_PROGRESS');
      }
      const rules = rulesForStage(ctx.rules, match.stage);
      const all = await loadRallies(tx, matchId);
      // The device asked to remove a specific rally that is no longer the last one.
      if (input.sequence !== undefined && input.sequence !== all.length) {
        throw conflict('VERSION_CONFLICT', { currentVersion: match.version });
      }
      const rallies = undoLastRally(all);
      await tx.matchRally.deleteMany({ where: { matchId, sequence: rallies.length + 1 } });

      const sets = replayRallies(rallies, rules);
      const wasFinished = match.status === 'FINISHED';
      await this.save(tx, match, {
        sets: toJson(sets),
        ...(wasFinished ? { status: 'IN_PROGRESS', winnerId: null, finishedAt: null } : {}),
      });

      const matchIds = [match.id];
      if (wasFinished) {
        await audit(tx, match, user, 'UNDO_REOPEN', { sets: match.sets }, { sets });
        await pushNext(tx, match, null, matchIds);
      }
      return { matchIds, standingsChanged: wasFinished && match.stage === 'GROUP' };
    });
  }

  walkover(matchId: string, input: WalkoverRequest, user: RequestUser) {
    return this.mutate(matchId, input.version, user, NEVER, async (tx, match, ctx) => {
      requireInProgress(ctx.tournamentStatus);
      requireTeams(match);
      if (match.status !== 'SCHEDULED') throw invalidTransition(match.status, 'WALKOVER');
      const sets = walkoverScore(rulesForStage(ctx.rules, match.stage), input.winner);
      const winnerId = teamOf(match, input.winner);
      await this.save(tx, match, {
        status: 'WALKOVER',
        sets: toJson(sets),
        winnerId,
        finishedAt: new Date(),
      });
      await audit(tx, match, user, 'WALKOVER', snapshot(match), { sets, winnerId }, input.reason);

      const matchIds = [match.id];
      await pushNext(tx, match, winnerId, matchIds);
      return { matchIds, standingsChanged: match.stage === 'GROUP' };
    });
  }

  /** Admin types the final score: manual entry (no live scoring) or correction. */
  manualScore(matchId: string, input: ManualScoreRequest, user: RequestUser) {
    return this.mutate(matchId, input.version, user, NEVER, async (tx, match, ctx) => {
      requireInProgress(ctx.tournamentStatus);
      requireTeams(match);
      const state = validateFinalScore(input.sets, rulesForStage(ctx.rules, match.stage));
      const winnerId = teamOf(match, state.winner!);

      await tx.matchRally.deleteMany({ where: { matchId } });
      const now = new Date();
      await this.save(tx, match, {
        status: 'FINISHED',
        sets: toJson(input.sets),
        winnerId,
        startedAt: match.startedAt ?? now,
        finishedAt: now,
      });
      await audit(
        tx,
        match,
        user,
        'MANUAL_SCORE',
        snapshot(match),
        { sets: input.sets, winnerId },
        input.reason,
      );

      const matchIds = [match.id];
      await pushNext(tx, match, winnerId, matchIds);
      return { matchIds, standingsChanged: match.stage === 'GROUP' };
    });
  }

  /** Admin override: wipes score and points, back to scheduled. */
  reset(matchId: string, input: ReopenRequest, user: RequestUser) {
    return this.mutate(matchId, input.version, user, NEVER, async (tx, match) => {
      if (match.status === 'SCHEDULED') throw invalidTransition(match.status, 'SCHEDULED');
      await tx.matchRally.deleteMany({ where: { matchId } });
      await this.save(tx, match, {
        status: 'SCHEDULED',
        sets: [],
        winnerId: null,
        startedAt: null,
        finishedAt: null,
      });
      await audit(tx, match, user, 'RESET', snapshot(match), { sets: [] }, input.reason);

      const matchIds = [match.id];
      await pushNext(tx, match, null, matchIds);
      return { matchIds, standingsChanged: match.stage === 'GROUP' && isClosed(match.status) };
    });
  }

  // ── internals ──

  private async mutate(
    matchId: string,
    version: number,
    user: RequestUser,
    /** Returns true when this exact request was already applied (safe retry). */
    alreadyApplied: (tx: Db) => Promise<boolean>,
    run: (
      tx: Db,
      match: LoadedMatch,
      ctx: Awaited<ReturnType<typeof loadDivisionContext>>,
    ) => Promise<Omit<Outcome, 'tournamentId' | 'divisionId'>>,
  ) {
    const outcome = await this.prisma.$transaction(async (tx): Promise<Outcome | null> => {
      const match = await tx.match.findUnique({ where: { id: matchId }, select: matchSelect });
      if (!match) throw notFound('match');
      authorize(user, match);
      // Checked before the version: a retry carries the version it was first sent with.
      if (await alreadyApplied(tx)) return null;
      if (match.version !== version) {
        throw conflict('VERSION_CONFLICT', { currentVersion: match.version });
      }
      const ctx = await loadDivisionContext(tx, match.divisionId);
      const result = await run(tx, match, ctx);
      // A match that started, finished or reopened changes what each court plays next.
      const now = await tx.match.findUnique({ where: { id: matchId }, select: { status: true } });
      const queueChanged = now?.status !== match.status;
      if (queueChanged) await replanQueues(tx, ctx.tournamentId);
      return {
        ...result,
        tournamentId: ctx.tournamentId,
        divisionId: match.divisionId,
        queueChanged,
      };
    });

    if (outcome === null) return this.view(matchId);

    const events: DomainEvent[] = outcome.matchIds.map((id) => ({
      type: 'match.updated',
      tournamentId: outcome.tournamentId,
      divisionId: outcome.divisionId,
      matchId: id,
    }));
    if (outcome.standingsChanged) {
      events.push({
        type: 'standings.updated',
        tournamentId: outcome.tournamentId,
        divisionId: outcome.divisionId,
      });
    }
    if (outcome.queueChanged) {
      events.push({ type: 'schedule.updated', tournamentId: outcome.tournamentId });
    }
    this.events.publish(...events);

    return this.view(matchId);
  }

  /** Match state returned to clients, with the rally count (next undo target). */
  private async view(matchId: string) {
    const { _count, ...match } = await this.prisma.match.findUniqueOrThrow({
      where: { id: matchId },
      select: { ...matchViewSelect, _count: { select: { rallies: true } } },
    });
    return { ...match, rallyCount: _count.rallies };
  }

  /** Version-checked update (a concurrent writer makes this fail with 409). */
  private async save(tx: Db, match: LoadedMatch, data: Prisma.MatchUncheckedUpdateManyInput) {
    const { count } = await tx.match.updateMany({
      where: { id: match.id, version: match.version },
      data: { ...data, version: { increment: 1 } },
    });
    await assertVersionedUpdate(
      count,
      () => tx.match.findUnique({ where: { id: match.id }, select: { version: true } }),
      'match',
    );
  }
}

const NEVER = () => Promise.resolve(false);

function authorize(user: RequestUser, match: LoadedMatch): void {
  if (user.role === 'ADMIN') return;
  const assigned = match.court?.scorekeeperId;
  if (assigned && assigned !== user.id) {
    throw new AppException(HttpStatus.FORBIDDEN, 'MATCH_COURT_FORBIDDEN');
  }
}

function requireInProgress(status: string): void {
  if (status !== 'IN_PROGRESS') throw conflict('TOURNAMENT_NOT_IN_PROGRESS');
}

function requireTeams(match: LoadedMatch): void {
  if (!match.teamAId || !match.teamBId) throw conflict('MATCH_TEAMS_UNDEFINED');
}

function invalidTransition(from: string, to: string) {
  return conflict('MATCH_INVALID_TRANSITION', { from, to });
}

function teamOf(match: LoadedMatch, side: Side): string {
  return (side === 'A' ? match.teamAId : match.teamBId)!;
}

async function loadRallies(tx: Db, matchId: string): Promise<Side[]> {
  const rows = await tx.matchRally.findMany({
    where: { matchId },
    orderBy: { sequence: 'asc' },
    select: { side: true },
  });
  return rows.map((r) => r.side);
}

async function pushNext(tx: Db, match: LoadedMatch, winnerId: string | null, ids: string[]) {
  ids.push(...(await advanceFromMatch(tx, match, winnerId)));
}

function snapshot(match: LoadedMatch) {
  return { status: match.status, sets: parseSets(match.sets), winnerId: match.winnerId };
}

function toJson(sets: readonly SetScore[]): Prisma.InputJsonValue {
  return sets.map((s) => ({ a: s.a, b: s.b }));
}

async function audit(
  tx: Db,
  match: LoadedMatch,
  user: RequestUser,
  action: string,
  before: unknown,
  after: unknown,
  reason?: string,
) {
  await tx.scoreAudit.create({
    data: {
      matchId: match.id,
      userId: user.id,
      action,
      before: before as Prisma.InputJsonValue,
      after: after as Prisma.InputJsonValue,
      reason: reason ?? null,
    },
  });
}
