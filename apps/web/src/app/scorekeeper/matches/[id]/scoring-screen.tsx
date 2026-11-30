'use client';

import { type Side, isSideSwitchDue, setTarget, setWinner } from '@s2t/domain';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  CloudOffIcon,
  CloudUploadIcon,
  CheckIcon,
  Undo2Icon,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { type SyncStatus, useScoringQueue } from '@/hooks/use-scoring-queue';
import { ApiError, api } from '@/lib/api';
import { divisionLabel } from '@/lib/format';
import { displayState, hasPendingUndo } from '@/lib/scoring/queue';
import {
  type MatchMutationResult,
  type ScorekeeperMatch,
  type ScorekeeperTeam,
  rulesFor,
} from '@/lib/scoring/types';
import { messages } from '@/messages/pt-BR';

const t = messages.scorekeeper;

export function ScoringLoader() {
  const { id } = useParams<{ id: string }>();
  const query = useQuery({
    queryKey: ['scorekeeper', 'match', id],
    queryFn: () => loadMatch(id),
    // The queue owns live state after the first load; refetches are explicit.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const refetch = useCallback(async () => (await query.refetch()).data, [query]);

  if (query.isPending) return <Skeleton className="m-4 h-96" />;
  if (!query.data) return <p className="text-muted-foreground p-4">{t.loadError}</p>;
  return <ScoringScreen match={query.data} refetch={refetch} />;
}

const matchCacheKey = (id: string) => `s2t:scorekeeper-match:${id}`;

/**
 * Network first; when offline, the last copy saved on this phone (teams, rules...) so the
 * screen still opens and pending points keep working. Real errors (403, 404) are not hidden.
 */
async function loadMatch(id: string): Promise<ScorekeeperMatch> {
  try {
    const match = await api.get<ScorekeeperMatch>(`/scorekeeper/matches/${id}`);
    try {
      localStorage.setItem(matchCacheKey(id), JSON.stringify(match));
    } catch {
      // storage unavailable: online-only
    }
    return match;
  } catch (error) {
    const offline = !(error instanceof ApiError) || error.status >= 500;
    const cached = offline ? localStorage.getItem(matchCacheKey(id)) : null;
    if (cached) return JSON.parse(cached) as ScorekeeperMatch;
    throw error;
  }
}

function teamLabel(
  team: ScorekeeperTeam | null,
  isDuo: boolean,
): { title: string; subtitle?: string } {
  if (!team) return { title: messages.home.toBeDefined };
  if (!isDuo) return { title: team.name };
  return {
    title: team.players.map((p) => p.player.name.split(' ')[0]).join(' / '),
    subtitle: team.name,
  };
}

/** Keeps the phone screen on while scoring (released automatically when hidden). */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
      } catch {
        // battery saver / unsupported: not critical
      }
    };
    void acquire();
    const onVisible = () => document.visibilityState === 'visible' && void acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, [active]);
}

