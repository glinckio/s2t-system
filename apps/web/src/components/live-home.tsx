'use client';

import { cn } from 'cn';
import Link from 'next/link';

import { Logo, TournamentTitle } from '@/components/brand';
import { ThemeToggle } from '@/components/theme-toggle';
import { useLiveFeatured } from '@/hooks/use-live-featured';
import { formatEventDate } from '@/lib/format';
import { messages } from '@/messages/pt-BR';
import { ImmersiveHero } from './public/immersive-hero';
import { LiveCarousel } from './public/live-carousel';
import { LiveBadge } from './public/live-match-card';
import { PublicTopBar } from './public/public-shell';
import { FinishedView, RegistrationClosedView } from './public/status-views';
import { TvRegistrationClosed } from './public/tv-registration-closed';
import { WinnerOverlay } from './public/winner-overlay';

const t = messages.public;

/**
 * Public home: the tournament chosen by the admin, rendered by status.
 * `tv` = the venue screens: same layout, without the controls nobody can use there.
 */
export function LiveHome({ tv = false }: { tv?: boolean }) {
  const live = useLiveFeatured();
  return (
    <>
      <LiveHomeContent tv={tv} {...live} />
      {/* Outside the status branches: a result still shows if the tournament closes. */}
      <WinnerOverlay tournament={live.tournament} interactive={!tv} />
    </>
  );
}

function LiveHomeContent({
  tv,
  tournament,
  display,
  isPending,
  isError,
}: Pick<ReturnType<typeof useLiveFeatured>, 'tournament' | 'display' | 'isPending' | 'isError'> & {
  tv: boolean;
}) {
  if (isPending) return <Centered tv={tv} title={messages.home.loading} />;
  if (isError && !tournament) return <Centered tv={tv} title={messages.home.loadError} />;
  if (!tournament) {
    return (
      <Centered
        tv={tv}
        title={messages.home.comingSoon}
        subtitle={messages.home.comingSoonDescription}
      />
    );
  }

  const live = tournament.status === 'IN_PROGRESS';
  const finished = tournament.status === 'FINISHED';
  // The venue screens cannot scroll: content that sits below the poster on the website
  // gets its own screens there (confirmed teams; results in the carousel).
  if (tv && tournament.status === 'REGISTRATION_CLOSED') {
    return <TvRegistrationClosed tournament={tournament} seconds={display.carouselSeconds} />;
  }

  if (!live && !(tv && finished)) {
    // Before and after the games: the tournament poster; once registration closes, the
    // confirmed teams (then the results) follow below it.
    const closed = tournament.status === 'REGISTRATION_CLOSED';
    return (
      <main className="flex flex-1 flex-col">
        <ImmersiveHero tournament={tournament} tv={tv} />
        {(closed || finished) && (
          <div className="bg-paper">
            <div className="mx-auto w-full max-w-[1360px] px-5 pt-16 pb-24 sm:px-10 sm:pt-24">
              {closed && <RegistrationClosedView tournament={tournament} />}
              {finished && <FinishedView tournament={tournament} />}
            </div>
          </div>
        )}
      </main>
    );
  }

  const title = (
    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
      <Link href="/" aria-label={messages.app.fullName} className="rounded-full">
        <Logo className={tv ? 'size-[6vh]' : 'size-11'} />
      </Link>
      <h1
        className={cn(
          'poster-big lg:whitespace-nowrap',
          tv ? 'text-[5vh] whitespace-nowrap' : 'text-[clamp(1.9rem,4.4vh,3rem)]',
        )}
      >
        <TournamentTitle name={tournament.name} />
      </h1>
      {live ? (
        <LiveBadge tv={tv} />
      ) : (
        <span
          className={cn(
            'bg-foreground text-background poster-cond inline-flex shrink-0 -skew-x-[10deg] items-center',
            tv ? 'h-[4.4vh] px-[1vw] text-[2.2vh]' : 'h-7 px-3 text-xs',
          )}
        >
          {messages.tournamentStatus.FINISHED}
        </span>
      )}
      {tournament.date && (
        <span
          className={cn(
            'poster-cond text-muted-foreground whitespace-nowrap',
            tv ? 'text-[1.8vh]' : 'text-xs',
          )}
        >
          {formatEventDate(tournament.date, 'short')}
        </span>
      )}
    </div>
  );

  const actions = tv ? null : (
    <div className="flex items-center gap-2">
      <Link
        href="/tv"
        className="poster-cond border-line bg-card hover:bg-muted inline-flex h-10 -skew-x-[10deg] items-center border-2 px-5 text-sm transition-colors"
      >
        {t.openTv}
      </Link>
      <ThemeToggle />
    </div>
  );

  return (
    <main
      className={cn(
        'bg-paper flex w-full flex-1 flex-col gap-4 p-4 sm:p-6 lg:h-svh lg:min-h-[640px] lg:gap-[1.6vh] lg:overflow-hidden lg:px-[2vw] lg:py-[2vh]',
      )}
    >
      <LiveCarousel
        tournament={tournament}
        seconds={display.carouselSeconds}
        tv={tv}
        interactive={!tv}
        title={title}
        actions={actions}
      />
    </main>
  );
}

function Centered({ title, subtitle, tv }: { title: string; subtitle?: string; tv: boolean }) {
  return (
    <>
      {!tv && <PublicTopBar />}
      <main className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="poster-big text-5xl">{title}</h1>
        {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
      </main>
    </>
  );
}
