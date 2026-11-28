import { describe, expect, it } from 'vitest';
import { TournamentStatus } from './enums.js';
import { SocketRoom } from './socket-events.js';

describe('shared contracts', () => {
  it('rejects unknown tournament status', () => {
    expect(TournamentStatus.safeParse('REGISTRATION_OPEN').success).toBe(true);
    expect(TournamentStatus.safeParse('OPEN').success).toBe(false);
  });

  it('builds room names', () => {
    expect(SocketRoom.tournament('abc')).toBe('tournament:abc');
  });
});
