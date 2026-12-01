'use client';

import { nextTournamentStatuses } from '@s2t/domain';
import type { TournamentStatus } from '@s2t/shared';
import {
  ArrowUpRightIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronLeftIcon,
  FileTextIcon,
  GiftIcon,
  LandPlotIcon,
  LayersIcon,
  type LucideIcon,
  MapPinIcon,
  NetworkIcon,
  SwordsIcon,
  UsersIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { TournamentTitle } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { qk, useTournament } from '@/lib/admin-queries';
import { api } from '@/lib/api';
import { formatEventDate } from '@/lib/format';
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
const TAB_ICONS: Record<Tab, LucideIcon> = {
  details: FileTextIcon,
  divisions: LayersIcon,
  courts: LandPlotIcon,
  teams: UsersIcon,
  competition: NetworkIcon,
  schedule: CalendarClockIcon,
  matches: SwordsIcon,
  prizes: GiftIcon,
};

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

  if (tournament.isPending) return <Skeleton className="h-64 w-full rounded-3xl" />;
  if (!tournament.data) return <p className="text-muted-foreground">{errorMessages.NOT_FOUND}</p>;
  const data = tournament.data;
  const place =
    data.location ??
    ([data.addressCity, data.addressState].filter(Boolean).join(' / ') || t.noLocation);
  const step = ORDER.indexOf(data.status);

  return (
    <div className="flex flex-col gap-6">
      <section className="surface relative overflow-hidden rounded-3xl">
        <div aria-hidden className="bg-brand pointer-events-none absolute inset-y-0 left-0 w-1.5" />
        <div className="flex flex-col gap-5 p-5 pl-6 sm:p-6 sm:pl-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-2">
              <nav
                aria-label={t.breadcrumb}
                className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-[13px]"
              >
                <Link
                  href="/admin/tournaments"
                  className="hover:text-foreground inline-flex shrink-0 items-center gap-1"
                >
                  <ChevronLeftIcon className="size-3.5" aria-hidden />
                  {t.title}
                </Link>
                <span aria-hidden>/</span>
                <span className="truncate">{data.name}</span>
              </nav>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-[1.9rem] leading-tight tracking-[-0.02em]">
                  <TournamentTitle name={data.name} />
                </h1>
                <StatusBadge status={data.status} />
              </div>
              <ul className="text-muted-foreground flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
                <MetaItem icon={CalendarDaysIcon}>
                  {data.date ? formatEventDate(data.date, 'short') : t.noDate} ·{' '}
                  {data.firstMatchTime}
                </MetaItem>
                <MetaItem icon={MapPinIcon}>{place}</MetaItem>
                <MetaItem icon={LayersIcon}>
                  {t.divisionsCount(data.divisions.length)} · {t.courtsCount(data.courts.length)}
                </MetaItem>
              </ul>
            </div>
            <div className="flex flex-wrap gap-2">
              <ExternalPill href="/">{t.publicPage}</ExternalPill>
              <ExternalPill href="/tv">{messages.public.openTv}</ExternalPill>
            </div>
          </div>

          <div className="bg-muted/50 flex flex-col gap-4 rounded-2xl border p-4 lg:flex-row lg:items-center lg:justify-between">
            <ol aria-label={t.progress} className="flex min-w-0 flex-1 items-center gap-1.5">
              {ORDER.map((status, i) => {
                const done = i < step;
                const isCurrent = i === step;
                return (
                  <li
                    key={status}
                    aria-current={isCurrent ? 'step' : undefined}
                    className={`flex min-w-0 items-center gap-1.5 last:flex-none ${
                      isCurrent ? 'flex-1 sm:flex-[2.5] xl:flex-1' : 'flex-1'
                    }`}
                  >
                    <span
                      className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                        isCurrent
                          ? 'bg-brand text-brand-foreground ring-brand/25 ring-4'
                          : done
                            ? 'bg-brand-subtle text-brand-ink'
                            : 'bg-background text-muted-foreground border'
                      }`}
                    >
                      {done ? <CheckIcon className="size-3.5" aria-hidden /> : i + 1}
                    </span>
                    <span
                      className={`truncate text-xs ${
                        isCurrent
                          ? 'text-foreground sr-only font-semibold sm:not-sr-only'
                          : 'text-muted-foreground sr-only xl:not-sr-only'
                      }`}
                    >
                      {messages.tournamentStatus[status]}
                    </span>
                    {i < ORDER.length - 1 && (
                      <span
                        aria-hidden
                        className={`h-px min-w-3 flex-1 ${done ? 'bg-brand-ink/50' : 'bg-border'}`}
                      />
                    )}
                  </li>
                );
              })}
            </ol>
            <div className="flex flex-wrap gap-2">
              {nextTournamentStatuses(data.status).map((next) => (
                <ConfirmDialog
                  key={next}
                  trigger={
                    <Button
                      variant={isBackward(data.status, next) ? 'outline' : 'default'}
                      size="sm"
                    >
                      {messages.tournamentStatusAction[next]}
                    </Button>
                  }
                  title={t.statusConfirmTitle}
                  description={t.statusConfirm(
                    messages.tournamentStatus[data.status],
                    messages.tournamentStatus[next],
                  )}
                  onConfirm={() =>
                    changeStatus.mutateAsync({ status: next, version: data.version })
                  }
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      <Tabs
        value={current}
        onValueChange={(value) => router.replace(`?tab=${String(value)}`, { scroll: false })}
      >
        <div className="bg-background/85 sticky top-16 z-10 [scrollbar-width:none] overflow-x-auto overflow-y-hidden border-b backdrop-blur md:top-0">
          <TabsList variant="line" className="h-12 gap-0.5 p-0">
            {TABS.map((tab) => {
              const Icon = TAB_ICONS[tab];
              return (
                <TabsTrigger
                  key={tab}
                  value={tab}
                  className="data-active:text-brand-ink after:bg-brand-ink h-12 flex-none rounded-none px-3 group-data-horizontal/tabs:after:bottom-0 data-active:font-semibold"
                >
                  <Icon aria-hidden />
                  {t.tabs[tab]}
                </TabsTrigger>
              );
            })}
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

function MetaItem({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="inline-flex min-w-0 items-center gap-1.5">
      <Icon className="size-4 shrink-0 opacity-70" aria-hidden />
      <span className="truncate">{children}</span>
    </li>
  );
}

function ExternalPill({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      target="_blank"
      className="bg-card hover:bg-muted inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors sm:h-10 sm:gap-2 sm:px-4 sm:text-sm"
    >
      {children}
      <ArrowUpRightIcon className="size-3.5" aria-hidden />
    </Link>
  );
}
