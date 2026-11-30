'use client';

import { nextTournamentStatuses } from '@s2t/domain';
import type { TournamentStatus } from '@s2t/shared';
import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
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
      <div className="flex flex-col gap-3">
        <Link
          href="/admin/tournaments"
          className="text-muted-foreground flex w-fit items-center gap-1 text-sm hover:underline"
        >
          <ArrowLeftIcon className="size-4" /> {t.title}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-3xl font-medium tracking-tight sm:text-4xl">
            {data.name}
          </h1>
          <StatusBadge status={data.status} />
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
        <div className="overflow-x-auto overflow-y-hidden">
          <TabsList>
            {TABS.map((tab) => (
              <TabsTrigger key={tab} value={tab}>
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
      </Tabs>
    </div>
  );
}
