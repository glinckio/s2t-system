import type { LiveMatch, PublicDivision, PublicTeam } from '@s2t/shared';
import { cn } from 'cn';
import { formatTime, matchPhaseLabel, sourceLabel } from '@/lib/format';
import type { CourtLane } from '@/lib/public/live';
import { messages } from '@/messages/pt-BR';
import { Avatar } from './team-display';

const t = messages.public;

/** Red "AO VIVO" pill. */
export function LiveBadge({ className, tv = false }: { className?: string; tv?: boolean }) {
  return (
    <span
      className={cn(
        'bg-live poster-cond inline-flex shrink-0 -skew-x-[10deg] items-center gap-1.5 text-white',
        tv ? 'h-10 gap-2.5 px-[18px] text-lg' : 'h-7 px-3 text-xs',
        className,
      )}
    >
      <span
        className={cn('animate-pulse rounded-full bg-white', tv ? 'size-2.5' : 'size-1.5')}
        aria-hidden
      />
      {t.live}
    </span>
  );
}

function teamOf(division: PublicDivision, id: string | null) {
  return id ? division.teams.find((team) => team.id === id) : undefined;
}

/** "Grupo A", "Semifinal", "Repescagem 2"... */
export function phaseOf(match: LiveMatch, division: PublicDivision): string {
  const group = match.groupId && division.groups.find((g) => g.groupId === match.groupId);
  return group ? t.groupLabel(group.name) : matchPhaseLabel(match);
}

/** Duo: "Almeida / Prado" (surnames); quartet: team name. */
function shortName(team: PublicTeam | undefined, isDuo: boolean, source: string | null) {
  if (!team) return sourceLabel(source);
  if (!isDuo) return team.name;
  return team.players.map((p) => p.player.name.trim().split(/\s+/).at(-1)).join(' / ');
}

interface Row {
  team: PublicTeam | undefined;
  source: string | null;
  score: number;
  setsWon: number;
  lead: boolean;
  previous: number[];
}

function rowsOf(match: LiveMatch, division: PublicDivision): [Row, Row] {
  const current = match.sets.at(-1) ?? { a: 0, b: 0 };
  const previous = match.sets.slice(0, -1);
  const wonA = previous.filter((s) => s.a > s.b).length;
  const wonB = previous.length - wonA;
  return [
    {
      team: teamOf(division, match.teamAId),
      source: match.teamASourceLabel,
      score: current.a,
      setsWon: wonA,
      lead: current.a >= current.b,
      previous: previous.map((s) => s.a),
    },
    {
      team: teamOf(division, match.teamBId),
      source: match.teamBSourceLabel,
      score: current.b,
      setsWon: wonB,
      lead: current.b > current.a,
      previous: previous.map((s) => s.b),
    },
  ];
}

/**
 * One court on the live page: who is playing, set dots and the big score, the previous
 * sets, then the next matches on that court. `tv` = 1920×1080 arena sizes.
 */
