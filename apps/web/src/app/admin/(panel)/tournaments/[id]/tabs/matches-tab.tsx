'use client';

import type { LiveMatch, MatchStatus } from '@s2t/shared';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { useCourts, useDivisions, useTeamNames, useTournamentMatches } from '@/lib/admin-queries';
import type { TournamentDetail } from '@/lib/admin-types';
import {
  compareMatches,
  divisionLabel,
  formatDateTime,
  roundLabel,
  sourceLabel,
} from '@/lib/format';
import { messages } from '@/messages/pt-BR';
import { MatchDialog } from './match-dialog';

const t = messages.admin.matches;

const STATUS_VARIANT: Record<MatchStatus, 'default' | 'secondary' | 'outline'> = {
  SCHEDULED: 'outline',
  IN_PROGRESS: 'default',
  FINISHED: 'secondary',
  WALKOVER: 'secondary',
};

export function MatchesTab({ tournament }: { tournament: TournamentDetail }) {
  const matches = useTournamentMatches(tournament.id);
  const divisions = useDivisions(tournament.id);
  const courts = useCourts(tournament.id);
  const names = useTeamNames((divisions.data ?? []).map((d) => d.id));
  const [divisionId, setDivisionId] = useState('');
  const [status, setStatus] = useState<MatchStatus | ''>('');
  const [openId, setOpenId] = useState<string | null>(null);

  if (matches.isPending || divisions.isPending) return <Skeleton className="h-48 w-full" />;
  const all = [...(matches.data ?? [])].sort(compareMatches);
  if (all.length === 0) return <p className="text-muted-foreground">{t.empty}</p>;

  const divisionById = new Map((divisions.data ?? []).map((d) => [d.id, d]));
  const courtById = new Map((courts.data ?? []).map((c) => [c.id, c.name]));
  const visible = all.filter(
    (m) => (!divisionId || m.divisionId === divisionId) && (!status || m.status === status),
  );
  const team = (id: string | null, source: string | null) =>
    (id && names.get(id)) || sourceLabel(source);
  const open = all.find((m) => m.id === openId);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <NativeSelect
          aria-label={messages.admin.schedule.filterDivision}
          value={divisionId}
          onChange={(e) => setDivisionId(e.target.value)}
          className="sm:w-64"
        >
          <option value="">{messages.admin.teams.all}</option>
          {divisions.data?.map((d) => (
            <option key={d.id} value={d.id}>
              {divisionLabel(d)}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label={messages.admin.teams.status}
          value={status}
          onChange={(e) => setStatus(e.target.value as MatchStatus | '')}
          className="sm:w-48"
        >
          <option value="">{messages.admin.teams.all}</option>
          {(['SCHEDULED', 'IN_PROGRESS', 'FINISHED', 'WALKOVER'] as const).map((s) => (
            <option key={s} value={s}>
              {messages.matchStatus[s]}
            </option>
          ))}
        </NativeSelect>
      </div>

      <ul className="flex flex-col gap-2">
        {visible.map((m) => {
          const division = divisionById.get(m.divisionId);
          return (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => setOpenId(m.id)}
                className="hover:bg-muted/50 grid w-full gap-1 rounded-lg border p-3 text-left sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <p className="text-muted-foreground text-xs">
                    {division && divisionLabel(division)} ·{' '}
                    {m.stage === 'GROUP'
                      ? `${messages.competition.round} ${m.round}`
                      : roundLabel(m.round)}
                    {m.courtId && ` · ${courtById.get(m.courtId) ?? ''}`}
                    {m.scheduledAt && ` · ${formatDateTime(m.scheduledAt)}`}
                  </p>
                  <p className="truncate text-sm font-medium">
                    {team(m.teamAId, m.teamASourceLabel)} × {team(m.teamBId, m.teamBSourceLabel)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <ScoreLine match={m} />
                  <Badge variant={STATUS_VARIANT[m.status]}>{messages.matchStatus[m.status]}</Badge>
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      {open && (
        <MatchDialog
          match={open}
          tournament={tournament}
          division={divisionById.get(open.divisionId)!}
          teamName={team}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}

export function ScoreLine({ match }: { match: LiveMatch }) {
  if (match.sets.length === 0) return null;
  return (
    <span className="font-mono text-sm tabular-nums">
      {match.sets.map((s) => `${s.a}-${s.b}`).join('  ')}
    </span>
  );
}
