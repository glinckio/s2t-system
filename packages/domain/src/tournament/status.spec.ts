import { describe, expect, it } from 'vitest';
import { expectDomainError } from '../test-utils.js';
import {
  acceptsRegistrations,
  assertTournamentTransition,
  canGenerateMatches,
  canTransitionTournamentStatus,
  nextTournamentStatuses,
} from './status.js';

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

describe('assertTournamentTransition', () => {
  const ready = { divisionCount: 2, divisionsWithMatches: 2, openMatchCount: 0 };

  it('rejects structurally invalid transitions', () => {
    expectDomainError(
      () => assertTournamentTransition('DRAFT', 'FINISHED', ready),
      'TOURNAMENT_INVALID_TRANSITION',
    );
  });

  it('requires divisions to open registration', () => {
    expectDomainError(
      () =>
        assertTournamentTransition('DRAFT', 'REGISTRATION_OPEN', { ...ready, divisionCount: 0 }),
      'TOURNAMENT_NO_DIVISIONS',
    );
    expect(() => assertTournamentTransition('DRAFT', 'REGISTRATION_OPEN', ready)).not.toThrow();
  });

  it('blocks going back once matches exist', () => {
    expectDomainError(
      () => assertTournamentTransition('REGISTRATION_CLOSED', 'REGISTRATION_OPEN', ready),
      'TOURNAMENT_MATCHES_ALREADY_GENERATED',
    );
    expectDomainError(
      () => assertTournamentTransition('REGISTRATION_OPEN', 'DRAFT', ready),
      'TOURNAMENT_MATCHES_ALREADY_GENERATED',
    );
    expect(() =>
      assertTournamentTransition('REGISTRATION_CLOSED', 'REGISTRATION_OPEN', {
        ...ready,
        divisionsWithMatches: 0,
      }),
    ).not.toThrow();
  });

  it('requires matches in every division to start', () => {
    const err = expectDomainError(
      () =>
        assertTournamentTransition('REGISTRATION_CLOSED', 'IN_PROGRESS', {
          ...ready,
          divisionsWithMatches: 1,
        }),
      'TOURNAMENT_MATCHES_NOT_GENERATED',
    );
    expect(err.details).toEqual({ missing: 1 });
    expect(() =>
      assertTournamentTransition('REGISTRATION_CLOSED', 'IN_PROGRESS', ready),
    ).not.toThrow();
  });

  it('requires all matches closed to finish', () => {
    expectDomainError(
      () => assertTournamentTransition('IN_PROGRESS', 'FINISHED', { ...ready, openMatchCount: 3 }),
      'TOURNAMENT_MATCHES_PENDING',
    );
    expect(() => assertTournamentTransition('IN_PROGRESS', 'FINISHED', ready)).not.toThrow();
  });
});

describe('status helpers', () => {
  it('only accepts registrations while open', () => {
    expect(acceptsRegistrations('REGISTRATION_OPEN')).toBe(true);
    expect(acceptsRegistrations('REGISTRATION_CLOSED')).toBe(false);
  });

  it('only generates matches after registration closes', () => {
    expect(canGenerateMatches('REGISTRATION_CLOSED')).toBe(true);
    expect(canGenerateMatches('IN_PROGRESS')).toBe(false);
    expect(nextTournamentStatuses('FINISHED')).toEqual([]);
  });
});
