import type { PublicDivision, PublicTournament } from '@s2t/shared';
import { TrophyIcon } from 'lucide-react';
import { cn } from 'cn';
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

/** Section title: kicker + serif headline. */
function SectionTitle({ kicker, title }: { kicker?: string; title: string }) {
  return (
    <div className="flex flex-col gap-2">
      {kicker && <p className="eyebrow text-brand-ink">{kicker}</p>}
      <h2 className="font-display text-4xl tracking-tight sm:text-5xl">{title}</h2>
    </div>
  );
}

/** REGISTRATION_OPEN: the divisions you can sign up for (CTA lives in the hero). */
export function RegistrationOpenView({ tournament }: { tournament: PublicTournament }) {
  return (
    <div className="flex flex-col gap-8">
      <SectionTitle kicker={messages.tournamentStatus.REGISTRATION_OPEN} title={t.divisions} />
      <DivisionsGrid tournament={tournament} showTeams={false} />
    </div>
  );
}

/** REGISTRATION_CLOSED: confirmed teams per division. */
export function RegistrationClosedView({ tournament }: { tournament: PublicTournament }) {
  return (
    <div className="flex flex-col gap-8">
      <SectionTitle kicker={t.divisions} title={t.teamsRegistered} />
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
    <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label={t.divisions}>
      {tournament.divisions.map((division) => {
        const filled = division.teams.length;
        const max = division.rules.maxTeams;
        const soldOut = filled >= max;
        return (
          <article key={division.id} className="surface flex flex-col gap-4 rounded-[1.5rem] p-6">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-display text-3xl leading-none">{divisionLabel(division)}</h3>
              <span
                className={cn(
                  'shrink-0 rounded-full px-3 py-1 text-xs font-semibold',
                  soldOut ? 'bg-live/10 text-live' : 'bg-brand/10 text-brand-ink',
                )}
              >
                {soldOut ? t.soldOut : t.spots(filled, max)}
              </span>
            </div>
            <p className="text-muted-foreground text-sm">{formatSummary(division)}</p>
            <div className="bg-muted h-1 overflow-hidden rounded-full" aria-hidden>
              <div
                className={cn('h-full rounded-full', soldOut ? 'bg-live' : 'bg-brand')}
                style={{ width: `${Math.min(100, Math.round((filled / max) * 100))}%` }}
              />
            </div>
            {showTeams && (
              <ul className="mt-1 flex flex-col gap-2">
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
        );
      })}
    </section>
  );
}

/** FINISHED: podium per division + final standings/bracket. */
export function FinishedView({ tournament }: { tournament: PublicTournament }) {
  return (
    <div className="flex flex-col gap-8">
      <SectionTitle kicker={messages.tournamentStatus.FINISHED} title={t.results} />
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
