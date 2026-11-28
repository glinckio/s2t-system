import { describe, expect, it } from 'vitest';
import { expectDomainError } from '../test-utils.js';
import { assertMatchTransition, canTransitionMatchStatus, isMatchClosed } from './status.js';

describe('match status', () => {
  it('allows normal flow and corrections', () => {
    expect(canTransitionMatchStatus('SCHEDULED', 'IN_PROGRESS')).toBe(true);
    expect(canTransitionMatchStatus('IN_PROGRESS', 'FINISHED')).toBe(true);
    expect(canTransitionMatchStatus('FINISHED', 'IN_PROGRESS')).toBe(true);
    expect(canTransitionMatchStatus('SCHEDULED', 'WALKOVER')).toBe(true);
    expect(canTransitionMatchStatus('WALKOVER', 'SCHEDULED')).toBe(true);
  });

  it('blocks invalid jumps', () => {
    expect(canTransitionMatchStatus('SCHEDULED', 'FINISHED')).toBe(false);
    expect(canTransitionMatchStatus('IN_PROGRESS', 'WALKOVER')).toBe(false);
    const err = expectDomainError(
      () => assertMatchTransition('WALKOVER', 'FINISHED'),
      'MATCH_INVALID_TRANSITION',
    );
    expect(err.details).toEqual({ from: 'WALKOVER', to: 'FINISHED' });
    expect(() => assertMatchTransition('SCHEDULED', 'IN_PROGRESS')).not.toThrow();
  });

  it('knows closed statuses', () => {
    expect(isMatchClosed('FINISHED')).toBe(true);
    expect(isMatchClosed('WALKOVER')).toBe(true);
    expect(isMatchClosed('IN_PROGRESS')).toBe(false);
  });
});
