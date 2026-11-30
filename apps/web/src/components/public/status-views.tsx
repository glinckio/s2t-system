import type { PublicDivision, PublicTournament } from '@s2t/shared';
import { TrophyIcon } from 'lucide-react';
import Link from 'next/link';
import { cn } from 'cn';
import { buttonVariants } from '@/components/ui/button';
import { rulesSummary } from '@/lib/division-summary';
import { divisionLabel } from '@/lib/format';
import { podiumFor } from '@/lib/public/live';
import { messages } from '@/messages/pt-BR';
import { DivisionStandings } from './standings';
import { TeamDisplay } from './team-display';

const t = messages.public;

function formatSummary(division: PublicDivision): string {
  return rulesSummary(division.rules).join(' · ');
}

/** REGISTRATION_OPEN: what the tournament is + call to action. */
export function RegistrationOpenView({ tournament }: { tournament: PublicTournament }) {
  return (
    <div className="flex flex-col gap-8">
      <div className="glass flex flex-col items-start justify-between gap-5 rounded-[1.75rem] p-6 sm:flex-row sm:items-center sm:p-8">
        <div>
          <p className="font-display text-3xl font-medium tracking-tight italic sm:text-4xl">
            {t.registrationOpen}
          </p>
          {tournament.description && (
            <p className="text-muted-foreground mt-1 max-w-2xl whitespace-pre-line">
              {tournament.description}
            </p>
          )}
        </div>
        {/* Navigation: a real link styled as a button (announced as "link"). */}
        <Link
          href="/register"
          className={cn(buttonVariants({ size: 'lg' }), 'h-12 px-7 text-base')}
        >
          {t.register}
        </Link>
      </div>
      <DivisionsGrid tournament={tournament} showTeams={false} />
    </div>
  );
}

/** REGISTRATION_CLOSED: confirmed teams per division. */
export function RegistrationClosedView({ tournament }: { tournament: PublicTournament }) {
  return (
    <div className="flex flex-col gap-6">
      <h2 className="font-display text-3xl font-medium tracking-tight">{t.teamsRegistered}</h2>
      <DivisionsGrid tournament={tournament} showTeams />
    </div>
  );
}

function DivisionsGrid({
  tournament,
  showTeams,
}: {
  tournament: PublicTournament;
  showTeams: boolean;
}) {
  return (
    <section className="grid gap-4 md:grid-cols-2" aria-label={t.divisions}>
      {tournament.divisions.map((division) => (
        <article key={division.id} className="surface rounded-3xl p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-score text-2xl font-bold tracking-wide uppercase">
              {divisionLabel(division)}
            </h3>
            <span className="bg-secondary text-secondary-foreground shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold">
              {division.teams.length >= division.rules.maxTeams
                ? t.soldOut
                : t.spots(division.teams.length, division.rules.maxTeams)}
            </span>
          </div>
          <p className="text-muted-foreground mt-1 text-sm">{formatSummary(division)}</p>
          {showTeams && (
            <ul className="mt-4 flex flex-col gap-2">
              {division.teams.length === 0 && (
                <li className="text-muted-foreground text-sm">{t.noTeamsYet}</li>
              )}
              {division.teams.map((team) => (
                <li key={team.id}>
                  <TeamDisplay team={team} isDuo={division.modality === 'DUO'} size="md" />
                </li>
              ))}
            </ul>
          )}
        </article>
      ))}
    </section>
  );
}

/** FINISHED: podium per division + final standings/bracket. */
export function FinishedView({ tournament }: { tournament: PublicTournament }) {
  return (
    <div className="flex flex-col gap-8">
      <h2 className="font-display text-4xl font-medium tracking-tight">{t.results}</h2>
      {tournament.divisions.map((division) => {
        const podium = podiumFor(division);
        const team = (id: string | null) => division.teams.find((x) => x.id === id);
        const isDuo = division.modality === 'DUO';
        return (
          <section
            key={division.id}
            className="flex flex-col gap-4"
            aria-label={divisionLabel(division)}
          >
            <h3 className="font-score text-2xl font-bold tracking-wide uppercase">
              {divisionLabel(division)}
            </h3>
            {podium && (
              <div className="grid gap-3 sm:grid-cols-3">
                <PodiumCard label={t.champion} highlight>
                  <TeamDisplay team={team(podium.champion)} isDuo={isDuo} size="lg" stacked />
                </PodiumCard>
                {podium.runnerUp && (
                  <PodiumCard label={t.runnerUp}>
                    <TeamDisplay team={team(podium.runnerUp)} isDuo={isDuo} size="md" stacked />
                  </PodiumCard>
                )}
                {podium.third.length > 0 && (
                  <PodiumCard label={t.third}>
                    {podium.third.map((id) => (
                      <TeamDisplay key={id} team={team(id)} isDuo={isDuo} size="sm" stacked />
                    ))}
                  </PodiumCard>
                )}
              </div>
            )}
            <DivisionStandings division={division} />
          </section>
        );
      })}
    </div>
  );
}

function PodiumCard({
  label,
  highlight = false,
  children,
}: {
  label: string;
  highlight?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`flex flex-col items-center gap-3 rounded-3xl p-5 text-center ${
        highlight
          ? 'border-brand/50 bg-brand/10 shadow-brand/60 border shadow-[0_10px_40px_-15px]'
          : 'surface'
      }`}
    >
      <span className="font-score flex items-center gap-1.5 text-base font-bold tracking-widest uppercase">
        {highlight && <TrophyIcon className="text-brand-ink size-4" aria-hidden />}
        {label}
      </span>
      {children}
    </div>
  );
}
