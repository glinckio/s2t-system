'use client';

import {
  ArrowRightIcon,
  CalendarDaysIcon,
  LayersIcon,
  MapPinIcon,
  StarIcon,
  TrophyIcon,
} from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/page-header';
import { Logo, TournamentTitle } from '@/components/brand';
import { Skeleton } from '@/components/ui/skeleton';
import { qk, useFeatured, useTournaments } from '@/lib/admin-queries';
import type { TournamentListItem } from '@/lib/admin-types';
import { api } from '@/lib/api';
import { formatEventDate } from '@/lib/format';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';
import { NewTournamentDialog } from './new-tournament-dialog';
import { StatusBadge } from './status-badge';

const t = messages.admin.tournaments;

export function TournamentsList() {
  const tournaments = useTournaments();
  const featured = useFeatured();
  const setFeatured = useApiMutation(
    (tournamentId: string | null) => api.put('/settings/featured-tournament', { tournamentId }),
    { invalidate: [qk.featured], success: t.featuredUpdated },
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.title} description={t.subtitle} actions={<NewTournamentDialog />} />

      {tournaments.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[300px] rounded-3xl" />
          ))}
        </div>
      ) : tournaments.data?.length === 0 ? (
        <div className="surface flex flex-col items-center gap-3 rounded-3xl px-6 py-14 text-center">
          <span className="bg-brand-subtle text-brand-ink inline-flex size-12 items-center justify-center rounded-full">
            <TrophyIcon className="size-6" aria-hidden />
          </span>
          <p className="font-semibold">{t.empty}</p>
          <p className="text-muted-foreground text-sm">{t.emptyHint}</p>
          <NewTournamentDialog />
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {tournaments.data?.map((tournament) => {
            const isFeatured = featured.data?.tournamentId === tournament.id;
            return (
              <li key={tournament.id}>
                <TournamentCard
                  tournament={tournament}
                  featured={isFeatured}
                  busy={setFeatured.isPending}
                  onToggleFeatured={() => setFeatured.mutate(isFeatured ? null : tournament.id)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function TournamentCard({
  tournament,
  featured,
  busy,
  onToggleFeatured,
}: {
  tournament: TournamentListItem;
  featured: boolean;
  busy: boolean;
  onToggleFeatured: () => void;
}) {
  const place =
    tournament.location ??
    ([tournament.addressCity, tournament.addressState].filter(Boolean).join(' / ') || t.noLocation);

  const cover = tournament.divisions[0]?.bannerUrl;

  return (
    <article className="surface group hover:border-brand-ink/40 relative flex h-full flex-col overflow-hidden rounded-3xl transition-[border-color,box-shadow,translate] hover:-translate-y-0.5 hover:shadow-lg">
      <div className="bg-brand relative aspect-[16/7] overflow-hidden">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- uploaded banner photo
          <img
            src={cover}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_100%_0%,rgb(255_255_255/0.18),transparent_55%),linear-gradient(135deg,#6d2ec0,#3b1873)]">
            <Logo className="absolute -right-6 -bottom-8 size-36 opacity-25" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
        <StatusBadge
          status={tournament.status}
          className="bg-background/90 absolute bottom-3 left-3 backdrop-blur"
        />
        <button
          type="button"
          disabled={busy}
          onClick={onToggleFeatured}
          aria-pressed={featured}
          title={featured ? t.unsetFeatured : t.setFeatured}
          aria-label={`${featured ? t.unsetFeatured : t.setFeatured}: ${tournament.name}`}
          className={`absolute top-3 right-3 z-10 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold backdrop-blur transition-colors disabled:opacity-60 ${
            featured
              ? 'bg-sun text-ink'
              : 'bg-black/35 text-white hover:bg-black/55 focus-visible:bg-black/55'
          }`}
        >
          <StarIcon className={`size-3.5 ${featured ? 'fill-current' : ''}`} aria-hidden />
          {featured ? t.featured : <span className="sr-only sm:not-sr-only">{t.setFeatured}</span>}
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <h2 className="font-display text-lg leading-tight tracking-[-0.01em]">
          <Link
            href={`/admin/tournaments/${tournament.id}`}
            className="after:absolute after:inset-0 focus-visible:outline-none"
          >
            <TournamentTitle name={tournament.name} />
          </Link>
        </h2>
        <dl className="text-muted-foreground flex flex-col gap-1.5 text-[13px]">
          <Meta icon={CalendarDaysIcon} label={t.fields.date}>
            {tournament.date ? formatEventDate(tournament.date, 'short') : t.noDate}
          </Meta>
          <Meta icon={MapPinIcon} label={t.fields.location}>
            {place}
          </Meta>
          <Meta icon={LayersIcon} label={t.tabs.divisions}>
            {t.divisionsCount(tournament._count.divisions)} ·{' '}
            {t.courtsCount(tournament._count.courts)}
          </Meta>
        </dl>
        <span className="text-brand-ink mt-auto inline-flex items-center gap-1 pt-1 text-sm font-semibold">
          {t.manage}
          <ArrowRightIcon
            className="size-4 transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </span>
      </div>
      {/* Keyboard focus ring for the whole card (the title link stretches over it). */}
      <span className="ring-ring pointer-events-none absolute inset-0 rounded-3xl group-has-[a:focus-visible]:ring-2" />
    </article>
  );
}

function Meta({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof CalendarDaysIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <dt className="sr-only">{label}</dt>
      <Icon className="size-4 shrink-0 opacity-70" aria-hidden />
      <dd className="truncate">{children}</dd>
    </div>
  );
}
