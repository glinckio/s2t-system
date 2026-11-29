'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronRightIcon } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { compareMatches, divisionLabel, formatTime, roundLabel } from '@/lib/format';
import type { ScorekeeperListItem } from '@/lib/scoring/types';
import { messages } from '@/messages/pt-BR';

const t = messages.scorekeeper;

export default function ScorekeeperHome() {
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
    <div className="flex flex-col gap-4 p-4">
      <h1 className="text-xl font-bold">{t.matches}</h1>
      {list.length === 0 && <p className="text-muted-foreground">{t.empty}</p>}
      {[...byCourt.entries()].map(([court, items]) => (
        <section key={court} className="flex flex-col gap-2">
          <h2 className="text-muted-foreground text-sm font-semibold uppercase">{court}</h2>
          <ul className="flex flex-col gap-2">
            {items.map((m) => (
              <li key={m.id}>
                <Link
                  href={`/scorekeeper/matches/${m.id}`}
                  className="hover:bg-muted/50 flex items-center gap-3 rounded-lg border p-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-muted-foreground text-xs">
                      {divisionLabel(m.division)} ·{' '}
                      {m.stage === 'GROUP'
                        ? `${messages.competition.round} ${m.round}`
                        : roundLabel(m.round)}
                      {m.scheduledAt && ` · ${formatTime(m.scheduledAt)}`}
                    </p>
                    <p className="truncate text-base font-medium">{m.teamA?.name}</p>
                    <p className="truncate text-base font-medium">{m.teamB?.name}</p>
                  </div>
                  {m.status === 'IN_PROGRESS' ? (
                    <Badge>{messages.matchStatus.IN_PROGRESS}</Badge>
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
