'use client';

import type { PublicTournament } from '@s2t/shared';
import { cn } from 'cn';
import { Crown, Trophy } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { matchPhaseLabel } from '@/lib/format';
import {
  type Announcement,
  announcementsFor,
  type FinishedAnnouncement,
  type PodiumAnnouncement as PodiumItem,
} from '@/lib/public/finished-matches';
import { messages } from '@/messages/pt-BR';
import { Confetti, QueueBadge, TeamPhotos, TimerBar, teamTitle } from './announcement-parts';
import { PODIUM_SHOW_MS, PodiumAnnouncement } from './podium-announcement';

const t = messages.public;

/** How long a match result stays on screen, then how long any announcement takes to leave. */
const MATCH_SHOW_MS = 8_000;
const EXIT_MS = 700;

const showMs = (item: Announcement) => (item.kind === 'podium' ? PODIUM_SHOW_MS : MATCH_SHOW_MS);

/**
 * Full-screen announcements on the public screens. Watches the live snapshot for matches
 * that just finished (and divisions whose podium was just decided) and queues them:
 * one at a time, each one animates in, stays, leaves, then the next one comes.
 * `interactive` (home page): click or Esc skips the current one.
 */
export function WinnerOverlay({
  tournament,
  interactive,
}: {
  tournament: PublicTournament | null;
  interactive: boolean;
}) {
  const [prev, setPrev] = useState(tournament);
  const [queue, setQueue] = useState<Announcement[]>([]);
  const [leaving, setLeaving] = useState<string | null>(null);

  // Diff each new snapshot against the previous one (socket event or refetch alike).
  if (tournament !== prev) {
    setPrev(tournament);
    const found = announcementsFor(prev, tournament);
    if (found.length > 0) {
      setQueue((q) => [...q, ...found.filter((f) => !q.some((x) => x.key === f.key))]);
    }
  }

  const current = queue[0];
  const currentKey = current?.key;
  const currentMs = current ? showMs(current) : 0;

  useEffect(() => {
    if (!currentKey) return;
    const timer = setTimeout(() => setLeaving(currentKey), currentMs);
    return () => clearTimeout(timer);
  }, [currentKey, currentMs]);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => {
      setQueue((q) => (q[0]?.key === leaving ? q.slice(1) : q));
      setLeaving(null);
    }, EXIT_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  useEffect(() => {
    if (!interactive || !currentKey) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setLeaving(currentKey);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [interactive, currentKey]);

  // Dev only: lets whoever is building the screens play the announcements on demand.
  const preview =
    PREVIEW_ENABLED && interactive && tournament && !current ? (
      <div className="fixed right-6 bottom-6 z-[90] flex flex-col items-end gap-3">
        <PreviewButton onClick={() => setQueue(demoPodium(tournament))}>
          <Crown className="size-5" />
          {t.previewPodium}
        </PreviewButton>
        <PreviewButton onClick={() => setQueue(demoMatches(tournament))}>
          <Trophy className="size-5" />
          {t.previewMatchOver}
        </PreviewButton>
      </div>
    ) : null;

  if (!current) return preview;

  const props = {
    leaving: leaving === current.key,
    waiting: queue.length - 1,
    interactive,
    onSkip: () => setLeaving(current.key),
  };
  return createPortal(
    current.kind === 'podium' ? (
      <PodiumAnnouncement key={current.key} item={current} {...props} />
    ) : (
      <MatchAnnouncement key={current.key} item={current} {...props} />
    ),
    document.body,
  );
}

const PREVIEW_ENABLED = process.env.NODE_ENV !== 'production';

function PreviewButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="poster-cond bg-brand inline-flex h-12 -skew-x-[10deg] items-center gap-2 px-6 text-white shadow-lg transition-transform hover:scale-105"
    >
      {children}
    </button>
  );
}

