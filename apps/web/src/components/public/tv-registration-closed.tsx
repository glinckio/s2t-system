'use client';

import type { PublicTournament } from '@s2t/shared';
import { cn } from 'cn';
import { useEffect, useState } from 'react';
import { Logo, TournamentTitle } from '@/components/brand';
import { divisionLabel } from '@/lib/format';
import { messages } from '@/messages/pt-BR';
import { ImmersiveHero } from './immersive-hero';
import { TeamDisplay } from './team-display';

const t = messages.public;

/**
 * Venue screens between registration and the first game. The page cannot scroll there, so
 * the confirmed teams (below the poster on the website) get screens of their own: the
 * poster, then one screen per division, in a loop.
 */
export function TvRegistrationClosed({
  tournament,
  seconds,
}: {
  tournament: PublicTournament;
  seconds: number;
}) {
  const divisions = tournament.divisions.filter((d) => d.teams.length > 0);
  const steps = divisions.length + 1;
  const [step, setStep] = useState(0);
  const current = step % steps;

  // Lists need reading time: each screen stays twice the carousel time.
  useEffect(() => {
    if (steps < 2) return;
    const timer = setTimeout(() => setStep((s) => (s + 1) % steps), seconds * 2000);
    return () => clearTimeout(timer);
  }, [step, steps, seconds]);

  if (current === 0) {
    return (
      <main className="flex flex-1 flex-col">
        <ImmersiveHero tournament={tournament} tv />
      </main>
    );
  }

  const division = divisions[current - 1]!;
  const isDuo = division.modality === 'DUO';
  const wide = division.teams.length > 12;
  return (
    <main
      key={division.id}
      className="bg-paper flex h-svh flex-col gap-[3vh] overflow-hidden px-[3vw] py-[4vh]"
    >
      <header className="flex items-center justify-between gap-8">
        <div className="flex min-w-0 items-center gap-5">
          <Logo className="size-16" />
          <h1 className="poster-big text-[clamp(2rem,5vh,3.5rem)] whitespace-nowrap">
            <TournamentTitle name={tournament.name} />
          </h1>
        </div>
        <span className="poster-cond text-muted-foreground text-[clamp(1rem,2.4vh,1.6rem)] whitespace-nowrap">
          {t.registrationClosed} · {t.teamsCount(division.teams.length)}
        </span>
      </header>
      <div className="border-line flex flex-col gap-2 border-b-4 pb-[2vh]">
        <p className="poster-cond text-brand-ink text-[clamp(1rem,2.4vh,1.6rem)]">
          {t.teamsRegistered}
        </p>
        <h2 className="poster-big animate-poster-rise text-[clamp(3rem,9vh,6.5rem)]">
          {divisionLabel(division)}
        </h2>
      </div>
      <ol
        className={cn(
          'poster-stagger grid min-h-0 flex-1 auto-rows-min gap-x-[2.5vw] gap-y-[1.6vh]',
          wide ? 'grid-cols-4' : 'grid-cols-3',
        )}
      >
        {division.teams.map((team, i) => (
          <li
            key={team.id}
            className="border-foreground/10 flex min-w-0 items-center gap-4 border-b pb-[1.4vh]"
          >
            <span className="poster-big text-muted-foreground/70 w-12 shrink-0 text-[clamp(1.4rem,3.2vh,2.2rem)] tabular-nums">
              {String(i + 1).padStart(2, '0')}
            </span>
            <TeamDisplay
              team={team}
              isDuo={isDuo}
              size="lg"
              className="min-w-0 flex-1"
              nameClassName={cn(
                'poster-cond',
                wide ? 'text-[clamp(1.1rem,2.4vh,1.6rem)]' : 'text-[clamp(1.3rem,2.9vh,2rem)]',
              )}
            />
          </li>
        ))}
      </ol>
    </main>
  );
}
