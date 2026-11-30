'use client';

import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { qk, useCourts, useDivisions, useUsers } from '@/lib/admin-queries';
import type { Court, Division, TournamentDetail, User } from '@/lib/admin-types';
import { api } from '@/lib/api';
import { divisionLabel } from '@/lib/format';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.courts;

export function CourtsTab({ tournament }: { tournament: TournamentDetail }) {
  const courts = useCourts(tournament.id);
  const divisions = useDivisions(tournament.id);
  const users = useUsers();
  const scorekeepers = (users.data ?? []).filter((u) => u.role === 'SCOREKEEPER' && u.active);
  const [newName, setNewName] = useState('');
  const invalidate = [qk.courts(tournament.id), qk.tournament(tournament.id)];

  const create = useApiMutation(
    (name: string) =>
      api.post(`/tournaments/${tournament.id}/courts`, {
        name,
        sortOrder: (courts.data?.length ?? 0) + 1,
      }),
    { invalidate, success: t.saved, onSuccess: () => setNewName('') },
  );

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (newName.trim()) create.mutate(newName.trim());
        }}
      >
        <Input
          aria-label={t.name}
          placeholder={`${t.name} (ex.: Quadra 1)`}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <Button type="submit" disabled={!newName.trim() || create.isPending}>
          <PlusIcon /> {t.new}
        </Button>
      </form>

      {courts.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : courts.data?.length === 0 ? (
        <p className="text-muted-foreground">{t.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {courts.data?.map((court) => (
            <CourtRow
              key={`${court.id}:${court.name}:${court.scorekeeperId}`}
              court={court}
              divisions={divisions.data ?? []}
              scorekeepers={scorekeepers}
              tournamentId={tournament.id}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function CourtRow({
  court,
  divisions,
  scorekeepers,
  tournamentId,
}: {
  court: Court;
  divisions: Division[];
  scorekeepers: User[];
  tournamentId: string;
}) {
  const [name, setName] = useState(court.name);
  const [scorekeeperId, setScorekeeperId] = useState(court.scorekeeperId ?? '');
  const invalidate = [qk.courts(tournamentId), qk.tournament(tournamentId)];
  const dirty = name.trim() !== court.name || scorekeeperId !== (court.scorekeeperId ?? '');

  const save = useApiMutation(
    () =>
      api.put(`/courts/${court.id}`, {
        name: name.trim(),
        sortOrder: court.sortOrder,
        scorekeeperId: scorekeeperId || null,
      }),
    { invalidate, success: t.saved },
  );
  const remove = useApiMutation(() => api.delete(`/courts/${court.id}`), {
    invalidate,
    success: t.deleted,
  });
  const order = (court.divisions ?? []).map((d) => d.divisionId);
  const reorder = useApiMutation(
    (divisionIds: string[]) => api.put(`/courts/${court.id}/divisions`, { divisionIds }),
    { invalidate: [...invalidate, qk.matches(tournamentId)] },
  );
  const move = (index: number, delta: number) => {
    const next = [...order];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item!);
    reorder.mutate(next);
  };
  const label = (id: string) => {
    const division = divisions.find((d) => d.id === id);
    return division ? divisionLabel(division) : '…';
  };

  return (
    <li className="surface flex flex-col gap-3 rounded-2xl p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input aria-label={t.name} value={name} onChange={(e) => setName(e.target.value)} />
        <NativeSelect
          aria-label={t.scorekeeper}
          value={scorekeeperId}
          onChange={(e) => setScorekeeperId(e.target.value)}
        >
          <option value="">{t.noScorekeeper}</option>
          {scorekeepers.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </NativeSelect>
        <div className="flex gap-2">
          <Button
            size="sm"
            disabled={!dirty || !name.trim() || save.isPending}
            onClick={() => save.mutate(undefined)}
          >
            {messages.common.save}
          </Button>
          <ConfirmDialog
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label={messages.common.delete}>
                <TrashIcon />
              </Button>
            }
            title={t.deleteTitle}
            description={t.deleteHint}
            destructive
            confirmLabel={messages.common.delete}
            onConfirm={() => remove.mutateAsync(undefined)}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground text-xs font-medium">{t.order}</p>
        {order.length === 0 ? (
          <p className="text-muted-foreground text-xs">{t.orderEmpty}</p>
        ) : (
          <ol className="flex flex-col gap-1">
            {order.map((divisionId, index) => (
              <li key={divisionId} className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground w-5 text-right tabular-nums">
                  {index + 1}.
                </span>
                <span className="flex-1">{label(divisionId)}</span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.moveUp}
                  disabled={index === 0 || reorder.isPending}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUpIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.moveDown}
                  disabled={index === order.length - 1 || reorder.isPending}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDownIcon />
                </Button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </li>
  );
}
