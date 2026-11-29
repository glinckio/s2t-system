'use client';

import type { Side } from '@s2t/domain';
import type { MatchUpdatedPayload } from '@s2t/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ApiError, api } from '@/lib/api';
import { getLiveSocket } from '@/lib/live/socket';
import {
  conflictDetected,
  enqueuePoint,
  enqueueUndo,
  headConfirmed,
  headRejected,
  initialQueue,
  type QueueState,
  type QueuedAction,
  requestFor,
  type ServerMatch,
  resolveConflict,
  serverUpdated,
} from '@/lib/scoring/queue';
import {
  type MatchMutationResult,
  type ScorekeeperMatch,
  toServerMatch,
} from '@/lib/scoring/types';
import { errorMessage } from '@/messages/errors.pt-BR';

export type SyncStatus = 'synced' | 'sending' | 'offline';

/** Codes meaning "the match changed under us": pause and let the scorekeeper decide. */
const CONFLICT_CODES = new Set([
  'VERSION_CONFLICT',
  'MATCH_ALREADY_FINISHED',
  'MATCH_INVALID_TRANSITION',
]);
const MAX_BACKOFF_MS = 10_000;

const storageKey = (matchId: string) => `s2t:scoring-queue:${matchId}`;

interface PersistedQueue {
  server: ServerMatch;
  pending: QueuedAction[];
}

/**
 * Last confirmed server state + pending actions survive reloads (also offline).
 * The older format (pending array only) is still read, so no point is lost on update.
 */
function loadPersisted(matchId: string): { server: ServerMatch | null; pending: QueuedAction[] } {
  try {
    const raw = localStorage.getItem(storageKey(matchId));
    if (!raw) return { server: null, pending: [] };
    const parsed = JSON.parse(raw) as PersistedQueue | QueuedAction[];
    return Array.isArray(parsed) ? { server: null, pending: parsed } : parsed;
  } catch {
    return { server: null, pending: [] };
  }
}

function savePersisted(matchId: string, state: QueueState): void {
  try {
    const data: PersistedQueue = { server: state.server, pending: state.pending };
    localStorage.setItem(storageKey(matchId), JSON.stringify(data));
  } catch {
    // storage full / private mode: the queue still works in memory
  }
}

/** Starts from whichever is newer: what the server just sent or what this phone confirmed last. */
function initialState(match: ScorekeeperMatch): QueueState {
  const fresh = toServerMatch(match);
  if (typeof window === 'undefined') return initialQueue(fresh);
  const saved = loadPersisted(match.id);
  const server = saved.server && saved.server.version > fresh.version ? saved.server : fresh;
  return initialQueue(server, saved.pending);
}

export function useScoringQueue(
  match: ScorekeeperMatch,
  refetch: () => Promise<ScorekeeperMatch | undefined>,
) {
  const matchId = match.id;
  const [state, setState] = useState<QueueState>(() => initialState(match));
  const [status, setStatus] = useState<SyncStatus>('synced');
  const stateRef = useRef(state);
  const inFlight = useRef(false);
  const attempt = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pumpRef = useRef<() => Promise<void>>(() => Promise.resolve());

  useEffect(() => {
    stateRef.current = state;
    savePersisted(matchId, state);
  }, [state, matchId]);

  const pump = useCallback(async () => {
    if (inFlight.current) return;
    const request = requestFor(stateRef.current);
    if (!request) {
      setStatus('synced');
      return;
    }
    const scheduleRetry = () => {
      attempt.current += 1;
      const delay = Math.min(1000 * 2 ** (attempt.current - 1), MAX_BACKOFF_MS);
      clearTimeout(retryTimer.current);
      retryTimer.current = setTimeout(() => void pumpRef.current(), delay);
    };
    inFlight.current = true;
    setStatus((s) => (s === 'offline' ? 'offline' : 'sending'));
    try {
      const result = await api.post<MatchMutationResult>(
        `/matches/${matchId}/${request.path}`,
        request.body,
      );
      attempt.current = 0;
      setState((s) => headConfirmed(s, toServerMatch(result)));
      setStatus('sending');
    } catch (error) {
      if (error instanceof ApiError && CONFLICT_CODES.has(error.code)) {
        const fresh = await refetch().catch(() => undefined);
        if (fresh) setState((s) => conflictDetected(s, toServerMatch(fresh)));
        else scheduleRetry();
      } else if (
        error instanceof ApiError &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 429 &&
        error.status !== 401
      ) {
        // Rejected for good (e.g. nothing to undo): drop it and tell the scorekeeper.
        toast.error(errorMessage(error.code));
        setState((s) => headRejected(s));
      } else {
        // Network down, timeout, 5xx, 429: keep it and retry later (safe: idempotent).
        setStatus('offline');
        scheduleRetry();
      }
    } finally {
      inFlight.current = false;
    }
  }, [matchId, refetch]);

  useEffect(() => {
    pumpRef.current = pump;
  }, [pump]);

  // Send whenever there is something at the head of the queue.
  useEffect(() => {
    if (!inFlight.current && requestFor(state)) void pump();
    else if (!requestFor(state) && !inFlight.current) setStatus('synced');
  }, [state, pump]);

  // Back online → retry immediately.
  useEffect(() => {
    const retryNow = () => {
      attempt.current = 0;
      clearTimeout(retryTimer.current);
      void pump();
    };
    window.addEventListener('online', retryNow);
    return () => {
      window.removeEventListener('online', retryNow);
      clearTimeout(retryTimer.current);
    };
  }, [pump]);

  // Changes made elsewhere (admin correction, another device): refetch while idle.
  useEffect(() => {
    const socket = getLiveSocket();
    const tournamentId = match.division.tournament.id;
    const sync = async () => {
      if (inFlight.current || stateRef.current.pending.length > 0) return;
      const fresh = await refetch().catch(() => undefined);
      if (fresh) setState((s) => serverUpdated(s, toServerMatch(fresh)));
    };
    const onMatch = (payload: MatchUpdatedPayload) => {
      if (payload.match.id === matchId && payload.match.version > stateRef.current.server.version) {
        void sync();
      }
    };
    const subscribe = () => socket.emit('subscribe', { tournamentId }, () => undefined);
    socket.on('match.updated', onMatch);
    socket.on('connect', subscribe);
    socket.on('connect', sync);
    if (socket.connected) subscribe();
    return () => {
      socket.off('match.updated', onMatch);
      socket.off('connect', subscribe);
      socket.off('connect', sync);
    };
  }, [matchId, match.division.tournament.id, refetch]);

  const point = useCallback((side: Side) => {
    setState((s) => (s.conflict ? s : enqueuePoint(s, side, crypto.randomUUID())));
  }, []);
  const undo = useCallback(() => setState((s) => (s.conflict ? s : enqueueUndo(s))), []);
  const resolve = useCallback((choice: 'resend' | 'discard') => {
    attempt.current = 0;
    setState((s) => resolveConflict(s, choice));
  }, []);
  /** Adopt server state after start/unstart (done directly, needs connection). */
  const replaceServer = useCallback((result: MatchMutationResult) => {
    setState((s) => ({ ...s, server: toServerMatch(result) }));
  }, []);

  return { state, status, point, undo, resolve, replaceServer };
}
