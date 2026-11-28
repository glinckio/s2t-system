'use client';

import type { LiveMatch, PublicDivision } from '@s2t/shared';
import { type ConnectionState, useLiveFeatured } from '@/hooks/use-live-featured';
import { messages } from '@/messages/pt-BR';

/**
 * Temporary home (stage 4): proves the live pipeline end to end.
 * The real layout (carousel, standings, TV mode) comes in stage 7.
 */
export function LiveHome() {
  const { tournament, isPending, isError, connection } = useLiveFeatured();

  if (isPending) return <Centered title={messages.home.loading} />;
  if (isError && !tournament) return <Centered title={messages.home.loadError} />;
  if (!tournament) {
    return (
      <Centered title={messages.home.comingSoon} subtitle={messages.home.comingSoonDescription} />
    );
  }

  const live = tournament.divisions.flatMap((division) =>
    division.matches
      .filter((m) => m.status === 'IN_PROGRESS')
      .map((match) => ({ match, division })),
  );

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{tournament.name}</h1>
          <p className="text-muted-foreground">{messages.tournamentStatus[tournament.status]}</p>
        </div>
        <ConnectionBadge state={connection} />
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{messages.home.liveNow}</h2>
        {live.length === 0 && (
          <p className="text-muted-foreground">{messages.home.noLiveMatches}</p>
        )}
        {live.map(({ match, division }) => (
          <MatchRow key={match.id} match={match} division={division} />
        ))}
      </section>
    </main>
  );
}

function MatchRow({ match, division }: { match: LiveMatch; division: PublicDivision }) {
  const teamName = (id: string | null) =>
    division.teams.find((t) => t.id === id)?.name ?? messages.home.toBeDefined;
  const current = match.sets.at(-1) ?? { a: 0, b: 0 };
  const label = `${messages.modality[division.modality]} ${messages.category[division.category]}`;

  return (
    <article className="flex items-center justify-between gap-4 rounded-lg border p-4">
      <div className="min-w-0">
        <p className="text-muted-foreground text-xs uppercase">{label}</p>
        <p className="truncate font-medium">{teamName(match.teamAId)}</p>
        <p className="truncate font-medium">{teamName(match.teamBId)}</p>
      </div>
      <div className="text-right font-mono text-2xl font-bold tabular-nums">
        <p>{current.a}</p>
        <p>{current.b}</p>
      </div>
    </article>
  );
}

function ConnectionBadge({ state }: { state: ConnectionState }) {
  const color =
    state === 'online' ? 'bg-green-500' : state === 'offline' ? 'bg-red-500' : 'bg-yellow-500';
  return (
    <span className="inline-flex items-center gap-2 text-sm" role="status" aria-live="polite">
      <span className={`size-2 rounded-full ${color}`} aria-hidden />
      {messages.connection[state]}
    </span>
  );
}

function Centered({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
      <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
      {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
    </main>
  );
}
