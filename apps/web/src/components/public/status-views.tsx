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
      <h2 className="font-display text-4xl font-medium tracking-tight sm:text-5xl">{title}</h2>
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

/** Per-category art: sunset for women, ocean for men, lagoon for mixed. */
const ART: Record<PublicDivision['category'], string> = {
  FEMALE:
    'bg-[linear-gradient(135deg,oklch(0.78_0.15_40),oklch(0.62_0.2_10)_55%,oklch(0.42_0.14_330))]',
  MALE: 'bg-[linear-gradient(135deg,oklch(0.75_0.12_220),oklch(0.5_0.16_250)_55%,oklch(0.3_0.1_265))]',
  MIXED:
    'bg-[linear-gradient(135deg,oklch(0.85_0.14_90),oklch(0.65_0.13_170)_55%,oklch(0.4_0.1_220))]',
};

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
          <article key={division.id} className="surface flex flex-col gap-4 rounded-[1.75rem] p-3">
            <div
              className={cn(
                'relative isolate flex h-40 flex-col justify-between overflow-hidden rounded-[1.25rem] p-4 text-white',
                ART[division.category],
              )}
            >
              {/* Big modality word as a watermark (decorative). */}
              <span
                className="font-score absolute -top-5 -right-2 -z-10 text-8xl font-extrabold tracking-tight uppercase opacity-20"
                aria-hidden
              >
                {messages.modality[division.modality]}
              </span>
              <span className="relative self-start rounded-full bg-white/20 px-3 py-1 text-xs font-semibold backdrop-blur-md">
                {soldOut ? t.soldOut : t.spots(filled, max)}
              </span>
              <h3 className="font-score text-3xl leading-none font-bold tracking-wide uppercase drop-shadow">
                {divisionLabel(division)}
              </h3>
            </div>
            <div className="flex flex-col gap-3 px-2 pb-2">
              <p className="text-muted-foreground text-sm">{formatSummary(division)}</p>
              <div className="bg-muted h-1.5 overflow-hidden rounded-full" aria-hidden>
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
            </div>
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
