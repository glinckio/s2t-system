'use client';

import type { LiveMatch } from '@s2t/shared';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useCourts, useDivisions, useTeamNames, useTournamentMatches } from '@/lib/admin-queries';
import type { TournamentDetail } from '@/lib/admin-types';
import { divisionLabel, formatTime, matchPhaseLabel, sourceLabel } from '@/lib/format';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.schedule;

/**
 * Read-only view of the automatic court queues: what each court plays now and next, with
 * the projected time. The system builds the queues from the courts chosen in each division
 * and the order of divisions in each court (Quadras tab); nobody edits them by hand.
 */
export function ScheduleTab({ tournament }: { tournament: TournamentDetail }) {
  const matches = useTournamentMatches(tournament.id, { live: true });
  const divisions = useDivisions(tournament.id);
  const courts = useCourts(tournament.id);
  const names = useTeamNames((divisions.data ?? []).map((d) => d.id));

  if (matches.isPending || divisions.isPending || courts.isPending) {
    return <Skeleton className="h-48 w-full" />;
  }
  const all = matches.data ?? [];
  if (all.length === 0) return <p className="text-muted-foreground">{t.empty}</p>;

  const divisionById = new Map((divisions.data ?? []).map((d) => [d.id, d]));
  const open = all.filter((m) => m.status === 'SCHEDULED' || m.status === 'IN_PROGRESS');
  const byTime = (a: LiveMatch, b: LiveMatch) =>
    (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? '') || a.position - b.position;
  const unassigned = open.filter((m) => !m.courtId && m.status === 'SCHEDULED');
  const team = (id: string | null, source: string | null) =>
    (id && names.get(id)) || sourceLabel(source);

  const row = (m: LiveMatch, live: boolean) => {
    const division = divisionById.get(m.divisionId);
    return (
      <li
        key={m.id}
        className={`flex flex-col gap-0.5 rounded-2xl border p-3 ${live ? 'border-primary bg-primary/10' : 'bg-card'}`}
      >
        <div className="text-muted-foreground flex items-center justify-between gap-2 text-xs">
          <span>
            {division && divisionLabel(division)} · {matchPhaseLabel(m)}
          </span>
          {live ? (
            <Badge>{t.playingNow}</Badge>
          ) : (
            m.scheduledAt && (
              <span className="font-mono tabular-nums">
                {t.projected(formatTime(m.scheduledAt))}
              </span>
            )
          )}
        </div>
        <p className="text-sm font-medium">
          {team(m.teamAId, m.teamASourceLabel)} × {team(m.teamBId, m.teamBSourceLabel)}
        </p>
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">{t.hint}</p>
      {unassigned.length > 0 && (
        <p className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          {t.unassigned(unassigned.length)}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(courts.data ?? []).map((court) => {
          const here = open.filter((m) => m.courtId === court.id);
          const live = here.filter((m) => m.status === 'IN_PROGRESS');
          const next = here.filter((m) => m.status === 'SCHEDULED').sort(byTime);
          const order = (court.divisions ?? [])
            .map((d) => divisionById.get(d.divisionId))
            .filter((d) => d !== undefined)
            .map(divisionLabel);
          return (
            <section key={court.id} className="flex flex-col gap-2">
              <div>
                <h3 className="font-semibold">{court.name}</h3>
                <p className="text-muted-foreground text-xs">
                  {order.length > 0 ? order.join(' → ') : t.noDivisions}
                </p>
              </div>
              {live.length === 0 && next.length === 0 ? (
                <p className="text-muted-foreground text-sm">{t.courtIdle}</p>
              ) : (
                <ol className="flex flex-col gap-2">
                  {live.map((m) => row(m, true))}
                  {next.map((m) => row(m, false))}
                </ol>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
