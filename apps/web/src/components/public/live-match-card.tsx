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
      className="from-card to-card/60 relative overflow-hidden rounded-2xl border bg-gradient-to-br p-4"
      aria-label={`${courtName ?? t.noCourt}: ${t.live}`}
    >
      <header className="mb-3 flex items-center justify-between gap-2">
        <span className={cn('text-muted-foreground font-medium', tv ? 'text-lg' : 'text-sm')}>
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
              'flex items-center gap-2 font-mono font-bold tabular-nums',
              tv ? 'text-8xl' : 'text-4xl sm:text-6xl',
            )}
            aria-label={`${current.a} a ${current.b}`}
          >
            <span>{current.a}</span>
            <span className="text-muted-foreground text-2xl sm:text-3xl">-</span>
            <span>{current.b}</span>
          </div>
          {showSets && (
            <div
              className={cn(
                'text-muted-foreground mt-1 font-mono tabular-nums',
                tv ? 'text-lg' : 'text-xs',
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
        'flex items-center gap-3 rounded-xl border px-3 py-2',
        tv ? 'text-lg' : 'text-sm',
      )}
    >
      <span
        className={cn(
          'text-muted-foreground shrink-0 font-mono tabular-nums',
          tv ? 'w-16' : 'w-12',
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
        <span className="text-muted-foreground hidden text-xs sm:block">{t.vs}</span>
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
