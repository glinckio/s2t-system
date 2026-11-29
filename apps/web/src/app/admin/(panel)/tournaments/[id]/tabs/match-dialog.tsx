'use client';

import type { LiveMatch } from '@s2t/shared';
import { PlusIcon, TrashIcon } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { FormError } from '@/components/admin/form-error';
import { Field } from '@/components/admin/field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Separator } from '@/components/ui/separator';
import { qk, useMatch } from '@/lib/admin-queries';
import type { Division, TournamentDetail } from '@/lib/admin-types';
import { api } from '@/lib/api';
import { divisionLabel, formatDateTime } from '@/lib/format';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.matches;

interface Props {
  match: LiveMatch;
  tournament: TournamentDetail;
  division: Division;
  teamName: (id: string | null, source: string | null) => string;
  onClose: () => void;
}

export function MatchDialog({ match, tournament, division, teamName, onClose }: Props) {
  const detail = useMatch(match.id);
  const invalidate = [
    qk.matches(tournament.id),
    qk.match(match.id),
    qk.competition(match.divisionId),
  ];
  const opts = { invalidate, success: t.updated };
  const path = `/matches/${match.id}`;
  const version = match.version;

  const start = useApiMutation(() => api.post(`${path}/start`, { version }), opts);
  const unstart = useApiMutation(() => api.post(`${path}/unstart`, { version }), opts);
  const reset = useApiMutation(() => api.post(`${path}/reset`, { version }), opts);

  const nameA = teamName(match.teamAId, match.teamASourceLabel);
  const nameB = teamName(match.teamBId, match.teamBSourceLabel);
  const teamsKnown = Boolean(match.teamAId && match.teamBId);
  const running = tournament.status === 'IN_PROGRESS';

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {nameA} × {nameB}
          </DialogTitle>
          <DialogDescription>
            {divisionLabel(division)} · {messages.matchStatus[match.status]}
            {match.sets.length > 0 && ` · ${match.sets.map((s) => `${s.a}-${s.b}`).join('  ')}`}
          </DialogDescription>
        </DialogHeader>

        <FormError error={start.error ?? unstart.error ?? reset.error} />
        <div className="flex flex-wrap gap-2">
          {match.status === 'SCHEDULED' && running && teamsKnown && (
            <Button size="sm" onClick={() => start.mutate(undefined)} disabled={start.isPending}>
              {t.start}
            </Button>
          )}
          {match.status === 'IN_PROGRESS' && (detail.data?._count.rallies ?? 0) === 0 && (
            <Button size="sm" variant="outline" onClick={() => unstart.mutate(undefined)}>
              {t.unstart}
            </Button>
          )}
          {match.status !== 'SCHEDULED' && (
            <ConfirmDialog
              trigger={
                <Button size="sm" variant="destructive">
                  {t.reset}
                </Button>
              }
              title={t.resetTitle}
              description={t.resetHint}
              destructive
              onConfirm={() => reset.mutateAsync(undefined)}
            />
          )}
        </div>

        {running && teamsKnown && match.status === 'SCHEDULED' && (
          <>
            <Separator />
            <WalkoverForm match={match} nameA={nameA} nameB={nameB} invalidate={invalidate} />
          </>
        )}

        {running && teamsKnown && (
          <>
            <Separator />
            <ManualScoreForm
              match={match}
              nameA={nameA}
              nameB={nameB}
              invalidate={invalidate}
              maxSets={
                (match.stage === 'GROUP'
                  ? division.rules.groupMatchRules
                  : (division.rules.knockoutMatchRules ?? division.rules.groupMatchRules)
                ).bestOf
              }
            />
          </>
        )}

        <Separator />
        <div className="flex flex-col gap-2">
          <p className="font-medium">{t.history}</p>
          {detail.data?.audits.length ? (
            <ul className="flex flex-col gap-2 text-sm">
              {detail.data.audits.map((a) => (
                <li key={a.id} className="rounded-md border p-2">
                  <p className="font-medium">{t.actionLabels[a.action] ?? a.action}</p>
                  <p className="text-muted-foreground text-xs">
                    {formatDateTime(a.createdAt)} · {a.user?.name ?? '—'}
                    {a.reason && ` · ${a.reason}`}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">{t.noHistory}</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function WalkoverForm({
  match,
  nameA,
  nameB,
  invalidate,
}: {
  match: LiveMatch;
  nameA: string;
  nameB: string;
  invalidate: readonly (readonly string[])[];
}) {
  const [winner, setWinner] = useState<'A' | 'B'>('A');
  const [reason, setReason] = useState('');
  const walkover = useApiMutation(
    () =>
      api.post(`/matches/${match.id}/walkover`, {
        version: match.version,
        winner,
        reason: reason || undefined,
      }),
    { invalidate: [...invalidate], success: t.updated },
  );
  return (
    <div className="flex flex-col gap-3">
      <p className="font-medium">{t.walkover}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="wo-winner" label={t.walkoverWinner}>
          <NativeSelect
            id="wo-winner"
            value={winner}
            onChange={(e) => setWinner(e.target.value as 'A' | 'B')}
          >
            <option value="A">{nameA}</option>
            <option value="B">{nameB}</option>
          </NativeSelect>
        </Field>
        <Field id="wo-reason" label={`${t.reason} (${messages.common.optional})`}>
          <Input id="wo-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
      <ConfirmDialog
        trigger={
          <Button size="sm" variant="outline" className="w-fit">
            {t.walkover}
          </Button>
        }
        title={t.walkover}
        description={`${t.walkoverWinner}: ${winner === 'A' ? nameA : nameB}`}
        onConfirm={() => walkover.mutateAsync(undefined)}
      />
    </div>
  );
}

function ManualScoreForm({
  match,
  nameA,
  nameB,
  invalidate,
  maxSets,
}: {
  match: LiveMatch;
  nameA: string;
  nameB: string;
  invalidate: readonly (readonly string[])[];
  maxSets: number;
}) {
  const [sets, setSets] = useState(
    match.sets.length > 0
      ? match.sets.map((s) => ({ a: String(s.a), b: String(s.b) }))
      : [{ a: '', b: '' }],
  );
  const [reason, setReason] = useState('');
  const save = useApiMutation(
    () =>
      api.post(`/matches/${match.id}/score`, {
        version: match.version,
        sets: sets.map((s) => ({ a: Number(s.a), b: Number(s.b) })),
        reason: reason || undefined,
      }),
    { invalidate: [...invalidate], success: t.updated },
  );
  const valid = sets.every((s) => /^\d+$/.test(s.a) && /^\d+$/.test(s.b));

  return (
    <div className="flex flex-col gap-3">
      <p className="font-medium">{t.manualScore}</p>
      <div className="grid grid-cols-[auto_1fr_1fr_auto] items-center gap-2 text-sm">
        <span />
        <span className="truncate font-medium">{nameA}</span>
        <span className="truncate font-medium">{nameB}</span>
        <span />
        {sets.map((s, i) => (
          <SetRow
            key={i}
            index={i}
            value={s}
            canRemove={sets.length > 1}
            onChange={(next) => setSets((prev) => prev.map((x, j) => (j === i ? next : x)))}
            onRemove={() => setSets((prev) => prev.filter((_, j) => j !== i))}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={sets.length >= maxSets}
          onClick={() => setSets((prev) => [...prev, { a: '', b: '' }])}
        >
          <PlusIcon /> {t.addSet}
        </Button>
      </div>
      <Field id="ms-reason" label={`${t.reason} (${messages.common.optional})`}>
        <Input id="ms-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <ConfirmDialog
        trigger={
          <Button size="sm" className="w-fit" disabled={!valid}>
            {t.manualScore}
          </Button>
        }
        title={t.manualScore}
        description={sets.map((s) => `${s.a}-${s.b}`).join('  ')}
        onConfirm={() => save.mutateAsync(undefined)}
      />
    </div>
  );
}

function SetRow({
  index,
  value,
  canRemove,
  onChange,
  onRemove,
}: {
  index: number;
  value: { a: string; b: string };
  canRemove: boolean;
  onChange: (v: { a: string; b: string }) => void;
  onRemove: () => void;
}) {
  return (
    <>
      <span className="text-muted-foreground">
        {t.set} {index + 1}
      </span>
      <Input
        inputMode="numeric"
        aria-label={`${t.set} ${index + 1} A`}
        value={value.a}
        onChange={(e) => onChange({ ...value, a: e.target.value })}
      />
      <Input
        inputMode="numeric"
        aria-label={`${t.set} ${index + 1} B`}
        value={value.b}
        onChange={(e) => onChange({ ...value, b: e.target.value })}
      />
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={t.removeSet}
        disabled={!canRemove}
        onClick={onRemove}
      >
        <TrashIcon />
      </Button>
    </>
  );
}
