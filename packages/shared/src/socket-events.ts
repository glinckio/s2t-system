import { z } from 'zod';
import type { MatchStage, MatchStatus } from './enums.js';

/**
 * Socket.IO contract shared by API (emitter) and web (listener).
 * Writes always go through REST; sockets only broadcast state changes.
 *
 * Consistency model: clients load a REST snapshot, then apply events.
 * Match and standings events carry the FULL current state (not deltas), so a missed
 * event is healed by the next one; matches carry `version` so stale events are ignored.
 * After a reconnect the client refetches the snapshot.
 */
export const SOCKET_NAMESPACE = '/live';

export const SocketRoom = {
  home: () => 'home',
  tournament: (tournamentId: string) => `tournament:${tournamentId}`,
  /** One Pix charge: the payer's screen learns it was paid (Mercado Pago webhook). */
  charge: (chargeId: string) => `charge:${chargeId}`,
} as const;

/** Client → server. */
export const ClientEvent = {
  subscribe: 'subscribe',
  unsubscribe: 'unsubscribe',
} as const;

export const SubscribeRequest = z.union([
  z.object({ home: z.literal(true) }),
  z.object({ tournamentId: z.uuid() }),
  z.object({ chargeId: z.uuid() }),
]);
export type SubscribeRequest = z.infer<typeof SubscribeRequest>;

export type SubscribeAck = { ok: true } | { ok: false; error: string };

/** Server → client. */
export const SocketEvent = {
  featuredChanged: 'featured.changed',
  tournamentInvalidated: 'tournament.invalidated',
  matchUpdated: 'match.updated',
  standingsUpdated: 'standings.updated',
  prizeDrawn: 'prize.drawn',
  prizesChanged: 'prizes.changed',
  chargeUpdated: 'charge.updated',
} as const;
export type SocketEvent = (typeof SocketEvent)[keyof typeof SocketEvent];

export interface LiveSetScore {
  a: number;
  b: number;
}

/** Match as shown to every client (no private data). */
export interface LiveMatch {
  id: string;
  divisionId: string;
  stage: MatchStage;
  groupId: string | null;
  round: number;
  position: number;
  teamAId: string | null;
  teamBId: string | null;
  teamASourceLabel: string | null;
  teamBSourceLabel: string | null;
  courtId: string | null;
  scheduledAt: string | null;
  status: MatchStatus;
  sets: LiveSetScore[];
  winnerId: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  version: number;
}

export interface LiveStandingRow {
  teamId: string;
  rank: number;
  played: number;
  wins: number;
  losses: number;
  setsWon: number;
  setsLost: number;
  pointsFor: number;
  pointsAgainst: number;
  tiedByDraw: boolean;
}

export interface LiveGroup {
  groupId: string;
  name: string;
  sortOrder: number;
  teamIds: string[];
  rows: LiveStandingRow[];
}

export interface FeaturedChangedPayload {
  tournamentId: string | null;
}

export interface TournamentInvalidatedPayload {
  tournamentId: string;
}

export interface MatchUpdatedPayload {
  tournamentId: string;
  divisionId: string;
  match: LiveMatch;
}

export interface StandingsUpdatedPayload {
  tournamentId: string;
  divisionId: string;
  groups: LiveGroup[];
}

/** A prize was just drawn in the admin: public screens play the draw show. */
export interface PrizeDrawnPayload {
  tournamentId: string;
  prize: { id: string; description: string; imageUrl: string | null };
  /** 1-based position of the prize in the tournament list, and how many prizes there are. */
  prizeNumber: number;
  prizeCount: number;
  winnerName: string;
  /** Every distinct athlete of the tournament (the balls in the jar). */
  athleteNames: string[];
}

/** Prizes of a tournament changed (created, edited, deleted, draw undone): admin lists refetch. */
export interface PrizesChangedPayload {
  tournamentId: string;
}

export interface ServerToClientEvents {
  'featured.changed': (payload: FeaturedChangedPayload) => void;
  'tournament.invalidated': (payload: TournamentInvalidatedPayload) => void;
  'match.updated': (payload: MatchUpdatedPayload) => void;
  'standings.updated': (payload: StandingsUpdatedPayload) => void;
  'prize.drawn': (payload: PrizeDrawnPayload) => void;
  'prizes.changed': (payload: PrizesChangedPayload) => void;
  'charge.updated': (payload: ChargeUpdatedPayload) => void;
}

/** A Pix charge changed status (sent to its own room only). */
export interface ChargeUpdatedPayload {
  chargeId: string;
  status: 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'REFUNDED';
  paidAt: string | null;
}

export interface ClientToServerEvents {
  subscribe: (request: SubscribeRequest, ack: (result: SubscribeAck) => void) => void;
  unsubscribe: (request: SubscribeRequest, ack: (result: SubscribeAck) => void) => void;
}
