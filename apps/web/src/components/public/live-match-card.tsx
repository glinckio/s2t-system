import type { LiveMatch, PublicDivision } from '@s2t/shared';
import { cn } from 'cn';
import { formatTime } from '@/lib/format';
import { messages } from '@/messages/pt-BR';
import { TeamDisplay } from './team-display';

const t = messages.public;

export function LiveBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'bg-live inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-bold tracking-wide text-white uppercase',
        className,
      )}
    >
      <span className="size-1.5 animate-pulse rounded-full bg-white" aria-hidden />
      {t.live}
    </span>
  );
}

function teamOf(division: PublicDivision, id: string | null) {
  return id ? division.teams.find((team) => team.id === id) : undefined;
}

/** Big card for a match being played: teams on each side, current set score in the middle. */
export function LiveMatchCard({
  match,
  division,
  courtName,
  tv = false,
}: {
  match: LiveMatch;
  division: PublicDivision;
  courtName: string | null;
  tv?: boolean;
}) {
  const isDuo = division.modality === 'DUO';
  const current = match.sets.at(-1) ?? { a: 0, b: 0 };
  const previous = match.sets.slice(0, -1);
  const setsA = previous.filter((s) => s.a > s.b).length;
  const setsB = previous.length - setsA;
  const showSets = match.sets.length > 1;

  return (
    <article
      className={cn(
        'surface relative isolate overflow-hidden rounded-3xl',
        tv ? 'p-5' : 'p-4 sm:p-5',
      )}
      aria-label={`${courtName ?? t.noCourt}: ${t.live}`}
    >
      {/* Arena lights: sunset glow behind the score. */}
      <div
        className="absolute inset-0 -z-10 bg-[radial-gradient(30rem_12rem_at_50%_0%,var(--glow),transparent_70%)]"
        aria-hidden
      />
      <header className="mb-3 flex items-center justify-between gap-2">
        <span
          className={cn(
            'font-score text-muted-foreground font-semibold tracking-widest uppercase',
            tv ? 'text-xl' : 'text-sm',
          )}
        >
          {courtName ?? t.noCourt}
        </span>
        <LiveBadge />
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-3">
        <TeamDisplay
          team={teamOf(division, match.teamAId)}
          source={match.teamASourceLabel}
          isDuo={isDuo}
          size={tv ? 'xl' : 'lg'}
          stacked
        />
        <div className="flex flex-col items-center">
          <div
            className={cn(
              'font-score flex items-center gap-2 leading-none font-bold sm:gap-3',
              tv ? 'text-8xl' : 'text-5xl sm:text-8xl',
            )}
            aria-label={`${current.a} a ${current.b}`}
          >
            <span>{current.a}</span>
            <span className="text-brand-ink text-2xl sm:text-5xl">-</span>
            <span>{current.b}</span>
          </div>
          {showSets && (
            <div
              className={cn(
                'font-score text-muted-foreground mt-2 rounded-full border px-2.5 py-0.5 tracking-wide',
                tv ? 'text-xl' : 'text-sm',
              )}
            >
              {t.sets} {setsA}-{setsB} · {previous.map((s) => `${s.a}-${s.b}`).join(' ')}
            </div>
          )}
        </div>
        <TeamDisplay
          team={teamOf(division, match.teamBId)}
          source={match.teamBSourceLabel}
          isDuo={isDuo}
          size={tv ? 'xl' : 'lg'}
          stacked
        />
      </div>
    </article>
  );
}

/** Compact row for an upcoming match. */
export function NextMatchRow({
  match,
  division,
  tv = false,
}: {
  match: LiveMatch;
  division: PublicDivision;
  tv?: boolean;
}) {
  const isDuo = division.modality === 'DUO';
  return (
    <div
      className={cn(
        'surface flex items-center gap-3 rounded-2xl px-3 py-2.5',
        tv ? 'text-lg' : 'text-sm',
      )}
    >
      <span
        className={cn(
          'font-score bg-muted text-muted-foreground shrink-0 rounded-lg px-2 py-1 text-center font-semibold',
          tv ? 'w-20 text-xl' : 'w-14 text-sm',
        )}
      >
        {match.scheduledAt ? t.projected(formatTime(match.scheduledAt)) : '—'}
      </span>
      {/* Phones: teams stacked; wider screens: A × B on one line. */}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:grid sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:gap-2">
        <TeamDisplay
          team={teamOf(division, match.teamAId)}
          source={match.teamASourceLabel}
          isDuo={isDuo}
          size={tv ? 'md' : 'sm'}
        />
        <span className="font-score text-brand-ink border-brand/40 hidden size-7 items-center justify-center rounded-full border text-xs font-bold uppercase sm:flex">
          {t.vs}
        </span>
        <TeamDisplay
          team={teamOf(division, match.teamBId)}
          source={match.teamBSourceLabel}
          isDuo={isDuo}
          size={tv ? 'md' : 'sm'}
          className="sm:flex-row-reverse sm:text-right"
        />
      </div>
    </div>
  );
}
