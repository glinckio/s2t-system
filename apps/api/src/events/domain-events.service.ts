import { Injectable } from '@nestjs/common';
import type { ChargeUpdatedPayload, PrizeDrawnPayload } from '@s2t/shared';
import { Subject, type Observable } from 'rxjs';

/** State changes broadcast to realtime clients (wired to Socket.IO in stage 4). */
export type DomainEvent =
  | { type: 'tournament.updated'; tournamentId: string }
  | { type: 'featured.changed'; tournamentId: string | null }
  | { type: 'match.updated'; tournamentId: string; divisionId: string; matchId: string }
  | { type: 'standings.updated'; tournamentId: string; divisionId: string }
  | { type: 'schedule.updated'; tournamentId: string }
  | { type: 'draw.updated'; tournamentId: string; divisionId: string }
  | { type: 'prize.drawn'; payload: PrizeDrawnPayload }
  | { type: 'prizes.changed'; tournamentId: string }
  | { type: 'charge.updated'; payload: ChargeUpdatedPayload };

/**
 * In-process event bus. Services publish only AFTER their transaction commits,
 * so listeners never announce data that was rolled back.
 */
@Injectable()
export class DomainEventsService {
  private readonly subject = new Subject<DomainEvent>();

  get events$(): Observable<DomainEvent> {
    return this.subject.asObservable();
  }

  publish(...events: DomainEvent[]): void {
    for (const event of events) this.subject.next(event);
  }
}
