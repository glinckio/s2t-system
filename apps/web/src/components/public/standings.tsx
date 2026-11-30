import type { LiveGroup, LiveMatch, PublicDivision } from '@s2t/shared';
import { cn } from 'cn';
import { matchPhaseLabel } from '@/lib/format';
import { qualifiedTeams } from '@/lib/public/live';
import { messages } from '@/messages/pt-BR';
import { TeamDisplay } from './team-display';

const t = messages.public;

function teamOf(division: PublicDivision, id: string | null) {
  return id ? division.teams.find((team) => team.id === id) : undefined;
}

/** Group table: qualifying places get a purple rank chip. */
export function GroupTable({
  group,
  division,
  qualified,
  tv = false,
}: {
  group: LiveGroup;
  division: PublicDivision;
  /** Teams inside the qualifying places of the overall table (highlighted). */
  qualified: Set<string>;
  tv?: boolean;
}) {
  const isDuo = division.modality === 'DUO';
  return (
    <section
      className={cn(
        'bg-card border-line flex min-h-0 flex-col overflow-hidden border-2',
        tv ? 'gap-1.5 px-[30px] py-[26px]' : 'px-5 py-4',
      )}
    >
      <h3 className={cn(tv ? 'font-display mb-1.5 text-[27px]' : 'poster-big mb-3 text-[2rem]')}>
        {t.group} <span className="text-brand-ink">{group.name}</span>
      </h3>
      <table className={cn('w-full border-collapse', tv ? 'text-[28px]' : 'text-[15px]')}>
        <thead
          className={cn(
            'text-muted-foreground',
            tv ? 'text-lg tracking-[0.08em] uppercase' : 'poster-cond text-[11px]',
          )}
        >
          <tr>
            <th scope="col" className={cn('py-1.5 text-left font-medium', tv ? 'w-10' : 'w-8')}>
              #
            </th>
            <th scope="col" className="py-1.5 text-left font-medium">
              {t.teamCol}
            </th>
            {!tv && (
              <th scope="col" className="w-8 py-1.5 text-right font-medium">
                {t.playedCol}
              </th>
            )}
            <th scope="col" className={cn('py-1.5 text-right font-medium', tv ? 'w-11' : 'w-8')}>
              {t.winsCol}
            </th>
            <th
              scope="col"
              className={cn('py-1.5 text-right font-medium', tv ? 'w-[120px]' : 'w-16')}
            >
              {t.pointsCol}
            </th>
          </tr>
        </thead>
        <tbody className="font-score">
          {group.rows.map((row) => {
            const top = qualified.has(row.teamId);
            return (
              <tr key={row.teamId} className={cn('border-t', tv && 'h-16')}>
                <td className="py-2">
                  {tv ? (
                    <span className={cn('font-bold', top ? 'text-[#b794f0]' : 'text-[#6b7280]')}>
                      {row.rank}
                    </span>
                  ) : (
                    <span
                      className={cn(
                        'poster-cond inline-flex size-6 items-center justify-center text-xs',
                        top ? 'bg-brand text-white' : 'text-muted-foreground',
                      )}
                    >
                      {row.rank}
                    </span>
                  )}
                </td>
                <td className={cn('max-w-0 py-2', tv ? 'font-semibold' : 'font-medium')}>
                  {tv ? (
                    <span className="block truncate">{teamName(division, row.teamId, isDuo)}</span>
                  ) : (
                    <TeamDisplay
                      team={teamOf(division, row.teamId)}
                      isDuo={isDuo}
                      size="sm"
                      nameClassName="poster-cond text-sm"
                    />
                  )}
                </td>
                {!tv && <td className="text-muted-foreground py-2 text-right">{row.played}</td>}
                <td className={cn('py-2 text-right', tv ? 'font-bold' : 'font-semibold')}>
                  {row.wins}
                </td>
                <td className="text-muted-foreground py-2 text-right">
                  {row.pointsFor}:{row.pointsAgainst}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function teamName(division: PublicDivision, id: string, isDuo: boolean): string {
  const team = teamOf(division, id);
  if (!team) return '—';
  if (!isDuo) return team.name;
  return team.players.map((p) => p.player.name.trim().split(/\s+/).at(-1)).join(' / ');
}

/**
 * Bracket rounds as columns (stacked on phones). Double elimination shows three blocks:
 * winners bracket, losers bracket ("repescagem") and the grand final.
 */
export function Bracket({ division, tv = false }: { division: PublicDivision; tv?: boolean }) {
  const isDuo = division.modality === 'DUO';
  const winners = division.matches.filter((m) => m.stage === 'KNOCKOUT');
  const losers = division.matches.filter((m) => m.stage === 'LOSERS');
  const grandFinal = division.matches.filter((m) => m.stage === 'GRAND_FINAL');
  const double = losers.length > 0 || grandFinal.length > 0;

  const block = (title: string | null, matches: LiveMatch[], descending: boolean) => {
    const rounds = [...new Set(matches.map((m) => m.round))].sort((a, b) =>
      descending ? b - a : a - b,
    );
    return (
      <div className="flex flex-col gap-2">
        {title && <p className={cn('eyebrow text-brand-ink', tv && 'text-base')}>{title}</p>}
        <div className="grid gap-3 md:auto-cols-fr md:grid-flow-col">
          {rounds.map((round) => (
            <div key={round} className="flex flex-col gap-2">
              <p
                className={cn(
                  'text-muted-foreground font-semibold uppercase',
                  tv ? 'text-base' : 'text-xs',
                )}
              >
                {/* Inside the "Repescagem" block, "2ª rodada" is enough. */}
                {matches[0]!.stage === 'LOSERS'
                  ? messages.competition.roundOrdinal(round)
                  : matchPhaseLabel({ stage: matches[0]!.stage, round })}
              </p>
              {matches
                .filter((m) => m.round === round)
                .sort((a, b) => a.position - b.position)
                .map((m) => (
                  <BracketMatch key={m.id} match={m} division={division} isDuo={isDuo} />
                ))}
            </div>
          ))}
        </div>
      </div>
    );
  };

  if (!double) return block(null, winners, true);
  return (
    <div className="flex flex-col gap-5">
      {block(messages.competition.winnersBracket, winners, true)}
      {losers.length > 0 && block(messages.competition.losersBracket, losers, false)}
      {grandFinal.length > 0 && block(null, grandFinal, false)}
    </div>
  );
}

function BracketMatch({
  match,
  division,
  isDuo,
}: {
  match: LiveMatch;
  division: PublicDivision;
  isDuo: boolean;
}) {
  const row = (id: string | null, source: string | null, side: 'a' | 'b') => (
    <div
      className={cn(
        'flex items-center justify-between gap-2 px-3 py-1.5',
        match.winnerId && match.winnerId !== id && 'opacity-50',
      )}
    >
      <TeamDisplay team={teamOf(division, id)} source={source} isDuo={isDuo} size="sm" />
      <span className="font-score text-base font-semibold">
        {match.sets.map((s) => s[side]).join(' ')}
      </span>
    </div>
  );
  return (
    <div
      className={cn(
        'bg-card divide-y overflow-hidden rounded-2xl border',
        match.status === 'IN_PROGRESS' && 'border-live',
      )}
    >
      {row(match.teamAId, match.teamASourceLabel, 'a')}
      {row(match.teamBId, match.teamBSourceLabel, 'b')}
    </div>
  );
}

/** Groups, or the bracket once the knockout exists. */
export function DivisionStandings({
  division,
  tv = false,
  only,
}: {
  division: PublicDivision;
  tv?: boolean;
  /** Show just this group (the live page slides through the groups one at a time). */
  only?: string | undefined;
}) {
  const hasKnockout = division.matches.some((m) => m.stage !== 'GROUP');
  if (hasKnockout) return <Bracket division={division} tv={tv} />;
  const qualified = qualifiedTeams(division);
  return (
    <div className={cn('flex min-h-0 flex-col', tv ? 'gap-6' : 'gap-4')}>
      {division.groups
        .filter((group) => !only || group.groupId === only)
        .map((group) => (
          <GroupTable
            key={group.groupId}
            group={group}
            division={division}
            qualified={qualified}
            tv={tv}
          />
        ))}
    </div>
  );
}
