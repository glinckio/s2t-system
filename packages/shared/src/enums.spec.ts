import { describe, expect, it } from 'vitest';
import { TournamentStatus } from './enums.js';
import { SocketRoom, SubscribeRequest } from './socket-events.js';

describe('shared contracts', () => {
  it('rejects unknown tournament status', () => {
    expect(TournamentStatus.safeParse('REGISTRATION_OPEN').success).toBe(true);
    expect(TournamentStatus.safeParse('OPEN').success).toBe(false);
  });

  it('builds room names', () => {
    expect(SocketRoom.tournament('abc')).toBe('tournament:abc');
    expect(SocketRoom.home()).toBe('home');
  });

  it('validates subscribe requests', () => {
    expect(SubscribeRequest.safeParse({ home: true }).success).toBe(true);
    expect(
      SubscribeRequest.safeParse({ tournamentId: '0190f5c3-1234-7abc-8def-0123456789ab' }).success,
    ).toBe(true);
    expect(SubscribeRequest.safeParse({ tournamentId: 'x' }).success).toBe(false);
    expect(SubscribeRequest.safeParse({}).success).toBe(false);
  });
});
