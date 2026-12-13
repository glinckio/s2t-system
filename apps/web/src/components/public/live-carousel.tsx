'use client';

import type { PublicDivision, PublicTournament } from '@s2t/shared';
import { cn } from 'cn';
import { PauseIcon, PlayIcon, TrophyIcon } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { buildSlides, type CarouselSlide } from '@/lib/public/live';
import { messages } from '@/messages/pt-BR';
import { CourtCard } from './live-match-card';
import { DivisionStandings } from './standings';
import { DivisionPodium } from './status-views';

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

/** "Dupla Masc.", "Quarteto Misto" (tabs are narrow). */
function shortDivision(d: PublicDivision): string {
  const category = messages.category[d.category];
  return `${messages.modality[d.modality]} ${category.length > 5 ? `${category.slice(0, 4)}.` : category}`;
}

/** Groups slide one at a time when the division is still in its group stage. */
function slidingGroups(division: PublicDivision): number {
  const knockout = division.matches.some((m) => m.stage !== 'GROUP');
  return !knockout && division.groups.length > 1 ? division.groups.length : 1;
}

/** Round pause / resume button next to a row of tabs. */
function PauseButton({ paused, onToggle }: { paused: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={paused}
      aria-label={paused ? t.resumeRotation : t.pauseRotation}
      title={paused ? t.resumeRotation : t.pauseRotation}
      className="border-line bg-card hover:bg-muted inline-flex size-10 shrink-0 -skew-x-[10deg] items-center justify-center border-2 transition-colors [&_svg]:size-4"
    >
      {paused ? <PlayIcon aria-hidden /> : <PauseIcon aria-hidden />}
    </button>
  );
}

/** "4 jogos" next to each tab. */
const liveGames = (n: number) => (n === 1 ? '1 jogo' : `${n} jogos`);

/**
 * Live view of the divisions being played. Desktop and TV rotate on one clock: every
 * `seconds` the standings move to the next group, and after the last group the next
 * division comes in (so categories and groups always change at the same pace). Phones get
 * tabs only (nothing moves under the visitor's finger). Score updates never reset the
 * timer: the active slide is tracked by division id.
 */