export function CourtCard({
  lane,
  division,
  tv = false,
}: {
  lane: CourtLane;
  division: PublicDivision;
  tv?: boolean;
}) {
  const isDuo = division.modality === 'DUO';
  const match = lane.current;
  const rules =
    match && match.stage !== 'GROUP' && division.rules.knockoutMatchRules
      ? division.rules.knockoutMatchRules
      : division.rules.groupMatchRules;
  const setsToWin = Math.ceil(rules.bestOf / 2);
  const rows = match ? rowsOf(match, division) : null;
  const courtName = lane.courtName ?? t.noCourt;
  const phase = match ? phaseOf(match, division) : lane.next[0] && phaseOf(lane.next[0], division);

  return (
    <article
      aria-label={match ? `${courtName}: ${t.live}` : courtName}
      className={cn(
        'bg-card border-line flex min-h-0 flex-col overflow-hidden border-2',
        tv ? 'gap-3.5 px-[30px] py-[26px]' : 'gap-3 p-4 lg:p-5',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-baseline gap-2.5 whitespace-nowrap">
          <strong className={cn(tv ? 'text-3xl font-semibold' : 'poster-big text-[1.6rem]')}>
            {courtName}
          </strong>
          {phase && (
            <span
              className={cn('text-muted-foreground', tv ? 'text-[22px]' : 'poster-cond text-xs')}
            >
              {phase}
            </span>
          )}
        </span>
        {match && (
          <span
            className={cn(
              'inline-flex items-center gap-1.5 font-semibold tracking-[0.08em] whitespace-nowrap uppercase',
              tv ? 'text-xl text-[#fca5a5]' : 'poster-cond text-live text-xs tracking-normal',
            )}
          >
            {!tv && <span className="bg-live size-1.5 animate-pulse rounded-full" aria-hidden />}
            {!tv && `${t.live} · `}
            {t.setOrdinal(match.sets.length || 1)}
          </span>
        )}
      </div>

      {rows ? (
        tv ? (
          <div className="flex flex-1 flex-col justify-center">
            {rows.map((row, i) => (
              <div
                key={i}
                className="grid h-28 grid-cols-[minmax(0,1fr)_auto_190px] items-center gap-5"
              >
                <span
                  className={cn(
                    'truncate text-4xl',
                    row.lead ? 'font-bold text-[#f9fafb]' : 'font-medium text-[#d1d5db]',
                  )}
                >
                  {shortName(row.team, isDuo, row.source)}
                </span>
                <span className="font-score flex gap-2">
                  {row.previous.map((v, k) => {
                    const won = v > (rows[1 - i]!.previous[k] ?? 0);
                    return (
                      <span
                        key={k}
                        className={cn(
                          'inline-flex h-12 min-w-12 items-center justify-center rounded-xl border-2 border-[#374151] text-[26px]',
                          won ? 'font-bold text-[#f9fafb]' : 'font-medium text-[#9ca3af]',
                        )}
                      >
                        {v}
                      </span>
                    );
                  })}
                </span>
                <span
                  className={cn(
                    'font-score text-right text-[124px] leading-none font-semibold tracking-[-0.05em]',
                    row.lead ? 'text-white' : 'text-[#9ca3af]',
                  )}
                >
                  {row.score}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div
            role="group"
            aria-label={`${rows[0].score} a ${rows[1].score}`}
            className="bg-ink flex flex-col gap-3 px-3 py-5 text-white lg:px-5"
          >
            {/* Team A · score A × score B · Team B, on one line like a scoreboard. */}
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4">
              <TeamStack row={rows[0]} isDuo={isDuo} />
              <div className="flex flex-col items-center gap-2">
                <div className="flex items-center gap-2 sm:gap-3">
                  {rows.map((row, i) => (
                    <span key={i} className="contents">
                      {i === 1 && (
                        <span className="poster-cond text-lg text-white/40" aria-hidden>
                          {t.vs}
                        </span>
                      )}
                      <span
                        className={cn(
                          'poster-big min-w-[1.3ch] text-center text-[clamp(3rem,8vh,5.5rem)] tabular-nums',
                          row.lead ? 'text-white' : 'text-white/45',
                        )}
                      >
                        {row.score}
                      </span>
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-6">
                  {rows.map((row, i) => (
                    <span
                      key={i}
                      role="img"
                      aria-label={t.setsWon(row.setsWon)}
                      className="flex items-center gap-[5px]"
                    >
                      {Array.from({ length: setsToWin }, (_, k) => (
                        <span
                          key={k}
                          className={cn(
                            'size-2.5 rounded-full border-2',
                            k < row.setsWon ? 'bg-sun border-sun' : 'border-white/30',
                          )}
                        />
                      ))}
                    </span>
                  ))}
                </div>
              </div>
              <TeamStack row={rows[1]} isDuo={isDuo} />
            </div>
            {match!.sets.length > 1 && (
              <div className="font-score flex justify-center gap-4 border-t border-white/15 pt-2 text-[13px] text-white/60">
                {match!.sets.slice(0, -1).map((set, k) => (
                  <span key={k}>
                    {t.setOrdinal(k + 1)}{' '}
                    <strong className="font-semibold text-white">
                      {set.a}–{set.b}
                    </strong>
                  </span>
                ))}
              </div>
            )}
          </div>
        )
      ) : null}

      {lane.next.length > 0 &&
        (tv ? (
          <div className="flex items-baseline gap-4 border-t pt-3.5 text-[22px]">
            <span className="font-score shrink-0 text-[#9ca3af]">
              {t.nextShort}
              {lane.next[0]!.scheduledAt &&
                ` · ${t.projected(formatTime(lane.next[0]!.scheduledAt))}`}
            </span>
            <span className="min-w-0 truncate">
              {shortName(
                teamOf(division, lane.next[0]!.teamAId),
                isDuo,
                lane.next[0]!.teamASourceLabel,
              )}{' '}
              ×{' '}
              {shortName(
                teamOf(division, lane.next[0]!.teamBId),
                isDuo,
                lane.next[0]!.teamBSourceLabel,
              )}
            </span>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <span className="poster-cond text-brand-ink text-[11px]">{t.nextOnCourt}</span>
            {lane.next.map((m) => (
              <NextMatchRow key={m.id} match={m} division={division} />
            ))}
          </div>
        ))}
    </article>
  );
}

/** One side of the scoreboard: picture(s) above, name below, centered. */
function TeamStack({
  row,
  isDuo,
}: {
  row: { team: PublicTeam | undefined; source: string | null; lead: boolean };
  isDuo: boolean;
}) {
  const { team } = row;
  return (
    <span className="flex min-w-0 flex-col items-center gap-2 text-center">
      {team &&
        (isDuo ? (
          <span className="flex shrink-0 -space-x-3">
            {team.players.slice(0, 2).map((p) => (
              <Avatar key={p.player.id} name={p.player.name} url={p.player.photoUrl} size="lg" />
            ))}
          </span>
        ) : (
          <Avatar name={team.name} url={team.crestUrl} size="lg" crest />
        ))}
      <span
        className={cn(
          'poster-cond line-clamp-2 w-full text-sm leading-tight text-balance break-words sm:text-base',
          team ? (row.lead ? 'text-white' : 'text-white/70') : 'text-white/50',
        )}
      >
        {shortName(team, isDuo, row.source)}
      </span>
    </span>
  );
}

/** Compact row for an upcoming match: "prev. 08:40  ◉◉ A × ◉◉ B". */
export function NextMatchRow({
  match,
  division,
}: {
  match: LiveMatch;
  division: PublicDivision;
  tv?: boolean;
}) {
  const isDuo = division.modality === 'DUO';
  /** Right-hand team mirrors the left one: name first, then the photos, flush right. */
  const side = (id: string | null, source: string | null, end = false) => {
    const team = teamOf(division, id);
    return (
      <span
        className={cn(
          'text-foreground flex min-w-0 items-center gap-2',
          end && 'flex-row-reverse justify-start text-right',
        )}
      >
        {team && (
          <span className="flex shrink-0 -space-x-2">
            {isDuo ? (
              team.players
                .slice(0, 2)
                .map((p) => (
                  <Avatar
                    key={p.player.id}
                    name={p.player.name}
                    url={p.player.photoUrl}
                    size="sm"
                  />
                ))
            ) : (
              <Avatar name={team.name} url={team.crestUrl} size="sm" crest />
            )}
          </span>
        )}
        <span className="poster-cond truncate">{shortName(team, isDuo, source)}</span>
      </span>
    );
  };
  return (
    <div className="text-muted-foreground grid grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-sm">
      <span className="font-score whitespace-nowrap">
        {match.scheduledAt ? t.projected(formatTime(match.scheduledAt)) : '—'}
      </span>
      {side(match.teamAId, match.teamASourceLabel)}
      <span>×</span>
      {side(match.teamBId, match.teamBSourceLabel, true)}
    </div>
  );
}
