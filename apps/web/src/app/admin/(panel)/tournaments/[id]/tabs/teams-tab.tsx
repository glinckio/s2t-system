'use client';

import type { TeamRegistrationStatus } from '@s2t/shared';
import { MoreHorizontalIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { Avatar } from '@/components/public/team-display';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { qk, useDivisions, useTeams } from '@/lib/admin-queries';
import type { Division, Team, TournamentDetail } from '@/lib/admin-types';
import { api } from '@/lib/api';
import { divisionLabel } from '@/lib/format';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';
import { TeamDialog } from './team-dialog';

const t = messages.admin.teams;

const STATUS_VARIANT: Record<TeamRegistrationStatus, 'default' | 'secondary' | 'outline'> = {
  CONFIRMED: 'default',
  PENDING_PAYMENT: 'outline',
  CANCELLED: 'secondary',
};

export function TeamsTab({ tournament }: { tournament: TournamentDetail }) {
  const divisions = useDivisions(tournament.id);
  const [divisionId, setDivisionId] = useState<string>('');
  const [status, setStatus] = useState<TeamRegistrationStatus | ''>('');
  const [editing, setEditing] = useState<Team | 'new' | null>(null);

  const selected: Division | undefined =
    divisions.data?.find((d) => d.id === divisionId) ?? divisions.data?.[0];
  const teams = useTeams(selected?.id);

  if (divisions.isPending) return <Skeleton className="h-32 w-full" />;
  if (!selected) return <p className="text-muted-foreground">{messages.admin.divisions.empty}</p>;

  const all = teams.data ?? [];
  const visible = status ? all.filter((team) => team.registrationStatus === status) : all;
  const confirmed = all.filter((x) => x.registrationStatus === 'CONFIRMED').length;
  const pending = all.filter((x) => x.registrationStatus === 'PENDING_PAYMENT').length;
  const locked = (selected._count?.matches ?? 0) > 0;
  const isDuo = selected.modality === 'DUO';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row">
          <NativeSelect
            aria-label={t.division}
            value={selected.id}
            onChange={(e) => setDivisionId(e.target.value)}
            className="sm:w-56"
          >
            {divisions.data?.map((d) => (
              <option key={d.id} value={d.id}>
                {divisionLabel(d)}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label={t.status}
            value={status}
            onChange={(e) => setStatus(e.target.value as TeamRegistrationStatus | '')}
            className="sm:w-56"
          >
            <option value="">{t.all}</option>
            {(['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED'] as const).map((s) => (
              <option key={s} value={s}>
                {messages.teamStatus[s]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Button onClick={() => setEditing('new')} disabled={locked}>
          <PlusIcon /> {t.new}
        </Button>
      </div>

      <p className="text-muted-foreground text-sm">
        {t.counts(confirmed, selected.rules.maxTeams, pending)}
      </p>
      {confirmed >= selected.rules.maxTeams && (
        <p className="text-sm font-medium text-amber-600">{t.full}</p>
      )}
      {locked && <p className="text-muted-foreground text-sm">{t.locked}</p>}

      {teams.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : visible.length === 0 ? (
        <p className="text-muted-foreground">{t.empty}</p>
      ) : (
        <div className="surface overflow-x-auto rounded-2xl">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{isDuo ? t.duo : t.team}</TableHead>
                {!isDuo && <TableHead className="hidden md:table-cell">{t.players}</TableHead>}
                <TableHead className="hidden sm:table-cell">{t.contact}</TableHead>
                <TableHead>{t.status}</TableHead>
                <TableHead className="text-right">{messages.common.actions}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((team) => (
                <TableRow key={team.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      {/* Duo: both players' photos (shown on the TV); quartet: crest. */}
                      {isDuo ? (
                        <span className="flex shrink-0 -space-x-2.5">
                          {team.players.map(({ player }) => (
                            <Avatar key={player.id} name={player.name} url={player.photoUrl} />
                          ))}
                        </span>
                      ) : (
                        <Avatar name={team.name} url={team.crestUrl} />
                      )}
                      <div className="min-w-0">
                        <div className="font-medium">
                          {isDuo
                            ? team.players.map(({ player }) => (
                                <span key={player.id} className="block leading-tight">
                                  {player.name}
                                </span>
                              ))
                            : team.name}
                          {team.seed && (
                            <span className="text-muted-foreground text-xs">#{team.seed}</span>
                          )}
                        </div>
                        <div className="text-muted-foreground text-xs">
                          {messages.registrationSource[team.source]}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  {!isDuo && (
                    <TableCell className="hidden max-w-64 md:table-cell">
                      <span className="line-clamp-2 text-sm">
                        {team.players.map((p) => p.player.name).join(', ')}
                      </span>
                    </TableCell>
                  )}
                  <TableCell className="hidden sm:table-cell">
                    <div className="text-sm">{team.contactName}</div>
                    <a
                      href={`https://wa.me/55${team.contactPhone.replace(/\D/g, '').replace(/^55/, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-muted-foreground text-xs hover:underline"
                    >
                      {team.contactPhone}
                    </a>
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[team.registrationStatus]}>
                      {messages.teamStatus[team.registrationStatus]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <TeamActions
                      team={team}
                      divisionId={selected.id}
                      tournamentId={tournament.id}
                      locked={locked}
                      onEdit={() => setEditing(team)}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {editing && (
        <TeamDialog
          division={selected}
          tournamentId={tournament.id}
          team={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function TeamActions({
  team,
  divisionId,
  tournamentId,
  locked,
  onEdit,
}: {
  team: Team;
  divisionId: string;
  tournamentId: string;
  locked: boolean;
  onEdit: () => void;
}) {
  const invalidate = [qk.teams(divisionId), qk.divisions(tournamentId)];
  const setStatus = useApiMutation(
    (status: TeamRegistrationStatus) =>
      api.post(`/teams/${team.id}/status`, { status, version: team.version }),
    { invalidate, success: t.statusUpdated },
  );
  const remove = useApiMutation(() => api.delete(`/teams/${team.id}`), {
    invalidate,
    success: t.deleted,
  });

  const s = team.registrationStatus;

  return (
    <div className="flex items-center justify-end gap-1">
      {s === 'PENDING_PAYMENT' && !locked && (
        <Button
          size="sm"
          onClick={() => setStatus.mutate('CONFIRMED')}
          disabled={setStatus.isPending}
        >
          {t.confirmPayment}
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon-sm" aria-label={messages.common.actions}>
              <MoreHorizontalIcon />
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={onEdit}>{messages.common.edit}</DropdownMenuItem>
          {!locked && s === 'CONFIRMED' && (
            <DropdownMenuItem onClick={() => setStatus.mutate('PENDING_PAYMENT')}>
              {t.backToPending}
            </DropdownMenuItem>
          )}
          {!locked && s === 'CANCELLED' && (
            <DropdownMenuItem onClick={() => setStatus.mutate('PENDING_PAYMENT')}>
              {t.reinstate}
            </DropdownMenuItem>
          )}
          {!locked && s !== 'CANCELLED' && (
            <DropdownMenuItem onClick={() => setStatus.mutate('CANCELLED')}>
              {t.cancel}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {!locked && (
        <ConfirmDialog
          trigger={
            <Button variant="ghost" size="sm" className="text-destructive">
              {messages.common.delete}
            </Button>
          }
          title={t.deleteTitle}
          description={messages.common.irreversibleHint}
          destructive
          confirmLabel={messages.common.delete}
          onConfirm={() => remove.mutateAsync(undefined)}
        />
      )}
    </div>
  );
}
