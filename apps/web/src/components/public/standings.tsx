import type { LiveGroup, LiveMatch, PublicDivision } from '@s2t/shared';
import { cn } from 'cn';
import { roundLabel } from '@/lib/format';
import { qualifiedTeams } from '@/lib/public/live';
import { messages } from '@/messages/pt-BR';
import { TeamDisplay } from './team-display';

const t = messages.public;
const c = messages.admin.competition;

function teamOf(division: PublicDivision, id: string | null) {
  return id ? division.teams.find((team) => team.id === id) : undefined;
}

/** Group table: qualifying places highlighted. */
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
    <div className="overflow-hidden rounded-2xl border">
      {division.groups.length > 1 && (
        <p className={cn('bg-muted/40 px-3 py-2 font-semibold', tv ? 'text-lg' : 'text-sm')}>
          {t.groupLabel(group.name)}
        </p>
      )}
      <table className={cn('w-full', tv ? 'text-lg' : 'text-sm')}>
        <thead className="text-muted-foreground text-xs uppercase">
          <tr className="border-b">
            <th className="w-8 py-2 pl-3 text-left font-medium">#</th>
            <th className="py-2 text-left font-medium">{c.team}</th>
            <th className="w-10 py-2 text-center font-medium">{c.played}</th>
            <th className="w-10 py-2 text-center font-medium">{c.wins}</th>
            <th className="hidden w-20 py-2 pr-3 text-center font-medium sm:table-cell">
              {c.points}
            </th>
          </tr>
        </thead>
        <tbody>
          {group.rows.map((row) => (
            <tr key={row.teamId} className="border-b last:border-0">
              <td className="py-2 pl-3">
                <span
                  className={cn(
                    'inline-flex size-6 items-center justify-center rounded-full text-xs font-bold',
                    qualified.has(row.teamId)
                      ? 'bg-brand text-brand-foreground'
                      : 'text-muted-foreground',
                  )}
                >
                  {row.rank}
                </span>
              </td>
              <td className="max-w-0 py-2">
                <TeamDisplay team={teamOf(division, row.teamId)} isDuo={isDuo} size="sm" />
              </td>
              <td className="py-2 text-center tabular-nums">{row.played}</td>
              <td className="py-2 text-center font-semibold tabular-nums">{row.wins}</td>
              <td className="text-muted-foreground hidden py-2 pr-3 text-center tabular-nums sm:table-cell">
                {row.pointsFor}:{row.pointsAgainst}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Knockout rounds as columns (stacked on phones). */
export function Bracket({ division, tv = false }: { division: PublicDivision; tv?: boolean }) {
  const knockout = division.matches.filter((m) => m.stage === 'KNOCKOUT');
  const rounds = [...new Set(knockout.map((m) => m.round))].sort((a, b) => b - a);
  const isDuo = division.modality === 'DUO';

  return (
    <div className="grid gap-3 md:auto-cols-fr md:grid-flow-col">
      {rounds.map((round) => (
        <div key={round} className="flex flex-col gap-2">
          <p
            className={cn(
              'text-muted-foreground font-semibold uppercase',
              tv ? 'text-base' : 'text-xs',
            )}
          >
            {roundLabel(round)}
          </p>
          {knockout
            .filter((m) => m.round === round)
            .sort((a, b) => a.position - b.position)
            .map((m) => (
              <BracketMatch key={m.id} match={m} division={division} isDuo={isDuo} />
            ))}
        </div>
      ))}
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
      <span className="font-mono text-sm tabular-nums">
        {match.sets.map((s) => s[side]).join(' ')}
      </span>
    </div>
  );
  return (
    <div
      className={cn('divide-y rounded-xl border', match.status === 'IN_PROGRESS' && 'border-live')}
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
}: {
  division: PublicDivision;
  tv?: boolean;
}) {
  const hasKnockout = division.matches.some((m) => m.stage === 'KNOCKOUT');
  if (hasKnockout) return <Bracket division={division} tv={tv} />;
  const qualified = qualifiedTeams(division);
  return (
    <div className="flex flex-col gap-3">
      {division.groups.map((group) => (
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
