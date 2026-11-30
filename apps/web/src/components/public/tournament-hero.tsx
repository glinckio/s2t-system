import type { PublicTournament } from '@s2t/shared';
import { CalendarIcon, MapPinIcon } from 'lucide-react';
import { cn } from 'cn';
import { formatEventDate } from '@/lib/format';
import { messages } from '@/messages/pt-BR';
import type { ConnectionState } from '@/lib/live/socket';

const CONNECTION_DOT: Record<ConnectionState, string> = {
  online: 'bg-green-500',
  connecting: 'bg-yellow-500',
  offline: 'bg-red-500',
};

export function TournamentHero({
  tournament,
  connection,
  compact = false,
  tv = false,
}: {
  tournament: PublicTournament;
  connection: ConnectionState;
  compact?: boolean;
  tv?: boolean;
}) {
  const dates = tournament.date && formatEventDate(tournament.date);

  return (
    <header
      className={cn(
        'relative isolate overflow-hidden rounded-[1.75rem] border',
        compact ? (tv ? 'px-7 py-4' : 'px-5 py-5 sm:px-7') : 'px-6 py-12 sm:px-12 sm:py-20',
        !tournament.bannerUrl && 'surface',
      )}
    >
      {tournament.bannerUrl ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- uploaded banner */}
          <img
            src={tournament.bannerUrl}
            alt=""
            className={cn(
              'absolute inset-0 -z-10 size-full object-cover',
              compact ? 'opacity-35' : 'opacity-70',
            )}
          />
          <div className="from-background via-background/75 absolute inset-0 -z-10 bg-gradient-to-r to-transparent" />
          <div className="from-background/80 absolute inset-0 -z-10 bg-gradient-to-t to-transparent" />
        </>
      ) : (
        // No banner: soft sunset over the sea.
        <div
          className="absolute inset-0 -z-10 bg-[radial-gradient(40rem_20rem_at_90%_0%,var(--glow),transparent_70%),radial-gradient(30rem_18rem_at_0%_100%,var(--glow-2),transparent_70%)]"
          aria-hidden
        />
      )}
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className={cn('eyebrow text-brand-ink', compact ? 'mb-2' : 'mb-3', tv && 'text-sm')}>
            {messages.tournamentStatus[tournament.status]}
          </p>
          <h1
            className={cn(
              'font-display font-medium tracking-tight text-balance',
              compact
                ? tv
                  ? 'text-4xl'
                  : 'text-3xl sm:text-4xl'
                : 'text-5xl leading-[1.05] sm:text-7xl',
            )}
          >
            {tournament.name}
          </h1>
          <div
            className={cn(
              'text-muted-foreground flex flex-wrap gap-2',
              compact ? 'mt-3' : 'mt-4',
              tv ? 'text-lg' : 'text-sm',
            )}
          >
            {dates && (
              <span className="glass flex items-center gap-1.5 rounded-full px-3 py-1">
                <CalendarIcon className="text-brand-ink size-4" aria-hidden /> {dates}
              </span>
            )}
            {tournament.location && (
              <span className="glass flex items-center gap-1.5 rounded-full px-3 py-1">
                <MapPinIcon className="text-brand-ink size-4" aria-hidden /> {tournament.location}
              </span>
            )}
          </div>
        </div>
        <span
          className="glass text-muted-foreground flex items-center gap-2 rounded-full px-3 py-1 text-xs"
          role="status"
          aria-live="polite"
        >
          <span className={cn('size-2 rounded-full', CONNECTION_DOT[connection])} aria-hidden />
          {messages.connection[connection]}
        </span>
      </div>
    </header>
  );
}
