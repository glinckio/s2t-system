import type { PublicTournament } from '@s2t/shared';
import { ArrowDownIcon, ArrowRightIcon } from 'lucide-react';
import Link from 'next/link';
import { cn } from 'cn';
import { ThemeToggle } from '@/components/theme-toggle';
import { formatEventDate } from '@/lib/format';
import { messages } from '@/messages/pt-BR';
import { Wordmark } from './public-shell';

const t = messages.public;

/** "Torneio Teste Verão 2027" → ["Torneio Teste", "Verão 2027"] (second line accented). */
function splitName(name: string): [string, string] {
  const words = name.trim().split(/\s+/);
  if (words.length < 3) return [name, ''];
  const tail = /^\d+$/.test(words.at(-1)!) ? 2 : 1;
  return [words.slice(0, -tail).join(' '), words.slice(-tail).join(' ')];
}

/**
 * Pre-game home (registration open / closed / finished): the tournament banner (a real
 * photo uploaded by the organizer) framed edge to edge, simple navigation, the name in a
 * fine serif, and the event facts in one bar.
 */
export function ImmersiveHero({
  tournament,
  tv = false,
}: {
  tournament: PublicTournament;
  tv?: boolean;
}) {
  const [lead, accent] = splitName(tournament.name);
  const open = tournament.status === 'REGISTRATION_OPEN';
  const date = tournament.date ? formatEventDate(tournament.date) : null;
  const filled = tournament.divisions.reduce((sum, d) => sum + d.teams.length, 0);
  const max = tournament.divisions.reduce((sum, d) => sum + d.rules.maxTeams, 0);
  const photo = Boolean(tournament.bannerUrl);

  return (
    <section className="px-2 pt-2 sm:px-4 sm:pt-4">
      <div
        className={cn(
          'relative isolate mx-auto flex min-h-[calc(100svh-1rem)] max-w-[1440px] flex-col overflow-hidden rounded-[1.75rem] text-white sm:min-h-[calc(100svh-2rem)] sm:rounded-[2.25rem]',
          // No banner: plain team colour, nothing drawn.
          !photo && 'bg-[oklch(0.3_0.12_290)] dark:bg-[oklch(0.22_0.08_285)]',
        )}
      >
        {tournament.bannerUrl && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- uploaded banner photo */}
            <img
              src={tournament.bannerUrl}
              alt=""
              className="absolute inset-0 -z-10 size-full object-cover"
            />
            {/* Just enough shade for white text to read on any photo. */}
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-black/30 to-black/25" />
          </>
        )}

        {!tv && (
          <header className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-8 sm:pt-7 lg:px-12">
            <Link href="/" aria-label={messages.app.name} className="rounded-md">
              <Wordmark className="text-[1.65rem]" />
            </Link>
            <nav
              aria-label={messages.app.name}
              className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 rounded-full bg-white/15 p-1.5 ring-1 ring-white/25 backdrop-blur-md md:flex"
            >
              <span
                aria-current="page"
                className="rounded-full bg-white px-5 py-2 text-[13px] font-semibold text-[oklch(0.2_0.05_270)]"
              >
                {t.navHome}
              </span>
              <a
                href="#categorias"
                className="rounded-full px-4 py-2 text-[13px] font-medium text-white/80 hover:text-white"
              >
                {t.divisions}
              </a>
              <Link
                href="/privacy"
                className="rounded-full px-4 py-2 text-[13px] font-medium text-white/80 hover:text-white"
              >
                {t.navPrivacy}
              </Link>
            </nav>
            <ThemeToggle className="size-10 bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-md hover:bg-white/25 hover:text-white" />
          </header>
        )}

        <div className="mt-auto flex flex-col gap-8 px-5 pt-24 pb-5 sm:px-8 sm:pb-8 lg:px-12 lg:pb-12">
          <div className="flex max-w-3xl flex-col items-start">
            <p className="text-[11px] font-semibold tracking-[0.3em] text-white/80 uppercase">
              {open ? t.registrationOpen : messages.tournamentStatus[tournament.status]}
            </p>
            <h1 className="font-display mt-4 text-[3.4rem] leading-[0.92] tracking-[-0.02em] text-balance sm:text-7xl lg:text-[6.5rem]">
              {lead}
              {accent && (
                <>
                  {' '}
                  <span className="block text-[oklch(0.82_0.12_300)] italic">{accent}</span>
                </>
              )}
            </h1>
            {tournament.description && (
              <p className="mt-5 line-clamp-3 max-w-md text-[15px] leading-relaxed whitespace-pre-line text-white/85">
                {tournament.description}
              </p>
            )}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {open && (
                <Link
                  href="/register"
                  className="bg-brand text-brand-foreground inline-flex h-12 items-center gap-3 rounded-full px-6 text-sm font-semibold transition-transform hover:-translate-y-0.5"
                >
                  {t.register}
                  <ArrowRightIcon className="size-4" aria-hidden />
                </Link>
              )}
              <a
                href="#categorias"
                className="inline-flex h-12 items-center gap-2 rounded-full px-5 text-sm font-semibold ring-1 ring-white/40 hover:bg-white/10"
              >
                {t.seeDivisions}
                <ArrowDownIcon className="size-4" aria-hidden />
              </a>
            </div>
          </div>

          {/* Event facts: real data only. */}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-white/25 pt-5 lg:grid-cols-4">
            <Fact label={t.when} value={date ?? '—'} />
            <Fact label={t.where} value={tournament.location || '—'} />
            <Fact label={t.divisions} value={String(tournament.divisions.length)} />
            <Fact label={t.spotsLabel} value={max > 0 ? t.spots(filled, max) : '—'} />
          </dl>
        </div>
      </div>
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold tracking-[0.2em] text-white/60 uppercase">
        {label}
      </dt>
      <dd className="mt-1 text-sm font-medium break-words sm:text-base">{value}</dd>
    </div>
  );
}
