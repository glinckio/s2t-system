'use client';

import { nextTournamentStatuses } from '@s2t/domain';
import type { TournamentStatus } from '@s2t/shared';
import { ArrowUpRightIcon } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { TournamentTitle } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { qk, useTournament } from '@/lib/admin-queries';
import { api } from '@/lib/api';
import { useApiMutation } from '@/lib/use-api-mutation';
import { errorMessages } from '@/messages/errors.pt-BR';
import { messages } from '@/messages/pt-BR';
import { StatusBadge } from '../status-badge';
import { CompetitionTab } from './tabs/competition-tab';
import { CourtsTab } from './tabs/courts-tab';
import { DetailsTab } from './tabs/details-tab';
import { DivisionsTab } from './tabs/divisions-tab';
import { MatchesTab } from './tabs/matches-tab';
import { PrizesTab } from './tabs/prizes-tab';
import { ScheduleTab } from './tabs/schedule-tab';
import { TeamsTab } from './tabs/teams-tab';

const t = messages.admin.tournaments;
const TABS = [
  'details',
  'divisions',
  'courts',
  'teams',
  'competition',
  'schedule',
  'matches',
  'prizes',
] as const;
type Tab = (typeof TABS)[number];

const ORDER: TournamentStatus[] = [
  'DRAFT',
  'REGISTRATION_OPEN',
  'REGISTRATION_CLOSED',
  'IN_PROGRESS',
  'FINISHED',
];
/** Going back a step (e.g. reopening registration) is a secondary action. */
const isBackward = (from: TournamentStatus, to: TournamentStatus) =>
  ORDER.indexOf(to) < ORDER.indexOf(from);

export function TournamentDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const tournament = useTournament(id);
  const current = (TABS as readonly string[]).includes(search.get('tab') ?? '')
    ? (search.get('tab') as Tab)
    : 'details';

  const changeStatus = useApiMutation(
    ({ status, version }: { status: TournamentStatus; version: number }) =>
      api.post(`/tournaments/${id}/status`, { status, version }),
    { invalidate: [qk.tournament(id), qk.tournaments], success: t.statusChanged },
  );

  if (tournament.isPending) return <Skeleton className="h-64 w-full" />;
  if (!tournament.data) return <p className="text-muted-foreground">{errorMessages.NOT_FOUND}</p>;
  const data = tournament.data;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <nav aria-label={t.breadcrumb} className="text-muted-foreground text-[13px]">
              <Link href="/admin/tournaments" className="hover:text-foreground">
                {t.title}
              </Link>{' '}
              / {data.name}
            </nav>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-[1.9rem]">
                <TournamentTitle name={data.name} />
              </h1>
              <StatusBadge status={data.status} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <ExternalPill href="/">{t.publicPage}</ExternalPill>
            <ExternalPill href="/tv">{messages.public.openTv}</ExternalPill>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {nextTournamentStatuses(data.status).map((next) => (
            <ConfirmDialog
              key={next}
              trigger={
                <Button variant={isBackward(data.status, next) ? 'outline' : 'default'} size="sm">
                  {messages.tournamentStatusAction[next]}
                </Button>
              }
              title={t.statusConfirmTitle}
              description={t.statusConfirm(
                messages.tournamentStatus[data.status],
                messages.tournamentStatus[next],
              )}
              onConfirm={() => changeStatus.mutateAsync({ status: next, version: data.version })}
            />
          ))}
        </div>
      </div>

      <Tabs
        value={current}
        onValueChange={(value) => router.replace(`?tab=${String(value)}`, { scroll: false })}
      >
        <div className="overflow-x-auto overflow-y-hidden border-b">
          <TabsList variant="line" className="h-11 gap-0.5 p-0">
            {TABS.map((tab) => (
              <TabsTrigger
                key={tab}
                value={tab}
                className="data-active:text-brand-ink after:bg-brand-ink h-11 flex-none rounded-none px-3 group-data-horizontal/tabs:after:bottom-0 data-active:font-semibold"
              >
                {t.tabs[tab]}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="details" className="pt-4">
          <DetailsTab tournament={data} />
        </TabsContent>
        <TabsContent value="divisions" className="pt-4">
          <DivisionsTab tournament={data} />
        </TabsContent>
        <TabsContent value="courts" className="pt-4">
          <CourtsTab tournament={data} />
        </TabsContent>
        <TabsContent value="teams" className="pt-4">
          <TeamsTab tournament={data} />
        </TabsContent>
        <TabsContent value="competition" className="pt-4">
          <CompetitionTab tournament={data} />
        </TabsContent>
        <TabsContent value="schedule" className="pt-4">
          <ScheduleTab tournament={data} />
        </TabsContent>
        <TabsContent value="matches" className="pt-4">
          <MatchesTab tournament={data} />
        </TabsContent>
        <TabsContent value="prizes" className="pt-4">
          <PrizesTab tournament={data} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ExternalPill({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      target="_blank"
      className="bg-card hover:bg-muted inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors"
    >
      {children}
      <ArrowUpRightIcon className="size-3.5" aria-hidden />
    </Link>
  );
}
