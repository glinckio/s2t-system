import type { PublicDivision, PublicTournament } from '@s2t/shared';
import { TrophyIcon } from 'lucide-react';
import Link from 'next/link';
import { cn } from 'cn';
import { buttonVariants } from '@/components/ui/button';
import { divisionLabel } from '@/lib/format';
import { podiumFor } from '@/lib/public/live';
import { messages } from '@/messages/pt-BR';
import { DivisionStandings } from './standings';
import { TeamDisplay } from './team-display';

const t = messages.public;
const d = messages.admin.divisions;

function formatSummary(division: PublicDivision): string {
  const r = division.rules;
  const parts = [d.summary(r.groupStage.groupCount, r.groupStage.qualifiersPerGroup)];
  parts.push(`${messages.competition.groupStage}: ${d.bestOf[r.groupMatchRules.bestOf]}`);
  if (r.knockoutMatchRules) {
    parts.push(`${messages.competition.knockout}: ${d.bestOf[r.knockoutMatchRules.bestOf]}`);
  }
  return parts.join(' · ');
}

/** REGISTRATION_OPEN: what the tournament is + call to action. */
export function RegistrationOpenView({ tournament }: { tournament: PublicTournament }) {
  return (
    <div className="flex flex-col gap-8">
      <div className="bg-brand/10 border-brand/30 flex flex-col items-start justify-between gap-4 rounded-3xl border p-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-2xl font-bold">{t.registrationOpen}</p>
          {tournament.description && (
            <p className="text-muted-foreground mt-1 max-w-2xl whitespace-pre-line">
              {tournament.description}
            </p>
          )}
        </div>
        {/* Navigation: a real link styled as a button (announced as "link"). */}
        <Link
          href="/register"
          className={cn(
            buttonVariants({ size: 'lg' }),
            'bg-brand text-brand-foreground hover:bg-brand/90 h-12 px-6 text-base',
          )}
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
      <h2 className="text-2xl font-bold">{t.teamsRegistered}</h2>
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
        <article key={division.id} className="bg-card rounded-2xl border p-5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-lg font-bold">{divisionLabel(division)}</h3>
            <span className="text-muted-foreground text-sm">
              {t.teamsCount(division.teams.length)}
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
      <h2 className="text-2xl font-bold">{t.results}</h2>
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
            <h3 className="text-xl font-bold">{divisionLabel(division)}</h3>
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
      className={`flex flex-col items-center gap-3 rounded-2xl border p-5 text-center ${
        highlight ? 'bg-brand/10 border-brand/40' : 'bg-card'
      }`}
    >
      <span className="flex items-center gap-1.5 text-sm font-semibold uppercase">
        {highlight && <TrophyIcon className="text-brand size-4" aria-hidden />}
        {label}
      </span>
      {children}
    </div>
  );
}
