'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronRightIcon } from 'lucide-react';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { compareMatches, divisionLabel, formatTime, matchPhaseLabel } from '@/lib/format';
import type { ScorekeeperListItem } from '@/lib/scoring/types';
import { messages } from '@/messages/pt-BR';

const t = messages.scorekeeper;

export function MatchesScreen() {
  const matches = useQuery({
    queryKey: ['scorekeeper', 'matches'],
    queryFn: () => api.get<ScorekeeperListItem[]>('/scorekeeper/matches'),
    refetchInterval: 15_000,
  });

  if (matches.isPending) return <Skeleton className="m-4 h-48" />;
  // In progress first, then play order (time, group rounds, knockout rounds).
  const list = [...(matches.data ?? [])].sort(
    (a, b) =>
      Number(b.status === 'IN_PROGRESS') - Number(a.status === 'IN_PROGRESS') ||
      compareMatches(a, b),
  );

  // Group by court so a scorekeeper finds "their" court quickly.
  const byCourt = new Map<string, ScorekeeperListItem[]>();
  for (const m of list) {
    const key = m.court?.name ?? t.noCourt;
    byCourt.set(key, [...(byCourt.get(key) ?? []), m]);
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 p-4 pt-6">
      <h1 className="font-display text-3xl">{t.matches}</h1>
      {list.length === 0 && <p className="text-muted-foreground">{t.empty}</p>}
      {[...byCourt.entries()].map(([court, items]) => (
        <section key={court} className="flex flex-col gap-2">
          <h2 className="eyebrow text-muted-foreground">{court}</h2>
          <ul className="flex flex-col gap-2">
            {items.map((m) => (
              <li key={m.id}>
                <Link
                  href={`/scorekeeper/matches/${m.id}`}
                  className="bg-card hover:bg-muted/60 flex min-h-20 items-center gap-3 rounded-3xl border p-4 pl-5 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-muted-foreground text-xs">
                      {divisionLabel(m.division)} · {matchPhaseLabel(m)}
                      {m.scheduledAt &&
                        ` · ${messages.admin.schedule.projected(formatTime(m.scheduledAt))}`}
                    </p>
                    <p className="truncate text-base font-semibold">{m.teamA?.name}</p>
                    <p className="truncate text-base font-semibold">{m.teamB?.name}</p>
                  </div>
                  {m.status === 'IN_PROGRESS' ? (
                    <span className="bg-live-subtle text-live-ink inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold">
                      <span className="bg-live size-1.5 rounded-full" aria-hidden />
                      {t.live}
                    </span>
                  ) : null}
                  <ChevronRightIcon className="text-muted-foreground size-5" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
