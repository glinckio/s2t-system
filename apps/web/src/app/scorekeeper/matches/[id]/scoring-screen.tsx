'use client';

import { type Side, isSideSwitchDue, setTarget, setWinner, sideSwitchPoint } from '@s2t/domain';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  CheckIcon,
  CloudOffIcon,
  CloudUploadIcon,
  MoreHorizontalIcon,
  PlusIcon,
  Undo2Icon,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { type SyncStatus, useScoringQueue } from '@/hooks/use-scoring-queue';
import { ApiError, api } from '@/lib/api';
import { divisionLabel, matchPhaseLabel } from '@/lib/format';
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
): { title: string; lines: string[] } {
  if (!team) return { title: messages.home.toBeDefined, lines: [messages.home.toBeDefined] };
  if (!isDuo) return { title: team.name, lines: [team.name] };
  return {
    title: team.players.map((p) => p.player.name.trim().split(/\s+/).at(-1)).join(' / '),
    lines: team.players.map((p) => p.player.name),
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
  const setsToWin = Math.ceil(rules.bestOf / 2);
  const toSwitch = sideSwitchPoint(target) - Math.max(current.a, current.b);
  const phase = match.groupId ? null : matchPhaseLabel(match);

  return (
    <div className="bg-card flex h-svh min-h-0 flex-col overflow-hidden">
      {/* Top bar: back, context, sync state, options */}
      <header className="flex h-16 shrink-0 items-center gap-2 px-2">
        <Link
          href="/scorekeeper"
          aria-label={t.back}
          className="bg-muted inline-flex size-12 shrink-0 items-center justify-center rounded-full"
        >
          <ArrowLeftIcon className="size-5" />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col px-1">
          <strong className="truncate text-[17px] font-bold">
            {match.court?.name ?? t.noCourt}
            {phase && ` · ${phase}`}
          </strong>
          <span className="text-foreground/80 truncate text-[13px]">
            {divisionLabel(match.division)}
          </span>
        </div>
        <SyncBadge status={status} pending={state.pending.length} />
        {serverStatus !== 'SCHEDULED' && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  aria-label={t.options}
                  className="bg-muted inline-flex size-12 shrink-0 items-center justify-center rounded-full"
                >
                  <MoreHorizontalIcon className="size-5" />
                </button>
              }
            />
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setSwapped((s) => !s)}>
                <ArrowLeftRightIcon /> {t.swapSides}
              </DropdownMenuItem>
              {serverStatus === 'IN_PROGRESS' &&
                state.server.rallyCount === 0 &&
                state.pending.length === 0 && (
                  <DropdownMenuItem onClick={() => void unstart()}>{t.unstart}</DropdownMenuItem>
                )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>

      {state.conflict && (
        <div
          className="bg-live-subtle mx-2.5 mb-2 flex flex-col gap-2 rounded-2xl p-3"
          role="alert"
        >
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
      {view.finished && (
        <p
          className="bg-foreground text-background mx-2.5 mb-2 rounded-2xl py-3 text-center text-lg font-bold"
          role="status"
        >
          {t.finished(winnerName)}
        </p>
      )}
      {hasPendingUndo(state) && (
        <p className="text-muted-foreground pb-1 text-center text-sm" role="status">
          {t.undoNeedsServer}
        </p>
      )}

      {serverStatus === 'SCHEDULED' ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
          <p className="font-display text-3xl">
            {team('A').title} <span className="text-brand-ink italic">×</span> {team('B').title}
          </p>
          {running ? (
            <ConfirmDialog
              trigger={
                <Button size="lg" className="h-14 px-10 text-base">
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
        <div className="flex min-h-0 flex-1 flex-col px-2.5 pb-2.5">
          {sides.map((side, i) => {
            const label = team(side);
            const value = side === 'A' ? current.a : current.b;
            const won = view.setsWon[side === 'A' ? 'a' : 'b'];
            // Colour follows the team (not the position), so a swap is easy to see.
            const color = side === 'A' ? 'bg-[#6d2ec0]' : 'bg-[#111827] dark:bg-[#1f2937]';
            const ink = side === 'A' ? 'text-[#6d2ec0]' : 'text-[#111827]';
            return (
              <Fragment key={side}>
                {i === 1 &&
                  (switchDue ? (
                    <div
                      role="alert"
                      className="bg-warning my-2 flex h-[60px] shrink-0 items-center justify-center gap-3 rounded-[18px] text-[#111827]"
                    >
                      <ArrowLeftRightIcon className="size-6" strokeWidth={2.5} aria-hidden />
                      <span className="flex flex-col leading-[1.15]">
                        <strong className="text-xl font-extrabold">{t.switchSides}</strong>
                        <span className="text-[13px] font-semibold">{t.switchHint}</span>
                      </span>
                    </div>
                  ) : (
                    <div className="font-score text-foreground/80 my-2 flex h-[60px] shrink-0 items-center justify-between gap-2 px-2 text-sm">
                      <span className="bg-foreground text-background inline-flex h-9 items-center rounded-full px-3.5 font-bold">
                        {messages.public.setOrdinal(view.currentSetIndex + 1)}
                      </span>
                      <span>
                        {t.upTo} <strong className="text-foreground">{target}</strong>
                        {toSwitch > 0 && (
                          <>
                            {' '}
                            · {t.switchIn}{' '}
                            <strong className="text-foreground">{t.points(toSwitch)}</strong>
                          </>
                        )}
                      </span>
                    </div>
                  ))}
                <section
                  aria-label={label.title}
                  className={`${color} flex min-h-0 flex-1 flex-col gap-2.5 rounded-[28px] py-4 pr-4 pl-5 text-white`}
                >
                  <div className="flex shrink-0 items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col">
                      {label.lines.map((line, k) => (
                        <span key={k} className="truncate text-[19px] leading-tight font-bold">
                          {line}
                        </span>
                      ))}
                    </div>
                    <span
                      role="img"
                      aria-label={messages.public.setsWon(won)}
                      className="flex shrink-0 gap-1.5 pt-1.5"
                    >
                      {Array.from({ length: setsToWin }, (_, k) => (
                        <span
                          key={k}
                          className={`size-3.5 rounded-full border-[2.5px] border-white ${k < won ? 'bg-white' : ''}`}
                        />
                      ))}
                    </span>
                  </div>
                  <div className="flex min-h-0 flex-1 items-center justify-between gap-3">
                    <span
                      className="font-score -ml-1.5 text-[clamp(5rem,19vh,10.5rem)] leading-[0.8] font-extrabold tracking-[-0.07em]"
                      aria-live="polite"
                    >
                      {value}
                    </span>
                    <button
                      type="button"
                      onClick={() => score(side)}
                      disabled={view.finished || blocked}
                      aria-label={t.point(label.title)}
                      className={`${ink} inline-flex size-[clamp(88px,15vh,128px)] shrink-0 touch-manipulation items-center justify-center rounded-[28px] bg-white transition-transform select-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#f59e0b] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40`}
                    >
                      <PlusIcon className="size-14" strokeWidth={3} aria-hidden />
                    </button>
                  </div>
                </section>
              </Fragment>
            );
          })}
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo || state.conflict}
            className="mt-2.5 inline-flex h-14 shrink-0 items-center justify-center gap-2 rounded-[18px] border-2 text-base font-semibold transition-transform active:scale-[0.98] disabled:opacity-40"
          >
            <Undo2Icon className="size-5" /> {t.undo}
          </button>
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