/** Seen from team A; demos 2 and 3 are won by team B. */
const DEMO_SETS = [
  [
    { a: 21, b: 17 },
    { a: 21, b: 14 },
  ],
  [
    { a: 18, b: 21 },
    { a: 21, b: 19 },
    { a: 12, b: 15 },
  ],
  [
    { a: 19, b: 21 },
    { a: 21, b: 23 },
  ],
];

/** Fake finishes for the preview button: one match per division (up to 3), real teams. */
function demoMatches(tournament: PublicTournament): FinishedAnnouncement[] {
  const courts = new Map(tournament.courts.map((c) => [c.id, c]));
  const stamp = Date.now();
  return tournament.divisions
    .map((division) => {
      const match =
        division.matches.find((m) => m.status === 'IN_PROGRESS' && m.teamAId && m.teamBId) ??
        division.matches.find((m) => m.teamAId && m.teamBId);
      return match && { division, match };
    })
    .filter((x) => !!x)
    .slice(0, 3)
    .map(({ division, match }, i) => ({
      kind: 'match' as const,
      key: `demo:${stamp}:${i}`,
      division,
      court:
        (match.courtId ? courts.get(match.courtId) : undefined) ?? tournament.courts[i] ?? null,
      match: {
        ...match,
        status: 'FINISHED' as const,
        sets: DEMO_SETS[i]!,
        winnerId: i === 0 ? match.teamAId : match.teamBId,
        finishedAt: new Date(stamp).toISOString(),
      },
    }));
}

/**
 * Fake podium for the preview button, with real teams. Each click picks the next
 * division; the shared 3rd place (two semifinal losers) shows when there are 4+ teams.
 */
let demoPodiumTurn = 0;
function demoPodium(tournament: PublicTournament): PodiumItem[] {
  const divisions = tournament.divisions.filter((d) => d.teams.length >= 3);
  const division = divisions[demoPodiumTurn++ % Math.max(divisions.length, 1)];
  if (!division) return [];
  const [first, second, ...rest] = division.teams;
  return [
    {
      kind: 'podium',
      key: `demo-podium:${Date.now()}`,
      division,
      podium: {
        champion: first!.id,
        runnerUp: second!.id,
        third: rest.slice(0, 2).map((team) => team.id),
      },
    },
  ];
}

