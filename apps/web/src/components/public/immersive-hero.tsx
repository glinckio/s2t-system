'use client';

import { acceptsRegistrations } from '@s2t/domain';
import type { PublicDivision, PublicTournament } from '@s2t/shared';
import { ArrowUpRightIcon, FileDownIcon, MapPinIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { BrandLockup, Logo, splitTournamentName } from '@/components/brand';
import { ThemeToggle } from '@/components/theme-toggle';
import { divisionLabel, formatMoney, TIME_ZONE } from '@/lib/format';
import { venueAddress, venueLabel } from '@/lib/postal-code';
import { messages } from '@/messages/pt-BR';
import { TournamentDeadlines } from './tournament-deadlines';

const t = messages.public;

export const mapsUrl = (location: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;

/** Totals used by the hero and the divisions list. */
export function spotsOf(tournament: { divisions: PublicDivision[] }) {
  const filled = tournament.divisions.reduce((sum, d) => sum + d.teams.length, 0);
  const max = tournament.divisions.reduce((sum, d) => sum + d.rules.maxTeams, 0);
  return { filled, max, left: Math.max(0, max - filled) };
}

/** How long each category banner stays on the home poster. */
const SLIDE_MS = 6000;

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' });
const todayInBrazil = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE });

/** "2027-01-17T00:00:00.000Z" → "Sábado · 17.01.2027". */
export function posterDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-');
  const day = weekday.format(new Date(iso));
  return `${day[0]!.toUpperCase()}${day.slice(1)} · ${d}.${m}.${y}`;
}

/** Whole days from today (Brazil) to the tournament day; negative once it is over. */
export function daysUntil(iso: string) {
  const today = todayInBrazil.format(new Date());
  return Math.round((Date.parse(iso.slice(0, 10)) - Date.parse(today)) / 86_400_000);
}

/**
 * Pre-game home (registration open / closed / finished), drawn as a light event poster:
 * the name in black condensed italics on the left with the sign-up call and the map link,
 * a carousel of the categories' banners on the right with the category's spots and entry
 * fee on a frosted card. Each category has its own banner; the poster rotates through them.
 */
