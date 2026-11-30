import type { TournamentStatus } from '@s2t/shared';
import { cn } from 'cn';
import { messages } from '@/messages/pt-BR';

const STYLE: Record<TournamentStatus, string> = {
  DRAFT: 'bg-muted text-foreground/80',
  REGISTRATION_OPEN: 'bg-brand-subtle text-brand-ink',
  REGISTRATION_CLOSED: 'bg-muted text-foreground/80',
  IN_PROGRESS: 'bg-live-subtle text-live-ink',
  FINISHED: 'bg-success-subtle text-success-ink',
};

/** Status pill; "in progress" gets the live dot. */
export function StatusBadge({
  status,
  className,
}: {
  status: TournamentStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-[26px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold whitespace-nowrap',
        STYLE[status],
        className,
      )}
    >
      {status === 'IN_PROGRESS' && <span className="bg-live size-1.5 rounded-full" aria-hidden />}
      {messages.tournamentStatus[status]}
    </span>
  );
}
