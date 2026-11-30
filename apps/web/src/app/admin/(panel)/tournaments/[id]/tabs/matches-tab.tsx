'use client';

import type { LiveMatch, MatchStatus } from '@s2t/shared';
import { cn } from 'cn';
import { ChevronRightIcon, SearchIcon } from 'lucide-react';
import { useState } from 'react';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { useCourts, useDivisions, useTeamNames, useTournamentMatches } from '@/lib/admin-queries';
import type { TournamentDetail } from '@/lib/admin-types';
import {
  compareMatches,
  divisionLabel,
  formatTime,
  matchPhaseLabel,
  sourceLabel,
} from '@/lib/format';
import { messages } from '@/messages/pt-BR';
import { MatchDialog } from './match-dialog';

const t = messages.admin.matches;

type Filter = 'ALL' | 'LIVE' | 'SCHEDULED' | 'DONE';
const FILTERS: Filter[] = ['ALL', 'LIVE', 'SCHEDULED', 'DONE'];
const inFilter = (status: MatchStatus, filter: Filter) =>
  filter === 'ALL' ||
  (filter === 'LIVE' && status === 'IN_PROGRESS') ||
  (filter === 'SCHEDULED' && status === 'SCHEDULED') ||
  (filter === 'DONE' && (status === 'FINISHED' || status === 'WALKOVER'));

/** Status pill colours (live red, done green, scheduled grey). */
const STATUS_STYLE: Record<MatchStatus, string> = {
  IN_PROGRESS: 'bg-live-subtle text-live-ink',
  FINISHED: 'bg-success-subtle text-success-ink',
  WALKOVER: 'bg-success-subtle text-success-ink',
  SCHEDULED: 'bg-muted text-foreground/80',
};