function MatchAnnouncement({
  item,
  leaving,
  waiting,
  interactive,
  onSkip,
}: {
  item: FinishedAnnouncement;
  leaving: boolean;
  waiting: number;
  interactive: boolean;
  onSkip: () => void;
}) {
  const { match, division, court } = item;
  const isDuo = division.modality === 'DUO';
  const winnerIsA = match.winnerId === match.teamAId;
  const winner = division.teams.find((team) => team.id === match.winnerId);
  const loser = division.teams.find(
    (team) => team.id === (winnerIsA ? match.teamBId : match.teamAId),
  );

  const players = winner?.players.map((p) => p.player) ?? [];
  const score = match.sets
    .map((s) => (winnerIsA ? `${s.a}–${s.b}` : `${s.b}–${s.a}`))
    .join('  ·  ');
  const label = `${messages.modality[division.modality]} ${messages.category[division.category]} · ${matchPhaseLabel(match)}`;

  return (
    <div
      role="alert"
      aria-label={`${t.matchOver}${court ? ` — ${court.name}` : ''}: ${teamTitle(winner, isDuo)}`}
      onClick={interactive ? onSkip : undefined}
      className={cn(
        'fixed inset-0 z-[100] overflow-hidden select-none',
        interactive ? 'cursor-pointer' : 'pointer-events-none cursor-none',
        leaving ? 'animate-winner-out' : 'animate-winner-in',
      )}
    >
      <div className="bg-ink/85 absolute inset-0 backdrop-blur-sm" />
      <div className="bg-brand animate-winner-sweep absolute inset-0">
        {/* Rays slowly turning behind everything */}
        <div
          aria-hidden
          className="animate-winner-spin absolute top-1/2 left-1/2 size-[180vmax] -translate-x-1/2 -translate-y-1/2 opacity-[0.12]"
          style={{
            background:
              'repeating-conic-gradient(from 0deg, #fff 0deg 7deg, transparent 7deg 22deg)',
            maskImage: 'radial-gradient(circle, #000 0%, transparent 60%)',
          }}
        />
        <Trophy
          aria-hidden
          strokeWidth={1.25}
          className="absolute -right-[6vh] -bottom-[8vh] size-[70vh] rotate-[-14deg] text-white/[0.07]"
        />
      </div>

      {/* Two sun streaks zipping across */}
      <div
        aria-hidden
        className="bg-sun animate-winner-streak absolute top-[18%] left-0 h-[1.6vh] w-[60vw]"
      />
      <div
        aria-hidden
        className="animate-winner-streak absolute bottom-[16%] left-0 h-[0.8vh] w-[45vw] bg-white [animation-delay:0.5s]"
      />

      <Confetti colors={['#ffffff', '#f5b82e', '#c4a1f5', '#111827']} />

      <div className="relative flex h-full flex-col items-center justify-center gap-[2.6vh] px-[5vw] text-center text-white">
        {court && (
          <span className="poster-cond bg-sun text-ink animate-winner-drop inline-flex items-center px-[3.2vh] py-[0.8vh] text-[clamp(1.6rem,6vh,4.5rem)] leading-none shadow-[0.8vh_0.8vh_0_#111827]">
            {court.name}
          </span>
        )}

        <h2 className="poster-big animate-winner-slam text-[clamp(3.5rem,15vh,11rem)] drop-shadow-[0_1vh_0_rgb(17_24_39/0.35)]">
          {t.matchOver}
        </h2>

        <div className="animate-winner-pop relative mt-[1vh] flex items-center justify-center">
          <span
            aria-hidden
            className="bg-sun/40 animate-winner-glow absolute size-[30vh] rounded-full blur-[5vh]"
          />
          {winner && (
            <TeamPhotos
              team={winner}
              isDuo={isDuo}
              className="ring-sun size-[22vh] text-[6vh] ring-[0.8vh]"
            />
          )}
          <span className="bg-sun text-ink absolute -top-[2vh] -right-[3vh] flex size-[8vh] rotate-12 items-center justify-center rounded-full shadow-lg">
            <Trophy className="size-[4.6vh]" strokeWidth={2.25} />
          </span>
        </div>

        <div className="animate-winner-rise flex flex-col items-center gap-[1vh]">
          <span className="poster-cond text-[clamp(1rem,3vh,2rem)] tracking-[0.2em] text-white/80">
            {t.winner}
          </span>
          <p className="poster-big text-sun max-w-[90vw] text-[clamp(2.5rem,10vh,8rem)] text-balance">
            {teamTitle(winner, isDuo)}
          </p>
          {isDuo && players.length > 0 && (
            <p className="text-[clamp(0.9rem,2.4vh,1.6rem)] font-medium text-white/80">
              {players.map((p) => p.name).join(' & ')}
            </p>
          )}
        </div>

        <div className="animate-winner-rise-late flex flex-col items-center gap-[1.2vh]">
          {score && (
            <p className="font-score text-[clamp(1.4rem,5vh,3.6rem)] font-bold tabular-nums">
              {score}
            </p>
          )}
          <p className="poster-cond text-[clamp(0.9rem,2.4vh,1.6rem)] text-white/75">
            {loser && (
              <>
                {t.beat} {teamTitle(loser, isDuo)}
                <span className="mx-[1.2vh] opacity-50">|</span>
              </>
            )}
            {label}
          </p>
        </div>
      </div>

      <QueueBadge waiting={waiting} />
      <TimerBar ms={MATCH_SHOW_MS} className="bg-sun" />
    </div>
  );
}
