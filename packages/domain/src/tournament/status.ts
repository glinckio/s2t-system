import type { TournamentStatus } from '@s2t/shared';

const transitions: Record<TournamentStatus, readonly TournamentStatus[]> = {
  DRAFT: ['REGISTRATION_OPEN'],
  REGISTRATION_OPEN: ['REGISTRATION_CLOSED', 'DRAFT'],
  REGISTRATION_CLOSED: ['IN_PROGRESS', 'REGISTRATION_OPEN'],
  IN_PROGRESS: ['FINISHED'],
  FINISHED: [],
};

/**
 * Structural transition check only. Business preconditions
 * (e.g. matches generated before IN_PROGRESS) are added in Stage 1.
 */
export function canTransitionTournamentStatus(
  from: TournamentStatus,
  to: TournamentStatus,
): boolean {
  return transitions[from].includes(to);
}

export function nextTournamentStatuses(from: TournamentStatus): readonly TournamentStatus[] {
  return transitions[from];
}
