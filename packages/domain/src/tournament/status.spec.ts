import { describe, expect, it } from 'vitest';
import { canTransitionTournamentStatus } from './status.js';

describe('canTransitionTournamentStatus', () => {
  it('allows forward flow', () => {
    expect(canTransitionTournamentStatus('DRAFT', 'REGISTRATION_OPEN')).toBe(true);
    expect(canTransitionTournamentStatus('REGISTRATION_OPEN', 'REGISTRATION_CLOSED')).toBe(true);
    expect(canTransitionTournamentStatus('REGISTRATION_CLOSED', 'IN_PROGRESS')).toBe(true);
    expect(canTransitionTournamentStatus('IN_PROGRESS', 'FINISHED')).toBe(true);
  });

  it('allows reopening registration before start', () => {
    expect(canTransitionTournamentStatus('REGISTRATION_CLOSED', 'REGISTRATION_OPEN')).toBe(true);
  });

  it('blocks skipping and going back after start', () => {
    expect(canTransitionTournamentStatus('DRAFT', 'IN_PROGRESS')).toBe(false);
    expect(canTransitionTournamentStatus('IN_PROGRESS', 'REGISTRATION_OPEN')).toBe(false);
    expect(canTransitionTournamentStatus('FINISHED', 'IN_PROGRESS')).toBe(false);
  });
});