export function ImmersiveHero({
  tournament,
  tv = false,
}: {
  tournament: PublicTournament;
  tv?: boolean;
}) {
  const deadline = tournament.registrationDeadline
    ? new Date(tournament.registrationDeadline)
    : null;
  // Past the deadline the form refuses entries, even before the admin closes them by hand.
  const open = acceptsRegistrations(tournament.status, deadline);
  const statusLabel = open
    ? t.registrationOpen
    : tournament.status === 'REGISTRATION_OPEN'
      ? t.registrationClosed
      : messages.tournamentStatus[tournament.status];
  const venue = venueLabel(tournament);
  // Venue screens cannot open files: the rulebook button is for the website only.
  const rulebook = tv ? null : tournament.rulebookUrl;
  const slides = tournament.divisions.filter((d) => d.bannerUrl);
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const active = slides.length > 0 ? slides[slide % slides.length] : undefined;
  // Spots follow the category on screen (the whole tournament when there is no banner).
  const { filled, max } = spotsOf(active ? { divisions: [active] } : tournament);
  const next = () => setSlide((i) => (i + 1) % Math.max(1, slides.length));
  const fee = active?.entryFeeCents ?? null;
  const pct = max > 0 ? Math.min(100, (filled / max) * 100) : 0;
  const days =
    tournament.date && tournament.status !== 'FINISHED' ? daysUntil(tournament.date) : null;
  const sideline = [tournament.date && posterDate(tournament.date), venue]
    .filter(Boolean)
    .join(' · ');

  const [lead, accent] = splitTournamentName(tournament.name);
  const [first, ...rest] = (accent ? lead : tournament.name).split(/\s+/);
  const lines = [first, rest.join(' ')].filter(Boolean);

  return (
    <section className="poster-bg-crest p-2 sm:p-4">
      <div className="relative isolate flex flex-col gap-6 lg:block lg:min-h-[max(780px,calc(100svh-2rem))]">
        {/* Photo: under the content on phones, right column (44%) from lg up. */}
        <div
          role="region"
          aria-roledescription="carousel"
          aria-label={t.bannersLabel}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
          className="animate-poster-wipe bg-brand relative order-last h-[62svh] min-h-[440px] overflow-hidden rounded-[1.5rem] lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[44.5%] lg:rounded-[2rem]"
        >
          {active ? (
            <>
              {slides.map((d) => (
                // eslint-disable-next-line @next/next/no-img-element -- uploaded banner photo
                <img
                  key={d.id}
                  src={d.bannerUrl!}
                  alt={d === active ? t.bannerOf(divisionLabel(d)) : ''}
                  aria-hidden={d !== active}
                  className={`absolute inset-0 size-full object-cover transition-opacity duration-1000 ease-out ${
                    d === active ? 'animate-poster-photo opacity-100' : 'opacity-0'
                  }`}
                />
              ))}
              <div
                className="absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-black/40 to-transparent"
                aria-hidden
              />
              <div className="animate-poster-rise absolute inset-x-3 top-3 z-10 flex items-start justify-between gap-3 [animation-delay:600ms] sm:inset-x-5 sm:top-5">
                <p
                  key={active.id}
                  className="animate-poster-slide poster-cond inline-flex h-9 -skew-x-[10deg] items-center bg-white/90 px-4 text-[15px] text-[#111827] backdrop-blur-[16px]"
                >
                  <span className="skew-x-[10deg]">{divisionLabel(active)}</span>
                </p>
                {slides.length > 1 && (
                  <div className="flex gap-1.5 pt-3.5">
                    {slides.map((d, i) => (
                      <button
                        key={d.id}
                        type="button"
                        aria-label={t.showBanner(divisionLabel(d))}
                        aria-current={d === active}
                        onClick={() => setSlide(i)}
                        className="relative h-1.5 w-7 overflow-hidden rounded-full bg-white/40 outline-offset-4 sm:w-10"
                      >
                        {d === active && (
                          <span
                            key={`${d.id}-${slide}`}
                            className="absolute inset-0 origin-left bg-white"
                            style={{
                              animation: `carousel-progress ${SLIDE_MS}ms linear both`,
                              animationPlayState: paused && !tv ? 'paused' : 'running',
                            }}
                            onAnimationEnd={next}
                          />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div
              role="img"
              aria-label={t.noBanner}
              className="absolute inset-0 flex items-center justify-center"
            >
              <Logo className="size-40 opacity-90 ring-8 ring-white/10 sm:size-52" />
            </div>
          )}
          <div
            className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/35 to-transparent"
            aria-hidden
          />

          {/* Spots and fee only matter before the games. */}
          {tournament.status !== 'FINISHED' && (
            <dl
              className={`animate-poster-rise absolute inset-x-3 bottom-3 grid rounded-[1.25rem] bg-white/90 text-[#111827] backdrop-blur-[16px] [animation-delay:700ms] sm:inset-x-5 sm:bottom-5 ${
                fee !== null ? 'grid-cols-2' : 'grid-cols-1'
              }`}
            >
              <div className="flex flex-col gap-1 px-[18px] py-4">
                <dt className="poster-cond text-[11px] text-[#4b5563]">
                  {t.spotsLabel}
                  {active && <span className="sr-only"> · {divisionLabel(active)}</span>}
                </dt>
                <dd className="flex flex-col gap-1.5">
                  <span className="poster-big text-4xl tabular-nums">
                    {filled}
                    <span className="text-lg text-[#4b5563]">/{max}</span>
                    <span className="sr-only">{t.spots(filled, max)}</span>
                  </span>
                  <span className="block h-[5px] bg-[#e5e7eb]" aria-hidden>
                    <span
                      className="animate-poster-fill block h-full origin-left bg-[#6d2ec0]"
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                </dd>
              </div>
              {active && fee !== null && (
                <div className="flex flex-col gap-1 border-l border-[#e5e7eb] px-[18px] py-4">
                  <dt className="poster-cond text-[11px] text-[#4b5563]">{t.entryFeeLabel}</dt>
                  <dd className="flex flex-col">
                    <span key={active.id} className="poster-big text-4xl tabular-nums">
                      {formatMoney(fee)}
                    </span>
                    <span className="poster-cond text-[13px] text-[#6d2ec0]">
                      {t.entryFeePer(active.modality)}
                    </span>
                  </dd>
                </div>
              )}
            </dl>
          )}
        </div>

        {/* Date and place along the left edge (horizontal above the name on phones). */}
        {sideline && (
          <p
            aria-hidden
            className="poster-cond text-muted-foreground absolute top-1/2 left-1.5 hidden -translate-y-1/2 rotate-180 text-[13px] tracking-[0.14em] [writing-mode:vertical-rl] lg:block"
          >
            {sideline}
          </p>
        )}

        {/* Header stays in the left column so the theme toggle never sits on the photo. */}
        <header className="animate-poster-rise relative z-20 flex items-center justify-between gap-4 px-3 pt-3 lg:mr-[44.5%] lg:pt-[18px] lg:pr-8 lg:pl-12">
          <Link href="/" aria-label={messages.app.fullName} className="rounded-full">
            <BrandLockup size="lg" />
          </Link>
          {!tv && <ThemeToggle className="lg:size-10" />}
        </header>

        <div className="relative z-10 flex flex-col gap-[18px] px-3 lg:max-w-[57%] lg:pt-14 lg:pb-16 lg:pl-12">
          {sideline && (
            <p className="poster-cond text-muted-foreground text-[13px] tracking-[0.14em] lg:hidden">
              {sideline}
            </p>
          )}
          {/* Where the tournament stands: the first thing people need to know. */}
          <p
            className={`animate-poster-rise poster-cond inline-flex h-11 -skew-x-[10deg] items-center self-start px-5 text-lg shadow-lg sm:h-12 sm:text-xl ${
              open
                ? 'bg-brand text-brand-foreground shadow-brand/30'
                : 'bg-foreground text-background shadow-black/10'
            }`}
          >
            <span className="inline-flex skew-x-[10deg] items-center gap-2.5">
              {open && (
                <span className="relative flex size-2.5" aria-hidden>
                  <span className="bg-sun absolute inset-0 rounded-full opacity-75 motion-safe:animate-ping" />
                  <span className="bg-sun relative size-2.5 rounded-full" />
                </span>
              )}
              {statusLabel}
            </span>
          </p>

          <h1 className="poster-big text-[clamp(3rem,18vw,6.5rem)] sm:text-[clamp(3rem,13vw,7.5rem)] lg:text-[min(10.4vw,150px,17svh)]">
            {lines.map((line, i) => (
              <span
                key={line}
                className="animate-poster-slide block"
                style={{ animationDelay: `${120 * (i + 1)}ms`, paddingLeft: i ? '0.6em' : 0 }}
              >
                {line}
              </span>
            ))}
            {accent && (
              <>
                {' '}
                <span
                  className="animate-poster-slide text-brand-ink block lg:whitespace-nowrap"
                  style={{ animationDelay: `${120 * (lines.length + 1)}ms` }}
                >
                  {accent}
                </span>
              </>
            )}
          </h1>

          <div className="animate-poster-rise flex flex-wrap items-center gap-x-[18px] gap-y-3 pt-1.5 [animation-delay:500ms]">
            {days !== null && days >= 0 && (
              <span className="bg-foreground text-background inline-flex -skew-x-[10deg] px-4 py-2">
                <span className="inline-flex skew-x-[10deg] items-baseline gap-1.5 tabular-nums">
                  {days === 0 ? (
                    <span className="poster-big text-[34px]">{t.today}</span>
                  ) : (
                    <>
                      <span className="poster-cond text-warning text-xs">{t.countdownLead}</span>
                      <span className="poster-big text-[34px]">{days}</span>
                      <span className="poster-cond text-xs opacity-70">{t.daysWord(days)}</span>
                    </>
                  )}
                </span>
              </span>
            )}
            <span className="font-marker text-brand-ink -rotate-[4deg] text-[30px] leading-none">
              {t.tagline}
            </span>
          </div>

          {tournament.divisions.length > 0 && (
            <ul className="animate-poster-rise flex max-w-[560px] flex-wrap gap-2 [animation-delay:700ms]">
              {tournament.divisions.map((d) => {
                const index = slides.indexOf(d);
                const chip = `poster-cond border-foreground inline-flex h-8 items-center border-2 px-3.5 text-sm transition-colors ${
                  d === active ? 'bg-foreground text-background' : ''
                }`;
                return (
                  <li key={d.id}>
                    {index >= 0 && slides.length > 1 ? (
                      <button
                        type="button"
                        aria-pressed={d === active}
                        onClick={() => setSlide(index)}
                        className={`${chip} ${d === active ? '' : 'hover:bg-foreground/10'}`}
                      >
                        {divisionLabel(d)}
                      </button>
                    ) : (
                      <span className={chip}>{divisionLabel(d)}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {(open || venue || rulebook) && (
            <div className="animate-poster-rise mt-1 flex flex-wrap items-center gap-x-6 gap-y-4 [animation-delay:900ms]">
              {open && (
                <Link
                  href="/register"
                  className="poster-cond bg-brand text-brand-foreground hover:bg-brand/90 inline-flex h-[60px] -skew-x-[10deg] items-center px-[30px] text-[19px] transition-colors"
                >
                  <span className="inline-flex skew-x-[10deg] items-center gap-3">
                    {t.register}
                    <ArrowUpRightIcon className="size-5" strokeWidth={2.5} aria-hidden />
                  </span>
                </Link>
              )}
              {venue && (
                <a
                  href={mapsUrl(venueAddress(tournament) ?? '')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center gap-3 rounded-lg outline-offset-4"
                >
                  <span className="bg-foreground text-background group-hover:bg-brand group-hover:text-brand-foreground flex size-11 shrink-0 -skew-x-[10deg] items-center justify-center transition-colors">
                    <MapPinIcon className="size-5 skew-x-[10deg]" aria-hidden />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="poster-cond text-brand-ink inline-flex items-center gap-1 text-xs">
                      {t.openMapShort}
                      <ArrowUpRightIcon
                        className="size-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        aria-hidden
                      />
                    </span>
                    <span className="poster-cond line-clamp-1 max-w-[280px] text-lg leading-tight decoration-2 underline-offset-4 group-hover:underline">
                      {venue}
                    </span>
                  </span>
                </a>
              )}
              {rulebook && (
                <a
                  href={rulebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center gap-3 rounded-lg outline-offset-4"
                >
                  <span className="border-foreground group-hover:bg-foreground group-hover:text-background flex size-11 shrink-0 -skew-x-[10deg] items-center justify-center border-2 transition-colors">
                    <FileDownIcon className="size-5 skew-x-[10deg]" aria-hidden />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="poster-cond text-brand-ink text-xs">{t.rulebookPdf}</span>
                    <span className="poster-cond text-lg leading-tight decoration-2 underline-offset-4 group-hover:underline">
                      {t.downloadRulebook}
                    </span>
                  </span>
                </a>
              )}
            </div>
          )}

          <TournamentDeadlines
            tournament={tournament}
            className="animate-poster-rise mt-2 [animation-delay:1000ms]"
          />
        </div>
      </div>
    </section>
  );
}
