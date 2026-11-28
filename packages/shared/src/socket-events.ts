/**
 * Socket.IO contract shared by API (emitter) and web (listener).
 * Writes always go through REST; sockets only broadcast state changes.
 * Payloads are typed in Stage 4 (realtime).
 */
export const SocketRoom = {
  home: () => 'home',
  tournament: (tournamentId: string) => `tournament:${tournamentId}`,
  match: (matchId: string) => `match:${matchId}`,
} as const;

export const SocketEvent = {
  featuredChanged: 'featured.changed',
  tournamentUpdated: 'tournament.updated',
  teamRegistered: 'team.registered',
  teamRemoved: 'team.removed',
  matchUpdated: 'match.updated',
  standingsUpdated: 'standings.updated',
  scheduleUpdated: 'schedule.updated',
} as const;
export type SocketEvent = (typeof SocketEvent)[keyof typeof SocketEvent];
