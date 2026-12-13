import { ErrorCode, type TournamentStatus } from '@s2t/shared';
import { DomainError } from '../errors/domain-error.js';

const transitions: Record<TournamentStatus, readonly TournamentStatus[]> = {
  DRAFT: ['REGISTRATION_OPEN'],
  REGISTRATION_OPEN: ['REGISTRATION_CLOSED', 'DRAFT'],
  REGISTRATION_CLOSED: ['IN_PROGRESS', 'REGISTRATION_OPEN'],
  IN_PROGRESS: ['FINISHED'],
  FINISHED: [],
};

/** Facts the API loads before changing a tournament status. */
export interface TournamentTransitionContext {
  divisionCount: number;
  /** Divisions that already have matches generated. */
  divisionsWithMatches: number;
  /** Matches not FINISHED/WALKOVER across the tournament. */
  openMatchCount: number;
}

export function canTransitionTournamentStatus(
  from: TournamentStatus,
  to: TournamentStatus,
): boolean {
  return transitions[from].includes(to);
}

export function nextTournamentStatuses(from: TournamentStatus): readonly TournamentStatus[] {
  return transitions[from];
}

/** Throws a DomainError when the status change is not allowed right now. */
export function assertTournamentTransition(
  from: TournamentStatus,
  to: TournamentStatus,
  ctx: TournamentTransitionContext,
): void {
  if (!canTransitionTournamentStatus(from, to)) {
    throw new DomainError(ErrorCode.TOURNAMENT_INVALID_TRANSITION, { from, to });
  }

  if (to === 'REGISTRATION_OPEN' && ctx.divisionCount === 0) {
    throw new DomainError(ErrorCode.TOURNAMENT_NO_DIVISIONS);
  }

  // Going back would invalidate generated groups and matches.
  const goingBack =
    (from === 'REGISTRATION_CLOSED' && to === 'REGISTRATION_OPEN') ||
    (from === 'REGISTRATION_OPEN' && to === 'DRAFT');
  if (goingBack && ctx.divisionsWithMatches > 0) {
    throw new DomainError(ErrorCode.TOURNAMENT_MATCHES_ALREADY_GENERATED);
  }

  if (to === 'IN_PROGRESS' && ctx.divisionsWithMatches < ctx.divisionCount) {
    throw new DomainError(ErrorCode.TOURNAMENT_MATCHES_NOT_GENERATED, {
      missing: ctx.divisionCount - ctx.divisionsWithMatches,
    });
  }

  if (to === 'FINISHED' && ctx.openMatchCount > 0) {
    throw new DomainError(ErrorCode.TOURNAMENT_MATCHES_PENDING, { open: ctx.openMatchCount });
  }
}

/**
 * Public registration form accepts entries only while registration is open and, when the
 * admin set a deadline, until that moment (inclusive) — even if nobody closed it by hand.
 */
export function acceptsRegistrations(
  status: TournamentStatus,
  deadline: Date | null = null,
  now: Date = new Date(),
): boolean {
  if (status !== 'REGISTRATION_OPEN') return false;
  return deadline === null || now.getTime() <= deadline.getTime();
}

/** Groups and matches can be (re)generated only after registration closes and before start. */
export function canGenerateMatches(status: TournamentStatus): boolean {
  return status === 'REGISTRATION_CLOSED';
}
