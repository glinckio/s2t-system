import type { PublicDivision, PublicTournament } from '@s2t/shared';
import { TrophyIcon } from 'lucide-react';
import { cn } from 'cn';
import { rulesSummary } from '@/lib/division-summary';
import { divisionLabel } from '@/lib/format';
import { type Podium, podiumFor } from '@/lib/public/live';
import { Reveal } from '@/components/reveal';
import { messages } from '@/messages/pt-BR';
import { DivisionStandings } from './standings';
import { TeamDisplay } from './team-display';

const t = messages.public;

/**
 * Section headline in the poster style: condensed kicker, black italic title with the
 * last word in purple, thick ink rule underneath.
 */
function SectionTitle({ title, kicker }: { title: string; kicker?: string }) {
  const [lead, ...rest] = title.split(' ');
  return (
    <div className="border-line flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b-4 pb-5">
      <div className="flex flex-col gap-3">
        {kicker && <p className="poster-cond text-brand-ink text-xs">{kicker}</p>}
        <h2 className="poster-big text-[clamp(3rem,9vw,6rem)]">
          <span className="animate-poster-rise block [animation-delay:120ms]">{lead}</span>
          {rest.length > 0 && (
            <>
              {' '}
              <span className="animate-poster-rise text-brand-ink block [animation-delay:240ms]">
                {rest.join(' ')}
              </span>
            </>
          )}
        </h2>
      </div>
    </div>
  );
}

