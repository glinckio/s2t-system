import type { PublicTournament } from '@s2t/shared';
import {
  ArrowRightIcon,
  CalendarIcon,
  ChevronDownIcon,
  LayoutGridIcon,
  MapPinIcon,
  TicketIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from 'cn';
import { formatEventDate } from '@/lib/format';
import type { ConnectionState } from '@/lib/live/socket';
import { messages } from '@/messages/pt-BR';
import { Avatar } from './team-display';

const t = messages.public;

/** "Torneio Teste Verão 2027" → ["Torneio Teste", "Verão 2027"] (accent on the tail). */
function splitName(name: string): [string, string] {
  const words = name.trim().split(/\s+/);
  if (words.length < 3) return ['', name];
  const tail = /^\d+$/.test(words.at(-1)!) ? 2 : 1;
  return [words.slice(0, -tail).join(' '), words.slice(-tail).join(' ')];
}

function spotsOf(tournament: PublicTournament) {
  const filled = tournament.divisions.reduce((sum, d) => sum + d.teams.length, 0);
  const max = tournament.divisions.reduce((sum, d) => sum + d.rules.maxTeams, 0);
  return { filled, max };
}

/** Faces of the first registered players / crests (social proof on the floating card). */
function faces(tournament: PublicTournament) {
  const list: { id: string; name: string; url: string | null }[] = [];
  for (const division of tournament.divisions) {
    for (const team of division.teams) {
      if (division.modality === 'QUARTET') {
        list.push({ id: team.id, name: team.name, url: team.crestUrl });
      } else {
        const p = team.players[0]?.player;
        if (p) list.push({ id: p.id, name: p.name, url: p.photoUrl });
      }
      if (list.length >= 4) return list;
    }
  }
  return list;
}

/**
 * Pre-game home (registration open / closed / finished): full-bleed banner, big serif
 * headline, call to action and a frosted info bar — the tournament "poster".
 */
export function ImmersiveHero({
  tournament,
  connection,
  tv = false,
}: {
  tournament: PublicTournament;
  connection: ConnectionState;
  tv?: boolean;
}) {
  const [lead, accent] = splitName(tournament.name);
  const open = tournament.status === 'REGISTRATION_OPEN';
  const dates = tournament.date && formatEventDate(tournament.date, 'short');
  const { filled, max } = spotsOf(tournament);
  const people = faces(tournament);

  return (
    <section
      className={cn(
        'relative isolate mx-2 flex flex-col overflow-hidden rounded-[2rem] border sm:mx-3',
        // Slides under the public top bar so the photo starts at the top of the page.
        tv ? 'mt-3 min-h-[calc(100svh-1.5rem)]' : '-mt-14 min-h-[calc(100svh-1rem)] pt-16',
      )}
    >
      <HeroBackdrop bannerUrl={tournament.bannerUrl} />

      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-end gap-8 px-5 pt-10 pb-5 sm:px-8 sm:pb-8 lg:px-10">
        <div className="grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col items-start gap-6">
            <p className="eyebrow text-brand-ink">
              {open ? t.registrationOpen : messages.tournamentStatus[tournament.status]}
            </p>
            <h1 className="font-display text-[3.25rem] leading-[0.95] font-medium tracking-tight text-balance sm:text-7xl lg:text-8xl">
              {lead && <span className="block">{lead}</span>}{' '}
              <span className="text-brand-ink block italic">{accent}</span>
            </h1>
            {tournament.description && (
              <p className="text-muted-foreground line-clamp-4 max-w-xl text-base whitespace-pre-line sm:text-lg">
                {tournament.description}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              {open && (
                <Link
                  href="/register"
                  className="bg-foreground text-background group inline-flex h-14 items-center gap-3 rounded-full pr-2 pl-6 text-base font-semibold shadow-xl transition-transform hover:-translate-y-0.5"
                >
                  {t.register}
                  <span className="bg-brand text-brand-foreground flex size-10 items-center justify-center rounded-full transition-transform group-hover:translate-x-0.5">
                    <ArrowRightIcon className="size-5" aria-hidden />
                  </span>
                </Link>
              )}
              <a
                href="#categorias"
                className="glass inline-flex h-14 items-center gap-2 rounded-full px-6 text-base font-semibold"
              >
                {t.seeDivisions}
                <ChevronDownIcon className="size-4" aria-hidden />
              </a>
            </div>
          </div>

          {/* Floating card: how many teams are already in. */}
          <aside className="glass hidden flex-col gap-4 rounded-3xl p-5 shadow-2xl lg:flex">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground text-sm font-medium">{t.teamsRegistered}</span>
              <span
                className="text-muted-foreground flex items-center gap-1.5 text-xs"
                role="status"
              >
                <span
                  className={cn(
                    'size-2 rounded-full',
                    connection === 'online' ? 'bg-green-500' : 'bg-yellow-500',
                  )}
                  aria-hidden
                />
                {messages.connection[connection]}
              </span>
            </div>
            <div className="flex items-end justify-between gap-3">
              <span className="font-score text-6xl leading-none font-bold">{filled}</span>
              {people.length > 0 && (
                <span className="flex -space-x-2.5">
                  {people.map((p) => (
                    <Avatar key={p.id} name={p.name} url={p.url} size="md" />
                  ))}
                </span>
              )}
            </div>
            {max > 0 && (
              <div className="flex flex-col gap-1.5">
                <div className="bg-muted h-2 overflow-hidden rounded-full">
                  <div
                    className="bg-brand h-full rounded-full"
                    style={{ width: `${Math.min(100, Math.round((filled / max) * 100))}%` }}
                  />
                </div>
                <span className="text-muted-foreground text-xs">{t.spots(filled, max)}</span>
              </div>
            )}
          </aside>
        </div>

        {/* Frosted info bar (like a travel search bar). */}
        <dl className="glass grid grid-cols-2 gap-x-2 gap-y-4 rounded-3xl p-4 shadow-2xl sm:p-5 lg:grid-cols-4 lg:rounded-full lg:px-8">
          <InfoItem icon={<CalendarIcon />} label={t.when} value={dates || '—'} />
          <InfoItem icon={<MapPinIcon />} label={t.where} value={tournament.location || '—'} />
          <InfoItem
            icon={<LayoutGridIcon />}
            label={t.divisions}
            value={String(tournament.divisions.length)}
          />
          <InfoItem
            icon={<TicketIcon />}
            label={t.spotsLabel}
            value={max > 0 ? `${filled}/${max}` : '—'}
          />
        </dl>
      </div>
    </section>
  );
}

function InfoItem({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="bg-brand/15 text-brand-ink flex size-10 shrink-0 items-center justify-center rounded-full [&_svg]:size-4">
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-muted-foreground text-xs font-medium">{label}</dt>
        <dd className="text-sm leading-tight font-semibold break-words sm:truncate sm:text-base">
          {value}
        </dd>
      </div>
    </div>
  );
}

/** Uploaded banner washed into the page, or a drawn beach sunset when there is none. */
function HeroBackdrop({ bannerUrl }: { bannerUrl: string | null }) {
  if (bannerUrl) {
    return (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element -- uploaded banner */}
        <img src={bannerUrl} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
        <div className="from-background via-background/80 lg:via-background/40 absolute inset-0 -z-10 bg-gradient-to-t to-transparent" />
        <div className="from-background/90 via-background/50 absolute inset-0 -z-10 hidden bg-gradient-to-r to-transparent lg:block" />
      </>
    );
  }
  return (
    <div className="absolute inset-0 -z-10 overflow-hidden" aria-hidden>
      {/* Sky */}
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,oklch(0.82_0.08_240),oklch(0.88_0.09_60)_55%,oklch(0.86_0.12_45)_70%)] dark:bg-[linear-gradient(to_bottom,oklch(0.2_0.06_270),oklch(0.32_0.1_330)_55%,oklch(0.55_0.17_40)_72%)]" />
      {/* Sun */}
      <div className="absolute top-[9%] -right-10 size-44 rounded-full bg-[radial-gradient(circle,oklch(0.95_0.12_85),oklch(0.8_0.17_55)_60%,transparent_72%)] sm:top-[38%] sm:right-[12%] sm:size-80" />
      {/* Sea + sand */}
      <svg
        className="absolute inset-x-0 bottom-0 h-[45%] w-full"
        viewBox="0 0 1440 400"
        preserveAspectRatio="none"
      >
        <path
          d="M0 90 C 240 60 480 120 720 95 S 1200 60 1440 90 L1440 400 L0 400 Z"
          className="fill-[oklch(0.55_0.13_235)] dark:fill-[oklch(0.3_0.08_250)]"
        />
        <path
          d="M0 150 C 300 120 520 190 820 160 S 1260 130 1440 150 L1440 400 L0 400 Z"
          className="fill-[oklch(0.65_0.12_220)] dark:fill-[oklch(0.36_0.08_240)]"
          opacity="0.8"
        />
        <path
          d="M0 230 C 260 205 600 260 900 235 S 1300 215 1440 228 L1440 400 L0 400 Z"
          className="fill-[oklch(0.9_0.05_80)] dark:fill-[oklch(0.42_0.06_60)]"
        />
      </svg>
      <div className="from-background via-background/40 absolute inset-0 bg-gradient-to-t via-35% to-transparent to-60%" />
      <div className="from-background/50 absolute inset-0 hidden bg-gradient-to-r to-transparent to-60% lg:block" />
    </div>
  );
}
