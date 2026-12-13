import type { PublicTournament } from '@s2t/shared';
import { cn } from 'cn';
import { WalletIcon } from 'lucide-react';
import { deadlineParts } from '@/lib/format';
import { messages } from '@/messages/pt-BR';

const t = messages.public;

/** Countdown chip shows up in the last week before the deadline. */
const COUNTDOWN_DAYS = 7;

/**
 * Payment deadline as a poster tile (home and registration form), only before the games
 * and while still ahead. The registration deadline is not shown: it just closes the form.
 */
export function TournamentDeadlines({
  tournament,
  className,
}: {
  tournament: Pick<PublicTournament, 'status' | 'paymentDeadline'>;
  className?: string;
}) {
  const beforeGames =
    tournament.status === 'REGISTRATION_OPEN' || tournament.status === 'REGISTRATION_CLOSED';
  if (!beforeGames || !tournament.paymentDeadline) return null;
  const deadline = deadlineParts(tournament.paymentDeadline);
  if (deadline.daysLeft < 0) return null;

  return (
    <dl className={cn('max-w-[272px] pt-2 pr-3 pl-1.5', className)}>
      <div className="border-foreground bg-foreground text-background relative -skew-x-[10deg] border-2 px-4 py-3">
        <div className="flex skew-x-[10deg] flex-col gap-1.5">
          <dt className="poster-cond flex items-center gap-1.5 text-[11px] opacity-75">
            <WalletIcon className="size-3.5" aria-hidden />
            {t.paymentDeadlineLabel}
          </dt>
          <dd className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="poster-big text-[34px] leading-none tabular-nums">{deadline.day}</span>
            <span className="poster-cond text-sm tabular-nums">
              {t.deadlineAt(deadline.weekday, deadline.time)}
            </span>
          </dd>
        </div>
        {deadline.daysLeft <= COUNTDOWN_DAYS && (
          <span className="bg-sun text-ink poster-cond absolute -top-3 right-3 inline-flex h-6 items-center px-2.5 text-[11px] shadow-md">
            <span className="skew-x-[10deg]">{t.deadlineCountdown(deadline.daysLeft)}</span>
          </span>
        )}
      </div>
    </dl>
  );
}
