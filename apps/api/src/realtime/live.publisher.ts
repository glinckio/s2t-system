import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { type LiveMatch, SocketEvent, SocketRoom } from '@s2t/shared';
import type { Subscription } from 'rxjs';
import { type MatchView, matchViewSelect } from '../competition/competition-queries.service.js';
import { parseSets } from '../competition/match-mapping.js';
import { computeDivisionStandings } from '../competition/standings.service.js';
import { type DomainEvent, DomainEventsService } from '../events/domain-events.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LiveGateway } from './live.gateway.js';

/** Bulk changes (draw, schedule, team edits) are coalesced into one invalidation. */
const INVALIDATE_DEBOUNCE_MS = 250;

/**
 * Turns committed domain events into socket messages.
 * Match/standings messages carry full current state read from the database, and work
 * for the same match/division runs serially, so clients never see older state last.
 */
@Injectable()
export class LivePublisher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LivePublisher.name);
  private subscription: Subscription | undefined;
  private readonly queues = new Map<string, Promise<void>>();
  private readonly invalidateTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly events: DomainEventsService,
    private readonly prisma: PrismaService,
    private readonly gateway: LiveGateway,
  ) {}

  onModuleInit(): void {
    this.subscription = this.events.events$.subscribe((event) => this.handle(event));
  }

  onModuleDestroy(): void {
    this.subscription?.unsubscribe();
    for (const timer of this.invalidateTimers.values()) clearTimeout(timer);
    this.invalidateTimers.clear();
  }

  /** Resolves when every queued publication has been sent (used by tests). */
  async drain(): Promise<void> {
    await Promise.all(this.queues.values());
  }

  private handle(event: DomainEvent): void {
    switch (event.type) {
      case 'match.updated':
        this.enqueue(`match:${event.matchId}`, () => this.publishMatch(event));
        break;
      case 'standings.updated':
        this.enqueue(`standings:${event.divisionId}`, () => this.publishStandings(event));
        break;
      case 'featured.changed':
        this.room(SocketRoom.home()).emit(SocketEvent.featuredChanged, {
          tournamentId: event.tournamentId,
        });
        break;
      case 'prize.drawn':
        // Only the tournament room: the home page joins the featured tournament's room too.
        this.room(SocketRoom.tournament(event.payload.tournamentId)).emit(
          SocketEvent.prizeDrawn,
          event.payload,
        );
        break;
      case 'prizes.changed':
        this.room(SocketRoom.tournament(event.tournamentId)).emit(SocketEvent.prizesChanged, {
          tournamentId: event.tournamentId,
        });
        break;
      case 'charge.updated':
        this.room(SocketRoom.charge(event.payload.chargeId)).emit(
          SocketEvent.chargeUpdated,
          event.payload,
        );
        break;
      case 'tournament.updated':
      case 'schedule.updated':
      case 'draw.updated':
        this.invalidate(event.tournamentId);
        break;
    }
  }

  private async publishMatch(event: Extract<DomainEvent, { type: 'match.updated' }>) {
    const match = await this.prisma.match.findUnique({
      where: { id: event.matchId },
      select: matchViewSelect,
    });
    if (!match) return;
    this.room(SocketRoom.tournament(event.tournamentId)).emit(SocketEvent.matchUpdated, {
      tournamentId: event.tournamentId,
      divisionId: event.divisionId,
      match: toLiveMatch(match),
    });
  }

  private async publishStandings(event: Extract<DomainEvent, { type: 'standings.updated' }>) {
    const groups = await computeDivisionStandings(this.prisma, event.divisionId);
    this.room(SocketRoom.tournament(event.tournamentId)).emit(SocketEvent.standingsUpdated, {
      tournamentId: event.tournamentId,
      divisionId: event.divisionId,
      groups,
    });
  }

  private invalidate(tournamentId: string): void {
    clearTimeout(this.invalidateTimers.get(tournamentId));
    this.invalidateTimers.set(
      tournamentId,
      setTimeout(() => {
        this.invalidateTimers.delete(tournamentId);
        this.room(SocketRoom.tournament(tournamentId)).emit(SocketEvent.tournamentInvalidated, {
          tournamentId,
        });
        // The home page may be showing this tournament too.
        this.room(SocketRoom.home()).emit(SocketEvent.tournamentInvalidated, { tournamentId });
      }, INVALIDATE_DEBOUNCE_MS),
    );
  }

  private enqueue(key: string, task: () => Promise<void>): void {
    const previous = this.queues.get(key) ?? Promise.resolve();
    const next = previous
      .then(task)
      .catch((error: unknown) => this.logger.error(`Publish ${key} failed: ${String(error)}`))
      .finally(() => {
        if (this.queues.get(key) === next) this.queues.delete(key);
      });
    this.queues.set(key, next);
  }

  private room(name: string) {
    return this.gateway.server.to(name);
  }
}

/** Prisma row → wire format (dates as ISO strings, sets typed). */
export function toLiveMatch(match: MatchView): LiveMatch {
  return {
    ...match,
    sets: parseSets(match.sets),
    scheduledAt: match.scheduledAt?.toISOString() ?? null,
    startedAt: match.startedAt?.toISOString() ?? null,
    finishedAt: match.finishedAt?.toISOString() ?? null,
  };
}
