'use client';

import { cn } from 'cn';
import { useLiveFeatured } from '@/hooks/use-live-featured';
import { messages } from '@/messages/pt-BR';
import { LiveCarousel } from './public/live-carousel';
import { ImmersiveHero } from './public/immersive-hero';
import { PublicTopBar } from './public/public-shell';
import { FinishedView, RegistrationClosedView, RegistrationOpenView } from './public/status-views';
import { TournamentHero } from './public/tournament-hero';

/**
 * Public home: the tournament chosen by the admin, rendered by status.
 * `tv` = big-screen layout (no interaction, larger type).
 */
export function LiveHome({ tv = false }: { tv?: boolean }) {
  const { tournament, display, isPending, isError, connection } = useLiveFeatured();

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

  if (!live) {
    // Before and after the games: the tournament "poster", then its divisions / results.
    return (
      <main className="flex flex-1 flex-col">
        <ImmersiveHero tournament={tournament} tv={tv} />
        <div
          id="categorias"
          className="mx-auto flex w-full max-w-7xl scroll-mt-4 flex-col gap-6 px-4 py-12 sm:px-6 sm:py-16 lg:px-8"
        >
          {tournament.status === 'REGISTRATION_OPEN' && (
            <RegistrationOpenView tournament={tournament} />
          )}
          {tournament.status === 'REGISTRATION_CLOSED' && (
            <RegistrationClosedView tournament={tournament} />
          )}
          {tournament.status === 'FINISHED' && <FinishedView tournament={tournament} />}
        </div>
      </main>
    );
  }

  return (
    <>
      {!tv && <PublicTopBar />}
      <main
        className={cn(
          'mx-auto flex w-full flex-1 flex-col',
          tv ? 'max-w-none gap-4 p-8' : 'max-w-7xl gap-6 p-4 sm:p-6 lg:p-8',
        )}
      >
        <TournamentHero tournament={tournament} connection={connection} compact tv={tv} />
        <LiveCarousel tournament={tournament} seconds={display.carouselSeconds} tv={tv} />
      </main>
    </>
  );
}

function Centered({ title, subtitle, tv }: { title: string; subtitle?: string; tv: boolean }) {
  return (
    <>
      {!tv && <PublicTopBar />}
      <main className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
        <h1 className="font-display text-5xl tracking-tight">{title}</h1>
        {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
      </main>
    </>
  );
}
