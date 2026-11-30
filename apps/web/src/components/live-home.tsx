'use client';

import { cn } from 'cn';
import { useLiveFeatured } from '@/hooks/use-live-featured';
import { messages } from '@/messages/pt-BR';
import { LiveCarousel } from './public/live-carousel';
import { FinishedView, RegistrationClosedView, RegistrationOpenView } from './public/status-views';
import { TournamentHero } from './public/tournament-hero';

/**
 * Public home: the tournament chosen by the admin, rendered by status.
 * `tv` = big-screen layout (no interaction, larger type).
 */
export function LiveHome({ tv = false }: { tv?: boolean }) {
  const { tournament, display, isPending, isError, connection } = useLiveFeatured();

  if (isPending) return <Centered title={messages.home.loading} />;
  if (isError && !tournament) return <Centered title={messages.home.loadError} />;
  if (!tournament) {
    return (
      <Centered title={messages.home.comingSoon} subtitle={messages.home.comingSoonDescription} />
    );
  }

  const live = tournament.status === 'IN_PROGRESS';

  return (
    <main
      className={cn(
        'mx-auto flex w-full flex-1 flex-col',
        tv ? 'max-w-none gap-4 p-8' : 'max-w-7xl gap-6 p-4 sm:p-6 lg:p-8',
      )}
    >
      <TournamentHero tournament={tournament} connection={connection} compact={live} tv={tv} />
      {tournament.status === 'REGISTRATION_OPEN' && (
        <RegistrationOpenView tournament={tournament} />
      )}
      {tournament.status === 'REGISTRATION_CLOSED' && (
        <RegistrationClosedView tournament={tournament} />
      )}
      {live && <LiveCarousel tournament={tournament} seconds={display.carouselSeconds} tv={tv} />}
      {tournament.status === 'FINISHED' && <FinishedView tournament={tournament} />}
    </main>
  );
}

function Centered({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
      <h1 className="font-display text-5xl font-medium tracking-tight">{title}</h1>
      {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
    </main>
  );
}
