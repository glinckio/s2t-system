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
        tv ? 'h-[4.4vh] gap-[0.6vw] px-[1vw] text-[2.2vh]' : 'h-7 px-3 text-xs',
        className,
      )}
    >
      <span
        className={cn('animate-pulse rounded-full bg-white', tv ? 'size-[1vh]' : 'size-1.5')}
        aria-hidden
      />
      {t.live}
    </span>
  );
}

/** TV scoreboard sizes per card density (vh: same picture on 1080p and 720p screens). */
const TV_SIZES = {
  regular: {
    picture: 'size-[7vh] text-[2vh]',
    overlap: '-space-x-[2vh]',
    name: 'text-[4.2vh]',
    score: 'text-[15vh]',
  },
  narrow: {
    picture: 'size-[5vh] text-[1.6vh]',
    overlap: '-space-x-[1.4vh]',
    name: 'text-[3.4vh]',
    score: 'text-[12vh]',
  },
  compact: {
    picture: 'size-[5vh] text-[1.6vh]',
    overlap: '-space-x-[1.4vh]',
    name: 'text-[3vh]',
    score: 'text-[9vh]',
  },
} as const;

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
 * sets, then the next matches on that court. `tv` = venue screens: one row per team
 * (photos, name, previous sets, score), sized in vh/vw so any 16:9 screen gets the same
 * picture (TVs report 1920×1080 or 1280×720 CSS pixels for the same panel).
 */
export function CourtCard({
  lane,
  division,
  tv = false,
  density = 'regular',
}: {
  lane: CourtLane;
  division: PublicDivision;
  tv?: boolean;
  /**
   * TV only. `narrow`: two cards beside the bracket; `compact`: 3+ courts, two rows of
   * cards. Both shrink the pictures and numbers so names keep room.
   */
  density?: 'regular' | 'narrow' | 'compact';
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
        tv ? 'gap-[1.4vh] px-[1.2vw] py-[1.6vh]' : 'gap-3 p-4 lg:p-5',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn('flex items-baseline whitespace-nowrap', tv ? 'gap-[0.8vw]' : 'gap-2.5')}
        >
          <strong className={cn('poster-big', tv ? 'text-[3.6vh]' : 'text-[1.6rem]')}>
            {courtName}
          </strong>
          {phase && (
            <span
              className={cn('poster-cond text-muted-foreground', tv ? 'text-[2vh]' : 'text-xs')}
            >
              {phase}
            </span>
          )}
        </span>
        {match && (
          <span
            className={cn(
              'poster-cond text-live inline-flex items-center whitespace-nowrap',
              tv ? 'gap-[0.5vw] text-[2vh]' : 'gap-1.5 text-xs',
            )}
          >
            <span
              className={cn('bg-live animate-pulse rounded-full', tv ? 'size-[1vh]' : 'size-1.5')}
              aria-hidden
            />
            {/* TV: the header already says "Ao vivo"; the set is what changes. */}
            {!tv && `${t.live} · `}
            {t.setOrdinal(match.sets.length || 1)}
          </span>
        )}
      </div>

      {rows ? (
        tv ? (
          <div
            role="group"
            aria-label={`${rows[0].score} a ${rows[1].score}`}
            className="bg-ink flex min-h-0 flex-1 flex-col justify-center gap-[1.4vh] px-[1.2vw] py-[1.6vh] text-white"
          >
            {rows.map((row, i) => (
              <div
                key={i}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-[1vw]"
              >
                <TeamPictures
                  team={row.team}
                  isDuo={isDuo}
                  className={TV_SIZES[density].picture}
                  overlap={TV_SIZES[density].overlap}
                />
                <span
                  className={cn(
                    // Wraps between words only ("Ribeiro /" + "Carvalho"), never inside one.
                    'poster-cond line-clamp-2 leading-[1.05] text-balance',
                    TV_SIZES[density].name,
                    row.team ? (row.lead ? 'text-white' : 'text-white/60') : 'text-white/45',
                  )}
                >
                  {shortName(row.team, isDuo, row.source)}
                </span>
                <span className="font-score flex gap-[0.4vw]">
                  {row.previous.map((v, k) => {
                    const won = v > (rows[1 - i]!.previous[k] ?? 0);
                    return (
                      <span
                        key={k}
                        className={cn(
                          'inline-flex h-[5vh] min-w-[5vh] items-center justify-center border-2 border-white/20 px-[0.3vw] text-[2.6vh]',
                          won ? 'font-bold text-white' : 'text-white/50',
                        )}
                      >
                        {v}
                      </span>
                    );
                  })}
                </span>
                <span
                  className={cn(
                    'poster-big min-w-[1.3ch] text-right leading-none tabular-nums',
                    TV_SIZES[density].score,
                    row.lead ? 'text-white' : 'text-white/45',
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
          <div className="flex flex-col gap-[0.6vh]">
            <span className="poster-cond text-brand-ink text-[1.7vh]">{t.nextOnCourt}</span>
            {lane.next.map((m) => (
              <div
                key={m.id}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-baseline gap-x-[0.8vw] text-[2.4vh]"
              >
                <span className="font-score text-muted-foreground whitespace-nowrap">
                  {m.scheduledAt ? t.projected(formatTime(m.scheduledAt)) : '—'}
                </span>
                <span className="poster-cond truncate">
                  {shortName(teamOf(division, m.teamAId), isDuo, m.teamASourceLabel)}
                </span>
                <span className="text-muted-foreground">×</span>
                <span className="poster-cond truncate text-right">
                  {shortName(teamOf(division, m.teamBId), isDuo, m.teamBSourceLabel)}
                </span>
              </div>
            ))}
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
      <TeamPictures team={team} isDuo={isDuo} />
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

/** Duo: both player photos, overlapping; quartet: the crest. `className` sizes each picture. */
function TeamPictures({
  team,
  isDuo,
  className,
  overlap = '-space-x-3',
}: {
  team: PublicTeam | undefined;
  isDuo: boolean;
  className?: string;
  /** Negative space between the two duo photos (matches the picture size). */
  overlap?: string;
}) {
  if (!team) return null;
  if (!isDuo)
    return <Avatar name={team.name} url={team.crestUrl} size="lg" crest className={className} />;
  return (
    <span className={cn('flex shrink-0', overlap)}>
      {team.players.slice(0, 2).map((p) => (
        <Avatar
          key={p.player.id}
          name={p.player.name}
          url={p.player.photoUrl}
          size="lg"
          className={className}
        />
      ))}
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