export function MatchesTab({ tournament }: { tournament: TournamentDetail }) {
  const matches = useTournamentMatches(tournament.id);
  const divisions = useDivisions(tournament.id);
  const courts = useCourts(tournament.id);
  const names = useTeamNames((divisions.data ?? []).map((d) => d.id));
  const [divisionId, setDivisionId] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  if (matches.isPending || divisions.isPending) return <Skeleton className="h-48 w-full" />;
  const all = [...(matches.data ?? [])].sort(compareMatches);
  if (all.length === 0) return <p className="text-muted-foreground">{t.empty}</p>;

  const divisionById = new Map((divisions.data ?? []).map((d) => [d.id, d]));
  const courtList = [...(courts.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const courtById = new Map(courtList.map((c) => [c.id, c.name]));
  /** Match number = position in play order (stable while filtering). */
  const numberOf = new Map(all.map((m, i) => [m.id, String(i + 1).padStart(2, '0')]));
  const team = (id: string | null, source: string | null) =>
    (id && names.get(id)) || sourceLabel(source);

  const byDivision = all.filter((m) => !divisionId || m.divisionId === divisionId);
  const q = query.trim().toLowerCase();
  const visible = byDivision.filter(
    (m) =>
      inFilter(m.status, filter) &&
      (!q ||
        numberOf.get(m.id)!.includes(q) ||
        team(m.teamAId, m.teamASourceLabel).toLowerCase().includes(q) ||
        team(m.teamBId, m.teamBSourceLabel).toLowerCase().includes(q)),
  );
  const count = (f: Filter) => byDivision.filter((m) => inFilter(m.status, f)).length;
  const finished = all.filter((m) => inFilter(m.status, 'DONE')).length;

  // Time slots (rounds on the courts): matches that start at the same time.
  const slots = new Map<string, LiveMatch[]>();
  for (const m of visible) {
    const key = m.scheduledAt ? formatTime(m.scheduledAt) : '—';
    slots.set(key, [...(slots.get(key) ?? []), m]);
  }

  // "Courts now": the match in progress on each court, else its next one.
  const nowOnCourts = courtList
    .map((court) => {
      const onCourt = all.filter((m) => m.courtId === court.id);
      const live = onCourt.find((m) => m.status === 'IN_PROGRESS');
      const next = onCourt.find((m) => m.status === 'SCHEDULED' && m !== live);
      return { court, live, next };
    })
    .filter((c) => c.live);
  const open = all.find((m) => m.id === openId);

  return (
    <div className="flex flex-col gap-[22px]">
      {nowOnCourts.length > 0 && (
        <section aria-labelledby="courts-now" className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="courts-now" className="text-[15px] font-semibold">
              {t.courtsNow}
            </h2>
            <span className="font-score text-muted-foreground text-[13px]">
              {t.courtsNowSummary(nowOnCourts.length, finished, all.length)}
            </span>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
            {nowOnCourts.map(({ court, live, next }) => {
              const current = live!.sets.at(-1) ?? { a: 0, b: 0 };
              const rows = [
                { name: team(live!.teamAId, live!.teamASourceLabel), score: current.a },
                { name: team(live!.teamBId, live!.teamBSourceLabel), score: current.b },
              ];
              return (
                <button
                  key={court.id}
                  type="button"
                  onClick={() => setOpenId(live!.id)}
                  className="bg-card hover:bg-muted/50 flex flex-col gap-2.5 rounded-[20px] border px-4 py-3.5 text-left transition-colors"
                >
                  <span className="flex items-center justify-between gap-2">
                    <strong className="text-sm font-semibold">{court.name}</strong>
                    <span className="bg-live-subtle text-live-ink inline-flex h-[22px] items-center rounded-full px-2 text-xs font-semibold">
                      {messages.public.live}
                    </span>
                  </span>
                  <span className="flex flex-col gap-1">
                    {rows.map((r, i) => {
                      const lead = r.score >= rows[1 - i]!.score;
                      return (
                        <span key={i} className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              'truncate text-sm',
                              lead ? 'font-semibold' : 'font-medium',
                            )}
                          >
                            {r.name}
                          </span>
                          <span
                            className={cn(
                              'font-score text-[22px] font-semibold tracking-[-0.03em]',
                              !lead && 'text-muted-foreground',
                            )}
                          >
                            {r.score}
                          </span>
                        </span>
                      );
                    })}
                  </span>
                  <span className="text-muted-foreground flex justify-between gap-2 border-t pt-2 text-xs">
                    <span>{messages.public.setOrdinal(live!.sets.length || 1)}</span>
                    {next?.scheduledAt && (
                      <span className="font-score">{t.nextAt(formatTime(next.scheduledAt))}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section aria-labelledby="all-matches" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 id="all-matches" className="mr-2 text-[15px] font-semibold">
            {t.allMatches}
          </h2>
          <div
            role="group"
            aria-label={messages.admin.teams.status}
            className="bg-card flex gap-0.5 rounded-full border p-[3px]"
          >
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
                className={cn(
                  'inline-flex h-[38px] items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors',
                  filter === f ? 'bg-foreground text-background' : 'hover:bg-muted',
                )}
              >
                {t.filters[f]}
                <span className="font-score opacity-70">{count(f)}</span>
              </button>
            ))}
          </div>
          <label className="bg-card ml-auto flex h-11 flex-[0_1_260px] items-center gap-2 rounded-full border px-3.5">
            <SearchIcon className="text-muted-foreground size-4 shrink-0" aria-hidden />
            <span className="sr-only">{t.search}</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
          <NativeSelect
            aria-label={messages.admin.schedule.filterDivision}
            value={divisionId}
            onChange={(e) => setDivisionId(e.target.value)}
            className="h-11 w-auto rounded-full px-3.5"
          >
            <option value="">{t.allDivisions}</option>
            {divisions.data?.map((d) => (
              <option key={d.id} value={d.id}>
                {divisionLabel(d)}
              </option>
            ))}
          </NativeSelect>
        </div>

        <div className="bg-card overflow-x-auto rounded-[20px] border">
          <div className="min-w-[760px]">
            {visible.length === 0 && (
              <p className="text-muted-foreground px-4 py-6 text-sm">{t.empty}</p>
            )}
            {[...slots.entries()].map(([time, games], i) => (
              <div key={time}>
                <div
                  className={cn(
                    'bg-muted flex items-center gap-2.5 px-4 py-2.5',
                    i > 0 && 'border-t',
                  )}
                >
                  <strong className="font-score text-[13px] font-semibold">{time}</strong>
                  <span className="text-muted-foreground text-xs">
                    {t.gamesCount(games.length)}
                  </span>
                </div>
                {games.map((m) => {
                  const division = divisionById.get(m.divisionId);
                  const sets = m.sets;
                  const current = sets.at(-1);
                  const done = m.status === 'FINISHED' || m.status === 'WALKOVER';
                  const wonA = sets.filter((s) => s.a > s.b).length;
                  const wonB = sets.length - wonA;
                  const score =
                    m.status === 'SCHEDULED' || !current
                      ? '—'
                      : done
                        ? `${wonA} × ${wonB}`
                        : `${current.a} × ${current.b}`;
                  const detail = done
                    ? sets.map((s) => `${s.a}–${s.b}`).join(' · ')
                    : m.status === 'IN_PROGRESS'
                      ? messages.public.setOrdinal(sets.length || 1)
                      : '';
                  const selected = m.id === openId;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setOpenId(m.id)}
                      className={cn(
                        'hover:bg-muted/50 grid w-full grid-cols-[36px_96px_minmax(0,1fr)_minmax(0,1.1fr)_96px_minmax(0,1.1fr)_112px_40px] items-center gap-2.5 border-t py-2 pr-2 pl-4 text-left text-sm transition-colors',
                        selected && 'bg-brand-subtle shadow-[inset_3px_0_0_var(--brand-ink)]',
                      )}
                    >
                      <span className="font-score text-muted-foreground">{numberOf.get(m.id)}</span>
                      <span className="bg-muted inline-block h-[26px] truncate rounded-lg px-2 text-center text-xs leading-[26px] font-semibold">
                        {(m.courtId && courtById.get(m.courtId)) || '—'}
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate">{division && divisionLabel(division)}</span>
                        <span className="text-muted-foreground text-xs">{matchPhaseLabel(m)}</span>
                      </span>
                      <span
                        className={cn(
                          'truncate text-right',
                          m.winnerId && m.winnerId === m.teamAId && 'font-semibold',
                        )}
                      >
                        {team(m.teamAId, m.teamASourceLabel)}
                      </span>
                      <span className="font-score flex flex-col items-center">
                        <strong className="text-base font-semibold">{score}</strong>
                        <span className="text-muted-foreground text-[11px] whitespace-nowrap">
                          {detail}
                        </span>
                      </span>
                      <span
                        className={cn(
                          'truncate',
                          m.winnerId && m.winnerId === m.teamBId && 'font-semibold',
                        )}
                      >
                        {team(m.teamBId, m.teamBSourceLabel)}
                      </span>
                      <span
                        className={cn(
                          'inline-flex h-6 items-center gap-1.5 justify-self-start rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
                          STATUS_STYLE[m.status],
                        )}
                      >
                        <span className="size-1.5 rounded-full bg-current" aria-hidden />
                        {m.status === 'IN_PROGRESS'
                          ? messages.public.live
                          : messages.matchStatus[m.status]}
                      </span>
                      <span className="text-muted-foreground inline-flex size-10 items-center justify-center">
                        <ChevronRightIcon className="size-[18px]" aria-hidden />
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>

      {open && (
        <MatchDialog
          match={open}
          tournament={tournament}
          division={divisionById.get(open.divisionId)!}
          teamName={team}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}

export function ScoreLine({ match }: { match: LiveMatch }) {
  if (match.sets.length === 0) return null;
  return (
    <span className="font-score text-sm">{match.sets.map((s) => `${s.a}-${s.b}`).join('  ')}</span>
  );
}