function ScoringScreen({
  match,
  refetch,
}: {
  match: ScorekeeperMatch;
  refetch: () => Promise<ScorekeeperMatch | undefined>;
}) {
  const { state, status, point, undo, resolve, replaceServer } = useScoringQueue(match, refetch);
  const [swapped, setSwapped] = useState(false);
  const rules = rulesFor(match);
  const view = displayState(state, rules);
  const serverStatus = state.server.status;
  const isDuo = match.division.modality === 'DUO';
  const running = match.division.tournament.status === 'IN_PROGRESS';

  useWakeLock(serverStatus === 'IN_PROGRESS');

  const current = view.sets[view.currentSetIndex] ?? { a: 0, b: 0 };
  const target = setTarget(rules, view.currentSetIndex);
  const setOver = setWinner(current, target) !== null;
  // The switch warning shows on the point that makes the first team reach the middle of
  // the set and stays until the next point (React's "store info from previous renders").
  const [seen, setSeen] = useState({ index: view.currentSetIndex, score: current, due: false });
  if (
    seen.index !== view.currentSetIndex ||
    seen.score.a !== current.a ||
    seen.score.b !== current.b
  ) {
    setSeen({
      index: view.currentSetIndex,
      score: current,
      due:
        seen.index === view.currentSetIndex &&
        isSideSwitchDue(seen.score, current, target, setOver),
    });
  }
  const switchDue = !view.finished && seen.due;
  const canUndo = state.pending.length > 0 || state.server.rallyCount > 0;
  const blocked = state.conflict || hasPendingUndo(state);

  function score(side: Side) {
    if (view.finished || blocked) return;
    navigator.vibrate?.(30);
    point(side);
  }

  async function start() {
    replaceServer(
      await api.post<MatchMutationResult>(`/matches/${match.id}/start`, {
        version: state.server.version,
      }),
    );
  }
  async function unstart() {
    replaceServer(
      await api.post<MatchMutationResult>(`/matches/${match.id}/unstart`, {
        version: state.server.version,
      }),
    );
  }

  const sides: Side[] = swapped ? ['B', 'A'] : ['A', 'B'];
  const team = (side: Side) => teamLabel(side === 'A' ? match.teamA : match.teamB, isDuo);
  const winnerName = view.winner ? team(view.winner).title : '';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Top bar: back, context, sync state */}
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <Link href="/scorekeeper" className="text-muted-foreground flex items-center gap-1 text-sm">
          <ArrowLeftIcon className="size-4" /> {t.back}
        </Link>
        <span className="font-score text-muted-foreground min-w-0 flex-1 truncate text-center text-sm font-semibold tracking-wider uppercase">
          {match.court?.name ?? t.noCourt} · {divisionLabel(match.division)}
        </span>
        <SyncBadge status={status} pending={state.pending.length} />
      </div>

      {/* Previous sets */}
      {view.sets.length > 1 && (
        <div className="font-score flex justify-center gap-3 py-1.5 text-base font-semibold">
          {view.sets.slice(0, view.currentSetIndex).map((s, i) => (
            <span key={i} className="text-muted-foreground">
              {t.set} {i + 1}: {swapped ? `${s.b}-${s.a}` : `${s.a}-${s.b}`}
            </span>
          ))}
        </div>
      )}

      {state.conflict && (
        <div className="bg-destructive/10 flex flex-col gap-2 p-3" role="alert">
          <p className="font-semibold">{t.conflictTitle}</p>
          <p className="text-sm">{t.conflictHint(state.pending.length)}</p>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => resolve('resend')}>
              {t.resend}
            </Button>
            <Button size="sm" variant="outline" onClick={() => resolve('discard')}>
              {t.discard}
            </Button>
          </div>
        </div>
      )}
      {switchDue && (
        <p
          className="font-score bg-yellow-400 py-2 text-center text-2xl font-bold tracking-wide text-black uppercase"
          role="status"
        >
          {t.switchSides}
        </p>
      )}
      {view.finished && (
        <p
          className="bg-primary text-primary-foreground font-score py-2 text-center text-xl font-bold tracking-wide uppercase"
          role="status"
        >
          {t.finished(winnerName)}
        </p>
      )}
      {hasPendingUndo(state) && (
        <p className="text-muted-foreground py-1 text-center text-sm" role="status">
          {t.undoNeedsServer}
        </p>
      )}

      {/* Score buttons */}
      {serverStatus === 'SCHEDULED' ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <p className="text-lg font-medium">
            {team('A').title} × {team('B').title}
          </p>
          {running ? (
            <ConfirmDialog
              trigger={
                <Button size="lg" className="h-14 px-10 text-lg">
                  {t.start}
                </Button>
              }
              title={t.startConfirm}
              onConfirm={start}
            />
          ) : (
            <p className="text-muted-foreground">{t.notStarted}</p>
          )}
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-2">
          {sides.map((side) => {
            const label = team(side);
            const value = side === 'A' ? current.a : current.b;
            return (
              <button
                key={side}
                type="button"
                onClick={() => score(side)}
                disabled={view.finished || blocked}
                aria-label={t.point(label.title)}
                className={`flex min-h-0 flex-col items-center justify-center gap-2 p-3 text-center transition-colors select-none active:scale-[0.98] disabled:opacity-60 ${
                  side === sides[0]
                    ? 'bg-ocean/12 active:bg-ocean/25 border-r'
                    : 'bg-brand/14 active:bg-brand/28'
                }`}
              >
                <span className="line-clamp-2 text-base leading-tight font-semibold">
                  {label.title}
                </span>
                {label.subtitle && (
                  <span className="text-muted-foreground line-clamp-1 text-xs">
                    {label.subtitle}
                  </span>
                )}
                <span
                  className={`font-score text-[8rem] leading-none font-bold ${
                    side === sides[0] ? 'text-ocean' : 'text-brand-ink'
                  }`}
                >
                  {value}
                </span>
                <span className="font-score text-muted-foreground rounded-full border px-3 py-0.5 text-sm font-semibold tracking-wide uppercase">
                  {t.set} {view.currentSetIndex + 1} · {view.setsWon[side === 'A' ? 'a' : 'b']}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Bottom actions */}
      {serverStatus !== 'SCHEDULED' && (
        <div className="flex items-center justify-between gap-2 border-t p-3">
          <Button
            variant="outline"
            size="lg"
            className="h-12 flex-1"
            onClick={undo}
            disabled={!canUndo || state.conflict}
          >
            <Undo2Icon /> {t.undo}
          </Button>
          <Button
            variant="ghost"
            size="lg"
            className="h-12"
            aria-label={t.swapSides}
            onClick={() => setSwapped((s) => !s)}
          >
            <ArrowLeftRightIcon />
          </Button>
          {serverStatus === 'IN_PROGRESS' &&
            state.server.rallyCount === 0 &&
            state.pending.length === 0 && (
              <Button variant="ghost" size="sm" onClick={() => void unstart()}>
                {t.unstart}
              </Button>
            )}
        </div>
      )}
    </div>
  );
}

function SyncBadge({ status, pending }: { status: SyncStatus; pending: number }) {
  const content =
    status === 'offline'
      ? {
          icon: <CloudOffIcon className="size-4" />,
          text: t.offline(pending),
          cls: 'text-destructive',
        }
      : pending > 0
        ? {
            icon: <CloudUploadIcon className="size-4" />,
            text: t.sending(pending),
            cls: 'text-muted-foreground',
          }
        : {
            icon: <CheckIcon className="size-4" />,
            text: t.synced,
            cls: 'text-green-600 dark:text-green-400',
          };
  return (
    <span
      className={`flex items-center gap-1 text-xs ${content.cls}`}
      role="status"
      aria-live="polite"
    >
      {content.icon}
      <span className="max-w-32 truncate">{content.text}</span>
    </span>
  );
}
