import { ErrorCode, type MatchStatus } from '@s2t/shared';
import { DomainError } from '../errors/domain-error.js';

/**
 * IN_PROGRESS → SCHEDULED: match started by mistake (caller checks there are no points).
 * FINISHED → IN_PROGRESS: last point undone or admin reopens to correct.
 * WALKOVER → SCHEDULED: walkover registered by mistake.
 */
const transitions: Record<MatchStatus, readonly MatchStatus[]> = {
  SCHEDULED: ['IN_PROGRESS', 'WALKOVER'],
  IN_PROGRESS: ['FINISHED', 'SCHEDULED'],
  FINISHED: ['IN_PROGRESS'],
  WALKOVER: ['SCHEDULED'],
};

export function canTransitionMatchStatus(from: MatchStatus, to: MatchStatus): boolean {
  return transitions[from].includes(to);
}

export function assertMatchTransition(from: MatchStatus, to: MatchStatus): void {
  if (!canTransitionMatchStatus(from, to)) {
    throw new DomainError(ErrorCode.MATCH_INVALID_TRANSITION, { from, to });
  }
}

export function isMatchClosed(status: MatchStatus): boolean {
  return status === 'FINISHED' || status === 'WALKOVER';
}