export function LiveCarousel({
  tournament,
  seconds,
  tv = false,
  interactive = true,
  title,
  actions,
}: {
  tournament: PublicTournament;
  seconds: number;
  tv?: boolean;
  /** false on the venue screens: everything rotates on its own, no buttons to press. */
  interactive?: boolean;
  /** Left side of the header (logo, name, live badge). */
  title: ReactNode;
  /** Right side of the header (TV link on the web, clock on the TV). */
  actions?: ReactNode;
}) {
  // TV: one upcoming match per court so the whole slide fits the screen without scrolling.
  const slides = useMemo(() => buildSlides(tournament, tv ? 1 : 2), [tournament, tv]);
  const isDesktop = useIsDesktop();
  // Phones only rotate when nobody can touch them (never: phones are always interactive).
  const canRotate = tv || !interactive || isDesktop;
  const [paused, setPaused] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [groupStep, setGroupStep] = useState(0);

  const index = Math.max(
    0,
    slides.findIndex((s) => s.division.id === activeId),
  );
  const active = slides[index];
  const groupCount = active ? slidingGroups(active.division) : 1;
  const group = Math.min(groupStep, groupCount - 1);
  const ticking = canRotate && !paused && (slides.length > 1 || groupCount > 1);

  useEffect(() => {
    if (!ticking) return;
    const timer = setTimeout(() => {
      if (group < groupCount - 1) return setGroupStep(group + 1);
      setGroupStep(0);
      setActiveId(slides[(index + 1) % slides.length]!.division.id);
    }, seconds * 1000);
    return () => clearTimeout(timer);
    // Restart only when the slide or the group changes (not on every score update).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticking, index, group, groupCount, seconds, slides.length]);

  const tabList = (
    <div
      role="tablist"
      aria-label={t.divisionTabs}
      className={cn(
        'flex [scrollbar-width:none] overflow-x-auto',
        tv ? 'gap-2.5' : 'max-w-full shrink-0 gap-2 self-start p-0.5',
      )}
    >
      {slides.map((slide, i) => {
        const on = i === index;
        return (
          <button
            key={slide.division.id}
            role="tab"
            type="button"
            aria-selected={on}
            tabIndex={tv ? -1 : 0}
            onClick={() => {
              setActiveId(slide.division.id);
              setGroupStep(0);
            }}
            className={cn(
              'poster-cond relative inline-flex shrink-0 -skew-x-[10deg] items-center gap-2 overflow-hidden border-2 whitespace-nowrap transition-colors',
              tv ? 'h-[5vh] px-[1.2vw] text-[2.2vh]' : 'h-10 px-5 text-sm',
              on
                ? 'bg-brand border-brand text-white'
                : tv
                  ? 'text-muted-foreground border-border'
                  : 'border-line bg-card hover:bg-muted',
            )}
          >
            {shortDivision(slide.division)}
            {slide.podium && (
              <TrophyIcon
                aria-hidden
                className={cn('shrink-0', tv ? 'size-[2.2vh]' : 'size-3.5')}
              />
            )}
            {!tv && slide.liveCount > 0 && (
              <span className="font-score text-xs opacity-80">{liveGames(slide.liveCount)}</span>
            )}
            {on && ticking && !tv && (
              <span
                key={`${slide.division.id}-${index}-${group}`}
                aria-hidden
                className="absolute bottom-0 left-0 h-0.5 w-full origin-left bg-white/70"
                style={{
                  // The bar covers what is left of this division (its remaining groups).
                  animation: `carousel-progress ${seconds * (groupCount - group)}s linear forwards`,
                }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
  const tabs =
    interactive && canRotate && (slides.length > 1 || groupCount > 1) ? (
      <div className="flex max-w-full shrink-0 items-center gap-2 self-start">
        {tabList}
        <PauseButton paused={paused} onToggle={() => setPaused((p) => !p)} />
      </div>
    ) : (
      tabList
    );

  const body = active ? (
    <Slide
      key={active.division.id}
      slide={active}
      tv={tv}
      interactive={interactive}
      group={group}
      onGroup={setGroupStep}
      progress={ticking ? seconds : null}
    />
  ) : (
    <p className="text-muted-foreground py-16 text-center">{t.waitingDivisions}</p>
  );

  if (tv) {
    return (
      <>
        <header className="flex h-[8vh] shrink-0 items-center justify-between gap-[2vw]">
          {title}
          <div className="flex items-center gap-[2vw]">
            {slides.length > 0 && tabs}
            {actions}
          </div>
        </header>
        {body}
      </>
    );
  }
  return (
    <>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
        {title}
        {actions}
      </header>
      {slides.length > 0 && tabs}
      {body}
    </>
  );
}

function Slide({
  slide,
  tv,
  interactive,
  group,
  onGroup,
  progress,
}: {
  slide: CarouselSlide;
  tv: boolean;
  interactive: boolean;
  group: number;
  onGroup: (index: number) => void;
  /** Seconds per group while rotating (progress bar), null when paused / on phones. */
  progress: number | null;
}) {
  const { division } = slide;
  const many = slide.lanes.length > 2;
  const knockout = division.matches.some((m) => m.stage !== 'GROUP');
  return (
    <div
      role="tabpanel"
      className={cn(
        'grid min-h-0 flex-1 gap-4 lg:gap-[1.5vw]',
        tv
          ? // The bracket needs width for its columns; a group table does not.
            knockout
            ? 'grid-cols-[minmax(0,1fr)_40vw] gap-[1.5vw]'
            : 'grid-cols-[minmax(0,1fr)_29vw] gap-[1.5vw]'
          : 'lg:grid-cols-[minmax(0,1fr)_clamp(280px,26vw,420px)]',
      )}
    >
      <section
        aria-label={t.liveNow}
        className={cn(
          'grid min-h-0 gap-4',
          // TV: the cards fill the screen height; elsewhere they keep their own height.
          tv
            ? cn('gap-[1.6vh_1.2vw]', slide.lanes.length === 1 ? 'grid-cols-1' : 'grid-cols-2')
            : 'content-start items-start md:grid-cols-2 lg:gap-[1.6vh_1.2vw]',
          many ? 'lg:grid-rows-2' : 'lg:grid-rows-1',
          tv && (many ? 'grid-rows-2' : 'grid-rows-1'),
        )}
      >
        {slide.lanes.map((lane) => (
          <CourtCard
            key={lane.courtId ?? 'none'}
            lane={lane}
            division={division}
            tv={tv}
            density={many ? 'compact' : knockout && slide.lanes.length > 1 ? 'narrow' : 'regular'}
          />
        ))}
        {slide.lanes.length === 0 && <DivisionDone slide={slide} tv={tv} />}
      </section>
      <aside
        aria-label={t.standings}
        className={cn('flex min-h-0 flex-col overflow-hidden', tv ? 'gap-[1.4vh]' : 'gap-4')}
      >
        <h2 className={cn('poster-cond text-brand-ink px-1', tv ? 'text-[1.8vh]' : 'text-xs')}>
          {knockout ? t.bracket : t.standings}
        </h2>
        <StandingsSlider
          division={division}
          tv={tv}
          interactive={interactive}
          index={group}
          onSelect={onGroup}
          progress={progress}
        />
      </aside>
    </div>
  );
}

/** Left side of a division with nothing to play right now: its podium, or a short wait note. */
function DivisionDone({ slide, tv }: { slide: CarouselSlide; tv: boolean }) {
  const { division, podium } = slide;
  if (!podium) {
    return (
      <p
        className={cn(
          'border-line bg-card text-muted-foreground col-span-full self-start border-2 text-center',
          tv ? 'p-[4vh] text-[2.8vh]' : 'p-8 text-lg',
        )}
      >
        {t.waitingNextStage}
      </p>
    );
  }
  return (
    <div
      className={cn(
        'animate-poster-rise col-span-full flex min-h-0 flex-col',
        tv ? 'gap-[1.6vh]' : 'gap-4 self-start',
      )}
    >
      <h2 className={cn('poster-cond text-brand-ink', tv ? 'text-[1.8vh]' : 'text-sm')}>
        {t.finalResult}
      </h2>
      <DivisionPodium
        division={division}
        podium={podium}
        tv={tv}
        className={tv ? 'flex-1' : undefined}
      />
    </div>
  );
}

/**
 * Standings one group at a time, driven by the carousel clock, with group tabs to jump to
 * one. Brackets and single-group divisions are shown whole.
 */
function StandingsSlider({
  division,
  tv,
  interactive,
  index,
  onSelect,
  progress,
}: {
  division: PublicDivision;
  tv: boolean;
  interactive: boolean;
  index: number;
  onSelect: (index: number) => void;
  progress: number | null;
}) {
  const groups = division.groups;
  if (slidingGroups(division) < 2) return <DivisionStandings division={division} tv={tv} />;
  const group = groups[index] ?? groups[0]!;
  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div
        role="tablist"
        aria-label={t.groupTabs}
        className="flex [scrollbar-width:none] gap-1.5 overflow-x-auto p-0.5"
      >
        {groups.map((g, i) => {
          const on = g.groupId === group.groupId;
          return (
            <button
              key={g.groupId}
              type="button"
              role="tab"
              aria-selected={on}
              aria-label={t.groupLabel(g.name)}
              tabIndex={interactive ? 0 : -1}
              onClick={() => onSelect(i)}
              className={cn(
                'poster-cond relative inline-flex shrink-0 -skew-x-[10deg] items-center justify-center overflow-hidden border-2 transition-colors',
                tv ? 'h-[4.4vh] min-w-[5vh] px-[0.8vw] text-[2vh]' : 'h-9 min-w-10 px-3 text-sm',
                on ? 'bg-brand border-brand text-white' : 'border-line bg-card hover:bg-muted',
              )}
            >
              {g.name}
              {on && progress !== null && (
                <span
                  key={`${g.groupId}-${i}`}
                  aria-hidden
                  className="absolute bottom-0 left-0 h-0.5 w-full origin-left bg-white/70"
                  style={{ animation: `carousel-progress ${progress}s linear forwards` }}
                />
              )}
            </button>
          );
        })}
      </div>
      <div key={group.groupId} className="animate-poster-rise min-h-0 [animation-duration:0.5s]">
        <DivisionStandings division={division} tv={tv} only={group.groupId} />
      </div>
    </div>
  );
}
