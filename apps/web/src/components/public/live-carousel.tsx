'use client';

import type { PublicTournament } from '@s2t/shared';
import { cn } from 'cn';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { divisionLabel } from '@/lib/format';
import { buildSlides, type CarouselSlide } from '@/lib/public/live';
import { messages } from '@/messages/pt-BR';
import { LiveMatchCard, NextMatchRow } from './live-match-card';
import { DivisionStandings } from './standings';

const t = messages.public;

const DESKTOP_QUERY = '(min-width: 1024px)';
function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(DESKTOP_QUERY);
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    },
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => true,
  );
}

/**
 * Live view of the divisions being played. Desktop and TV rotate automatically every
 * `seconds`; phones get tabs (the visitor chooses, nothing moves under their finger).
 * Score updates never reset the timer: the active slide is tracked by division id.
 */
export function LiveCarousel({
  tournament,
  seconds,
  tv = false,
}: {
  tournament: PublicTournament;
  seconds: number;
  tv?: boolean;
}) {
  // TV: one upcoming match per court so the whole slide fits the screen without scrolling.
  const slides = useMemo(() => buildSlides(tournament, tv ? 1 : 2), [tournament, tv]);
  const isDesktop = useIsDesktop();
  const autoRotate = (tv || isDesktop) && slides.length > 1;
  const [activeId, setActiveId] = useState<string | null>(null);

  const index = Math.max(
    0,
    slides.findIndex((s) => s.division.id === activeId),
  );
  const active = slides[index];

  useEffect(() => {
    if (!autoRotate) return;
    const timer = setTimeout(() => {
      setActiveId(slides[(index + 1) % slides.length]!.division.id);
    }, seconds * 1000);
    return () => clearTimeout(timer);
    // Restart only when the slide changes (not on every score update).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRotate, index, seconds, slides.length]);

  if (!active) {
    return <p className="text-muted-foreground py-16 text-center">{t.waitingDivisions}</p>;
  }

  return (
    <section className="flex flex-col gap-4" aria-label={t.liveNow}>
      <div className="flex flex-col gap-2">
        <div
          role="tablist"
          aria-label={t.divisionTabs}
          className="flex [scrollbar-width:none] gap-2 overflow-x-auto pb-1"
        >
          {slides.map((slide, i) => (
            <button
              key={slide.division.id}
              role="tab"
              type="button"
              aria-selected={i === index}
              tabIndex={tv ? -1 : 0}
              onClick={() => setActiveId(slide.division.id)}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-full border px-4 py-1.5 font-semibold transition-colors',
                tv ? 'text-lg' : 'text-sm',
                i === index
                  ? 'bg-brand text-brand-foreground shadow-brand/60 border-transparent shadow-[0_6px_20px_-8px]'
                  : 'bg-card hover:bg-muted',
              )}
            >
              {divisionLabel(slide.division)}
              {slide.liveCount > 0 && <span className="bg-live size-2 rounded-full" aria-hidden />}
            </button>
          ))}
        </div>
        {autoRotate && (
          <div className="bg-muted h-1 overflow-hidden rounded-full" aria-hidden>
            <div
              key={`${active.division.id}-${index}`}
              className="bg-brand h-full origin-left"
              style={{ animation: `carousel-progress ${seconds}s linear forwards` }}
            />
          </div>
        )}
      </div>

      <Slide slide={active} tv={tv} />
    </section>
  );
}

function Slide({ slide, tv }: { slide: CarouselSlide; tv: boolean }) {
  const { division } = slide;
  return (
    <div className="grid gap-6 lg:grid-cols-[3fr_2fr]" role="tabpanel">
      <div className="flex flex-col gap-4">
        <h2
          className={cn(
            'font-score font-bold tracking-wide uppercase',
            tv ? 'text-3xl' : 'text-2xl',
          )}
        >
          {divisionLabel(division)}
        </h2>
        {slide.lanes.map((lane) => (
          <div key={lane.courtId ?? 'none'} className="flex flex-col gap-2">
            {lane.current ? (
              <LiveMatchCard
                match={lane.current}
                division={division}
                courtName={lane.courtName}
                tv={tv}
              />
            ) : (
              <p
                className={cn(
                  'font-score text-muted-foreground font-semibold tracking-widest uppercase',
                  tv ? 'text-xl' : 'text-sm',
                )}
              >
                {lane.courtName ?? t.noCourt}
              </p>
            )}
            {lane.next.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <p className="eyebrow text-muted-foreground mt-1">{t.next}</p>
                {lane.next.map((m) => (
                  <NextMatchRow key={m.id} match={m} division={division} tv={tv} />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <aside className="flex flex-col gap-3">
        <h2
          className={cn(
            'font-score font-bold tracking-wide uppercase',
            tv ? 'text-3xl' : 'text-2xl',
          )}
        >
          {division.matches.some((m) => m.stage !== 'GROUP') ? t.bracket : t.standings}
        </h2>
        <DivisionStandings division={division} tv={tv} />
      </aside>
    </div>
  );
}
