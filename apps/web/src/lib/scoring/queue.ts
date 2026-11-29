import {
  applyPoint,
  computeMatchState,
  type MatchState,
  type SetScore,
  type Side,
} from '@s2t/domain';
import type { MatchRules, MatchStatus } from '@s2t/shared';

/** What the server last confirmed. */
export interface ServerMatch {
  version: number;
  status: MatchStatus;
  sets: SetScore[];
  rallyCount: number;
}

export type QueuedAction = { kind: 'point'; side: Side; clientActionId: string } | { kind: 'undo' };

/**
 * Offline-first scoring queue. Pure: the hook persists it and performs the requests.
 *
 * Invariants:
 * - actions are sent one at a time, in order, with the version of the last confirmed state;
 * - a point carries a clientActionId and an undo carries the rally sequence, so a resend
 *   after a lost response is a no-op on the server (never counted twice);
 * - on a version conflict (someone else changed the match) the queue pauses and the
 *   scorekeeper decides: resend pending points on top of the new state, or discard them.
 */
export interface QueueState {
  server: ServerMatch;
  pending: QueuedAction[];
  /** Another device changed the match while we had pending actions. */
  conflict: boolean;
}

export const initialQueue = (server: ServerMatch, pending: QueuedAction[] = []): QueueState => ({
  server,
  pending,
  conflict: false,
});

export function enqueuePoint(state: QueueState, side: Side, clientActionId: string): QueueState {
  return { ...state, pending: [...state.pending, { kind: 'point', side, clientActionId }] };
}

/**
 * Undo: a point not sent yet is simply dropped (works offline); otherwise an undo request
 * is queued (needs the server, which owns the rally log).
 */
export function enqueueUndo(state: QueueState): QueueState {
  const last = state.pending.at(-1);
  if (last?.kind === 'point') return { ...state, pending: state.pending.slice(0, -1) };
  return { ...state, pending: [...state.pending, { kind: 'undo' }] };
}

/** True when the screen cannot predict the score (an undo is waiting for the server). */
export function hasPendingUndo(state: QueueState): boolean {
  return state.pending.some((a) => a.kind === 'undo');
}

/**
 * Score to show: confirmed state + pending points applied with the same domain rules the
 * server uses. Points queued after a pending undo cannot be predicted and are not shown.
 */
export function displayState(state: QueueState, rules: MatchRules): MatchState {
  let sets = state.server.sets;
  for (const action of state.pending) {
    if (action.kind === 'undo') break;
    try {
      sets = applyPoint(sets, action.side, rules);
    } catch {
      break; // match already over: extra points will be rejected by the server too
    }
  }
  return computeMatchState(sets, rules);
}

/** Request body for the head of the queue (undo targets the current last rally). */
export function requestFor(state: QueueState): {
  path: 'points' | 'undo';
  body: Record<string, unknown>;
} | null {
  const head = state.pending[0];
  if (!head || state.conflict) return null;
  if (head.kind === 'point') {
    return {
      path: 'points',
      body: { version: state.server.version, side: head.side, clientActionId: head.clientActionId },
    };
  }
  return {
    path: 'undo',
    body: { version: state.server.version, sequence: state.server.rallyCount || undefined },
  };
}

/** The server confirmed the head action. */
export function headConfirmed(state: QueueState, server: ServerMatch): QueueState {
  return { ...state, server, pending: state.pending.slice(1) };
}

/** The server rejected the head action for good (not a conflict): drop it. */
export function headRejected(state: QueueState): QueueState {
  return { ...state, pending: state.pending.slice(1) };
}

/** Another device changed the match: adopt its state, keep pending actions, pause. */
export function conflictDetected(state: QueueState, server: ServerMatch): QueueState {
  return { ...state, server, conflict: true };
}

export function resolveConflict(state: QueueState, choice: 'resend' | 'discard'): QueueState {
  return { ...state, conflict: false, pending: choice === 'discard' ? [] : state.pending };
}

/**
 * Fresh state from the server while idle (socket update / refetch). Ignored while actions
 * are pending: they will reconcile when sent.
 */
export function serverUpdated(state: QueueState, server: ServerMatch): QueueState {
  if (state.pending.length > 0 || server.version <= state.server.version) return state;
  return { ...state, server };
}