/** REGISTRATION_CLOSED: confirmed teams per division, as numbered poster lists. */
export function RegistrationClosedView({ tournament }: { tournament: PublicTournament }) {
  const total = tournament.divisions.reduce((sum, d) => sum + d.teams.length, 0);
  return (
    <Reveal className="flex flex-col gap-10">
      <SectionTitle
        title={t.teamsRegistered}
        kicker={`${t.registrationClosed} · ${t.teamsCount(total)}`}
      />
      <section
        className="poster-stagger grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3"
        aria-label={t.teamsRegistered}
      >
        {tournament.divisions.map((division) => {
          const isDuo = division.modality === 'DUO';
          const size = isDuo ? 2 : 4;
          const filled = division.teams.length;
          const max = division.rules.maxTeams;
          return (
            <article key={division.id} className="border-line bg-card flex flex-col border-2">
              <header className="flex flex-col gap-3 p-5 pb-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="poster-cond text-muted-foreground text-[11px]">
                    {messages.modality[division.modality]} · {messages.register.athletesCount(size)}
                  </span>
                  <span
                    className={cn(
                      'poster-cond inline-flex h-6 items-center px-2 text-[10px]',
                      filled >= max ? 'bg-sun text-ink' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {t.teamsCount(filled)}
                  </span>
                </div>
                <h3 className="poster-big text-[2.5rem]">{messages.category[division.category]}</h3>
                <span className="flex items-center gap-3">
                  <span className="bg-foreground/10 h-1 flex-1" aria-hidden>
                    <span
                      className="bg-brand animate-poster-fill block h-full origin-left"
                      style={{ width: `${max > 0 ? Math.min(100, (filled / max) * 100) : 0}%` }}
                    />
                  </span>
                  <span className="text-xs tabular-nums">
                    {messages.register.teamsOf(filled, max)}
                  </span>
                </span>
                <p className="text-muted-foreground text-xs">
                  {rulesSummary(division.rules).join(' · ')}
                </p>
              </header>
              <ol className="border-line flex flex-col border-t-2">
                {division.teams.length === 0 && (
                  <li className="text-muted-foreground p-5 text-sm">{t.noTeamsYet}</li>
                )}
                {division.teams.map((team, i) => (
                  <li
                    key={team.id}
                    className="border-foreground/10 flex items-center gap-3 border-b px-5 py-2.5 last:border-b-0"
                  >
                    <span className="poster-big text-muted-foreground/70 w-7 shrink-0 text-lg tabular-nums">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <TeamDisplay
                      team={team}
                      isDuo={isDuo}
                      size="sm"
                      className="min-w-0 flex-1"
                      nameClassName="poster-cond text-[15px]"
                    />
                  </li>
                ))}
              </ol>
            </article>
          );
        })}
      </section>
    </Reveal>
  );
}

/** FINISHED: podium per division + final standings/bracket. */
export function FinishedView({ tournament }: { tournament: PublicTournament }) {
  return (
    <div className="flex flex-col gap-12">
      <SectionTitle title={t.results} />
      {tournament.divisions.map((division) => {
        const podium = podiumFor(division);
        return (
          <section
            key={division.id}
            className="flex flex-col gap-5"
            aria-label={divisionLabel(division)}
          >
            <h3 className="font-display text-2xl">
              {messages.modality[division.modality]}{' '}
              <span className="text-brand-ink italic">{messages.category[division.category]}</span>
            </h3>
            {podium && <DivisionPodium division={division} podium={podium} />}
            <DivisionStandings division={division} />
          </section>
        );
      })}
    </div>
  );
}

/** Champion, runner-up and 3rd place cards of one division (results page and live screens). */
export function DivisionPodium({
  division,
  podium,
  tv = false,
  className,
}: {
  division: PublicDivision;
  podium: Podium;
  /** Venue screens: bigger pictures and names, sized to the screen height. */
  tv?: boolean;
  className?: string;
}) {
  const team = (id: string | null) => division.teams.find((x) => x.id === id);
  const isDuo = division.modality === 'DUO';
  return (
    <div className={cn('grid gap-3 sm:grid-cols-3', tv && 'grid-cols-3 gap-[1vw]', className)}>
      <PodiumCard label={t.champion} highlight tv={tv}>
        <TeamDisplay
          team={team(podium.champion)}
          isDuo={isDuo}
          size={tv ? 'xl' : 'lg'}
          stacked
          nameClassName={tv ? 'poster-cond text-[3.6vh] leading-tight' : undefined}
          pictureClassName={tv ? 'size-[16vh] text-[4vh]' : undefined}
        />
      </PodiumCard>
      {podium.runnerUp && (
        <PodiumCard label={t.runnerUp} tv={tv}>
          <TeamDisplay
            team={team(podium.runnerUp)}
            isDuo={isDuo}
            size={tv ? 'lg' : 'md'}
            stacked
            nameClassName={tv ? 'poster-cond text-[3vh] leading-tight' : undefined}
            pictureClassName={tv ? 'size-[12vh] text-[3vh]' : undefined}
          />
        </PodiumCard>
      )}
      {podium.third.length > 0 && (
        <PodiumCard label={t.third} tv={tv}>
          {podium.third.map((id) => (
            <TeamDisplay
              key={id}
              team={team(id)}
              isDuo={isDuo}
              size={tv ? 'md' : 'sm'}
              stacked
              nameClassName={tv ? 'poster-cond text-[2.4vh] leading-tight' : undefined}
              pictureClassName={tv ? 'size-[8vh] text-[2.2vh]' : undefined}
            />
          ))}
        </PodiumCard>
      )}
    </div>
  );
}

function PodiumCard({
  label,
  highlight = false,
  tv = false,
  children,
}: {
  label: string;
  highlight?: boolean;
  tv?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center rounded-3xl text-center',
        tv ? 'justify-center gap-[2vh] p-[3vh]' : 'gap-3 p-6',
        highlight ? 'bg-brand text-white' : 'surface',
      )}
    >
      <span
        className={cn(
          'eyebrow flex items-center gap-1.5',
          tv && 'text-[2vh]',
          highlight ? 'text-white/85' : 'text-muted-foreground',
        )}
      >
        {highlight && <TrophyIcon className={tv ? 'size-[2.4vh]' : 'size-4'} aria-hidden />}
        {label}
      </span>
      {children}
    </div>
  );
}
