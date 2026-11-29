'use client';

import type { LiveMatch } from '@s2t/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  qk,
  useCourts,
  useDivisions,
  useTeamNames,
  useTournamentMatches,
} from '@/lib/admin-queries';
import type { TournamentDetail } from '@/lib/admin-types';
import { ApiError, api } from '@/lib/api';
import {
  compareMatches,
  divisionLabel,
  fromDateTimeLocal,
  roundLabel,
  sourceLabel,
  toDateTimeLocal,
} from '@/lib/format';
import { errorMessage } from '@/messages/errors.pt-BR';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.schedule;

interface Edit {
  courtId: string;
  scheduledAt: string; // datetime-local value
}

type Conflict = { type: 'COURT' | 'TEAM'; matchIds: [string, string] };

export function ScheduleTab({ tournament }: { tournament: TournamentDetail }) {
  const queryClient = useQueryClient();
  const matches = useTournamentMatches(tournament.id);
  const divisions = useDivisions(tournament.id);
  const courts = useCourts(tournament.id);
  const names = useTeamNames((divisions.data ?? []).map((d) => d.id));
  const [divisionId, setDivisionId] = useState('');
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [saving, setSaving] = useState(false);

  if (matches.isPending || divisions.isPending) return <Skeleton className="h-48 w-full" />;
  const all = [...(matches.data ?? [])].sort(compareMatches);
  if (all.length === 0) return <p className="text-muted-foreground">{t.empty}</p>;

  const divisionById = new Map((divisions.data ?? []).map((d) => [d.id, d]));
  const visible = divisionId ? all.filter((m) => m.divisionId === divisionId) : all;
  const changed = Object.keys(edits);
  const conflicting = new Map<string, Conflict['type'][]>();
  for (const c of conflicts) {
    for (const id of c.matchIds) conflicting.set(id, [...(conflicting.get(id) ?? []), c.type]);
  }

  const current = (m: LiveMatch): Edit =>
    edits[m.id] ?? { courtId: m.courtId ?? '', scheduledAt: toDateTimeLocal(m.scheduledAt) };

  function update(m: LiveMatch, patch: Partial<Edit>) {
    const next = { ...current(m), ...patch };
    const original = { courtId: m.courtId ?? '', scheduledAt: toDateTimeLocal(m.scheduledAt) };
    setEdits((prev) => {
      const copy = { ...prev };
      if (next.courtId === original.courtId && next.scheduledAt === original.scheduledAt) {
        delete copy[m.id];
      } else {
        copy[m.id] = next;
      }
      return copy;
    });
    setConflicts([]);
  }

  async function save() {
    setSaving(true);
    try {
      await api.post(`/tournaments/${tournament.id}/schedule`, {
        items: changed.map((matchId) => {
          const match = all.find((m) => m.id === matchId)!;
          return {
            matchId,
            version: match.version,
            courtId: edits[matchId]!.courtId || null,
            scheduledAt: fromDateTimeLocal(edits[matchId]!.scheduledAt),
          };
        }),
      });
      setEdits({});
      toast.success(t.saved);
      await queryClient.invalidateQueries({ queryKey: qk.matches(tournament.id) });
    } catch (error) {
      const err = error instanceof ApiError ? error : undefined;
      toast.error(errorMessage(err?.code));
      if (err?.code === 'SCHEDULE_CONFLICT') {
        setConflicts(((err.details as { conflicts?: Conflict[] })?.conflicts ?? []) as Conflict[]);
      }
      if (err?.code === 'VERSION_CONFLICT') {
        await queryClient.invalidateQueries({ queryKey: qk.matches(tournament.id) });
      }
    } finally {
      setSaving(false);
    }
  }

  const team = (id: string | null, source: string | null) =>
    (id && names.get(id)) || sourceLabel(source);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">{t.hint}</p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <NativeSelect
          aria-label={t.filterDivision}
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
        {changed.length > 0 && (
          <div className="bg-background sticky top-2 z-10 flex items-center gap-2">
            <span className="text-muted-foreground text-sm">{t.unsaved(changed.length)}</span>
            <Button variant="outline" size="sm" onClick={() => setEdits({})} disabled={saving}>
              {t.discard}
            </Button>
            <Button size="sm" onClick={save} disabled={saving}>
              {saving ? messages.common.saving : t.saveAll}
            </Button>
          </div>
        )}
      </div>

      <ul className="flex flex-col gap-2">
        {visible.map((m) => {
          const division = divisionById.get(m.divisionId);
          const edit = current(m);
          const problems = conflicting.get(m.id);
          return (
            <li
              key={m.id}
              className={`grid gap-2 rounded-lg border p-3 md:grid-cols-[1fr_12rem_14rem] md:items-center ${
                problems
                  ? 'border-destructive bg-destructive/5'
                  : edits[m.id]
                    ? 'border-primary/60'
                    : ''
              }`}
            >
              <div className="min-w-0">
                <p className="text-muted-foreground text-xs">
                  {division && divisionLabel(division)} ·{' '}
                  {m.stage === 'GROUP'
                    ? `${messages.competition.round} ${m.round}`
                    : roundLabel(m.round)}{' '}
                  · {messages.matchStatus[m.status]}
                </p>
                <p className="truncate text-sm font-medium">
                  {team(m.teamAId, m.teamASourceLabel)} × {team(m.teamBId, m.teamBSourceLabel)}
                </p>
                {problems && (
                  <p className="text-destructive text-xs" role="alert">
                    {[...new Set(problems)]
                      .map((p) => (p === 'COURT' ? t.conflictCourt : t.conflictTeam))
                      .join(' · ')}
                  </p>
                )}
              </div>
              <NativeSelect
                aria-label={t.court}
                value={edit.courtId}
                onChange={(e) => update(m, { courtId: e.target.value })}
              >
                <option value="">{t.noCourt}</option>
                {courts.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
              <Input
                type="datetime-local"
                aria-label={t.time}
                value={edit.scheduledAt}
                onChange={(e) => update(m, { scheduledAt: e.target.value })}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
