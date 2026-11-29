import type { PublicTournament } from '@s2t/shared';
import { CalendarIcon, MapPinIcon } from 'lucide-react';
import { cn } from 'cn';
import { formatDate } from '@/lib/format';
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
  const dates =
    tournament.startsAt &&
    (tournament.endsAt && formatDate(tournament.endsAt) !== formatDate(tournament.startsAt)
      ? `${formatDate(tournament.startsAt)} – ${formatDate(tournament.endsAt)}`
      : formatDate(tournament.startsAt));

  return (
    <header
      className={cn(
        'relative overflow-hidden rounded-3xl border',
        compact ? 'px-5 py-4' : 'px-6 py-10 sm:px-10 sm:py-14',
      )}
    >
      {tournament.bannerUrl && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- uploaded banner */}
          <img
            src={tournament.bannerUrl}
            alt=""
            className="absolute inset-0 size-full object-cover opacity-40"
          />
          <div className="from-background via-background/70 absolute inset-0 bg-gradient-to-t to-transparent" />
        </>
      )}
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-brand mb-1 text-sm font-semibold tracking-wide uppercase">
            {messages.tournamentStatus[tournament.status]}
          </p>
          <h1
            className={cn(
              'font-extrabold tracking-tight text-balance',
              compact ? (tv ? 'text-4xl' : 'text-2xl sm:text-3xl') : 'text-4xl sm:text-6xl',
            )}
          >
            {tournament.name}
          </h1>
          <div
            className={cn(
              'text-muted-foreground mt-2 flex flex-wrap gap-x-4 gap-y-1',
              tv ? 'text-lg' : 'text-sm',
            )}
          >
            {dates && (
              <span className="flex items-center gap-1.5">
                <CalendarIcon className="size-4" aria-hidden /> {dates}
              </span>
            )}
            {tournament.location && (
              <span className="flex items-center gap-1.5">
                <MapPinIcon className="size-4" aria-hidden /> {tournament.location}
              </span>
            )}
          </div>
        </div>
        <span
          className="text-muted-foreground flex items-center gap-2 text-xs"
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
