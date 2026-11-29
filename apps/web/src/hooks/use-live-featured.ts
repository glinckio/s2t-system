'use client';

import type {
  DisplaySettings,
  FeaturedResponse,
  MatchUpdatedPayload,
  PublicTournament,
  StandingsUpdatedPayload,
} from '@s2t/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { apiFetch } from '@/lib/api';
import { applyMatchUpdated, applyStandingsUpdated } from '@/lib/live/apply-event';
import {
  type ConnectionState,
  getConnectionState,
  getLiveSocket,
  getServerConnectionState,
  subscribeConnection,
} from '@/lib/live/socket';

export const featuredQueryKey = ['public', 'featured'] as const;

const DEFAULT_DISPLAY: DisplaySettings = { carouselSeconds: 15 };

export type { ConnectionState };

/**
 * Featured tournament kept live:
 * 1. REST snapshot (TanStack Query);
 * 2. socket events merged into the cached snapshot (full state + version guard);
 * 3. on (re)connect or invalidation → refetch the snapshot to heal any missed event.
 */
export function useLiveFeatured() {
  const queryClient = useQueryClient();
  const connection = useSyncExternalStore(
    subscribeConnection,
    getConnectionState,
    getServerConnectionState,
  );

  const query = useQuery({
    queryKey: featuredQueryKey,
    queryFn: () => apiFetch<FeaturedResponse>('/public/featured'),
    // Safety net if the socket is silently broken: refresh every 60 s.
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });

  const tournamentId = query.data?.tournament?.id;

  useEffect(() => {
    const socket = getLiveSocket();
    const refetch = () => void queryClient.invalidateQueries({ queryKey: featuredQueryKey });

    /** Applies a reducer to the cached tournament; keeps the same object when nothing changed. */
    const update = (fn: (t: PublicTournament) => PublicTournament) =>
      queryClient.setQueryData<FeaturedResponse>(featuredQueryKey, (data) => {
        if (!data?.tournament) return data;
        const next = fn(data.tournament);
        return next === data.tournament ? data : { ...data, tournament: next };
      });

    const onConnect = () => {
      socket.emit('subscribe', { home: true }, () => undefined);
      if (tournamentId) socket.emit('subscribe', { tournamentId }, () => undefined);
      refetch(); // events may have been missed while disconnected
    };
    const onMatch = (payload: MatchUpdatedPayload) => update((t) => applyMatchUpdated(t, payload));
    const onStandings = (payload: StandingsUpdatedPayload) =>
      update((t) => applyStandingsUpdated(t, payload));

    socket.on('connect', onConnect);
    socket.on('match.updated', onMatch);
    socket.on('standings.updated', onStandings);
    socket.on('tournament.invalidated', refetch);
    socket.on('featured.changed', refetch);

    if (socket.connected) {
      socket.emit('subscribe', { home: true }, () => undefined);
      if (tournamentId) socket.emit('subscribe', { tournamentId }, () => undefined);
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('match.updated', onMatch);
      socket.off('standings.updated', onStandings);
      socket.off('tournament.invalidated', refetch);
      socket.off('featured.changed', refetch);
      if (tournamentId) socket.emit('unsubscribe', { tournamentId }, () => undefined);
    };
  }, [queryClient, tournamentId]);

  return {
    ...query,
    tournament: query.data?.tournament ?? null,
    display: query.data?.display ?? DEFAULT_DISPLAY,
    connection,
  };
}
