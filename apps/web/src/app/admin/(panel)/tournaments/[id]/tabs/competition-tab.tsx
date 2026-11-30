'use client';

import { overallTable } from '@s2t/domain';
import type { LiveGroup, LiveMatch } from '@s2t/shared';
import { ArrowDownIcon, ArrowUpIcon, ShuffleIcon } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { qk, useCompetition, useDivisions, useTeams } from '@/lib/admin-queries';
import type { Division, TournamentDetail } from '@/lib/admin-types';
import { api } from '@/lib/api';
import { divisionLabel, matchPhaseLabel, sourceLabel } from '@/lib/format';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.competition;

export function CompetitionTab({ tournament }: { tournament: TournamentDetail }) {
  const divisions = useDivisions(tournament.id);
  const router = useRouter();
  const search = useSearchParams();
  if (divisions.isPending) return <Skeleton className="h-32 w-full" />;
  if (!divisions.data?.length) {
    return <p className="text-muted-foreground">{messages.admin.divisions.empty}</p>;
  }
  // One division at a time (groups, overall table and brackets are long); kept in the URL.
  const selected =
    divisions.data.find((d) => d.id === search.get('division')) ?? divisions.data[0]!;
  return (
    <Tabs
      value={selected.id}
      onValueChange={(value) =>
        router.replace(`?tab=competition&division=${String(value)}`, { scroll: false })
      }
    >
      <div className="overflow-x-auto overflow-y-hidden">
        <TabsList variant="line">
          {divisions.data.map((division) => (
            <TabsTrigger key={division.id} value={division.id}>
              {divisionLabel(division)}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {divisions.data.map((division) => (
        <TabsContent key={division.id} value={division.id} className="pt-4">
          <DivisionCompetitionCard division={division} tournament={tournament} />
        </TabsContent>
      ))}
    </Tabs>
  );
}

function DivisionCompetitionCard({
  division,
  tournament,
}: {
  division: Division;
  tournament: TournamentDetail;
}) {
  const competition = useCompetition(division.id);
  const teams = useTeams(division.id);
  const names = useMemo(
    () => new Map((teams.data ?? []).map((team) => [team.id, team.name])),
    [teams.data],
  );
  const confirmed = (teams.data ?? []).filter((x) => x.registrationStatus === 'CONFIRMED').length;

  const invalidate = [
    qk.competition(division.id),
    qk.divisions(tournament.id),
    qk.tournament(tournament.id),
    qk.teams(division.id),
  ];
  const draw = useApiMutation(() => api.post(`/divisions/${division.id}/draw`), {
    invalidate,
    success: t.drawDone,
  });
  const undoDraw = useApiMutation(() => api.delete(`/divisions/${division.id}/draw`), {
    invalidate,
  });
  const knockout = useApiMutation(() => api.post(`/divisions/${division.id}/knockout`), {
    invalidate,
    success: t.knockoutDone,
  });
  const undoKnockout = useApiMutation(() => api.delete(`/divisions/${division.id}/knockout`), {
    invalidate,
  });

  const groups = competition.data?.groups ?? [];
  // Every bracket match: single elimination, or winners + losers + grand final.
  const knockoutMatches = (competition.data?.matches ?? []).filter((m) => m.stage !== 'GROUP');
  const allMatches = competition.data?.matches ?? [];
  const drawn = groups.length > 0 || allMatches.length > 0;
  const format = division.rules.format;
  // Only "groups + elimination" builds its bracket after the group stage.
  const qualifiers =
    format === 'GROUPS_KNOCKOUT' ? division.rules.groupStage?.qualifiers : undefined;
  const name = (id: string | null, source: string | null) =>
    (id && names.get(id)) || sourceLabel(source);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>{divisionLabel(division)}</CardTitle>
        <div className="flex flex-wrap gap-2">
          {!drawn ? (
            <ConfirmDialog
              trigger={
                <Button size="sm" disabled={tournament.status !== 'REGISTRATION_CLOSED'}>
                  <ShuffleIcon /> {t.drawByFormat[format]}
                </Button>
              }
              title={t.drawConfirmTitle}
              description={t.drawConfirmHint(confirmed)}
              onConfirm={() => draw.mutateAsync(undefined)}
            />
          ) : (
            tournament.status === 'REGISTRATION_CLOSED' && (
              <ConfirmDialog
                trigger={
                  <Button size="sm" variant="outline">
                    {t.undoDraw}
                  </Button>
                }
                title={t.undoDrawTitle}
                description={t.undoDrawHint}
                destructive
                onConfirm={() => undoDraw.mutateAsync(undefined)}
              />
            )
          )}
          {qualifiers && groups.length > 0 && knockoutMatches.length === 0 && (
            <Button
              size="sm"
              disabled={tournament.status !== 'IN_PROGRESS' || knockout.isPending}
              onClick={() => knockout.mutate(undefined)}
            >
              {t.generateKnockout}
            </Button>
          )}
          {qualifiers && knockoutMatches.length > 0 && (
            <ConfirmDialog
              trigger={
                <Button size="sm" variant="outline">
                  {t.removeKnockout}
                </Button>
              }
              title={t.removeKnockoutTitle}
              destructive
              onConfirm={() => undoKnockout.mutateAsync(undefined)}
            />
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {competition.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : !drawn ? (
          <p className="text-muted-foreground text-sm">{t.noDraw}</p>
        ) : groups.length === 0 ? null : (
          <div className="grid gap-4 2xl:grid-cols-2">
            {groups.map((group) => (
              <GroupTable
                key={group.groupId}
                group={group}
                names={names}
                division={division}
                tournamentId={tournament.id}
                complete={(competition.data?.matches ?? [])
                  .filter((m) => m.groupId === group.groupId)
                  .every((m) => m.status === 'FINISHED' || m.status === 'WALKOVER')}
              />
            ))}
          </div>
        )}

        {qualifiers && groups.length > 1 && (
          <OverallTable groups={groups} qualifiers={qualifiers} names={names} />
        )}

        {(['KNOCKOUT', 'LOSERS', 'GRAND_FINAL'] as const).map((stage) => {
          const matches = knockoutMatches.filter((m) => m.stage === stage);
          if (matches.length === 0) return null;
          const rounds = [...new Set(matches.map((m) => m.round))].sort((a, b) =>
            stage === 'KNOCKOUT' ? b - a : a - b,
          );
          const title =
            stage === 'LOSERS'
              ? messages.competition.losersBracket
              : stage === 'GRAND_FINAL'
                ? messages.competition.grandFinal
                : format === 'DOUBLE_ELIMINATION'
                  ? messages.competition.winnersBracket
                  : messages.competition.knockout;
          return (
            <div key={stage} className="flex flex-col gap-3">
              <h3 className="font-semibold">{title}</h3>
              {rounds.map((round) => (
                <div key={round} className="flex flex-col gap-2">
                  {stage !== 'GRAND_FINAL' && (
                    <p className="text-muted-foreground text-sm font-medium">
                      {stage === 'LOSERS'
                        ? messages.competition.roundOrdinal(round)
                        : matchPhaseLabel({ stage, round })}
                    </p>
                  )}
                  <div className="grid gap-2 sm:grid-cols-2">
                    {matches
                      .filter((m) => m.round === round)
                      .map((m) => (
                        <BracketMatch key={m.id} match={m} name={name} />
                      ))}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function BracketMatch({
  match,
  name,
}: {
  match: LiveMatch;
  name: (id: string | null, source: string | null) => string;
}) {
  const score = (side: 'a' | 'b') => match.sets.map((s) => s[side]).join(' ');
  const row = (id: string | null, source: string | null, side: 'a' | 'b') => (
    <div
      className={`flex justify-between gap-2 ${match.winnerId && match.winnerId === id ? 'font-semibold' : ''}`}
    >
      <span className="truncate">{name(id, source)}</span>
      <span className="font-mono tabular-nums">{score(side)}</span>
    </div>
  );
  return (
    <div className="rounded-md border p-2 text-sm">
      {row(match.teamAId, match.teamASourceLabel, 'a')}
      {row(match.teamBId, match.teamBSourceLabel, 'b')}
      <Badge variant="outline" className="mt-1">
        {messages.matchStatus[match.status]}
      </Badge>
    </div>
  );
}

function GroupTable({
  group,
  names,
  division,
  tournamentId,
  complete,
}: {
  group: LiveGroup;
  names: Map<string, string>;
  division: Division;
  tournamentId: string;
  /** Ties only need a draw once every group match is closed (mid-group ties are normal). */
  complete: boolean;
}) {
  const tied = complete ? group.rows.filter((r) => r.tiedByDraw) : [];
  const [ordering, setOrdering] = useState<string[] | null>(null);

  const saveDraw = useApiMutation(
    (order: string[]) => {
      // Keep existing draw results for other teams; tied teams take the new order.
      const rest = division.drawOrder.filter((id) => !order.includes(id));
      return api.patch(`/divisions/${division.id}`, {
        version: division.version,
        drawOrder: [...order, ...rest],
      });
    },
    {
      invalidate: [qk.competition(division.id), qk.divisions(tournamentId)],
      success: t.drawOrderSaved,
      onSuccess: () => setOrdering(null),
    },
  );

  const move = (index: number, delta: number) =>
    setOrdering((current) => {
      if (!current) return current;
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(index + delta, 0, item!);
      return next;
    });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <p className="font-medium">
          {messages.competition.group} {group.name}
        </p>
        {tied.length > 0 && (
          <Button
            size="xs"
            variant="outline"
            onClick={() => setOrdering(tied.map((r) => r.teamId))}
          >
            {t.drawOrderTitle}
          </Button>
        )}
      </div>
      <div className="surface overflow-x-auto rounded-2xl">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8">#</TableHead>
              <TableHead>{t.team}</TableHead>
              <TableHead className="text-center">{t.played}</TableHead>
              <TableHead className="text-center">{t.wins}</TableHead>
              <TableHead className="text-center">{t.losses}</TableHead>
              <TableHead className="hidden text-center sm:table-cell">{t.points}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {group.rows.map((row) => (
              <TableRow key={row.teamId}>
                <TableCell>{row.rank}</TableCell>
                <TableCell className="font-medium">
                  {names.get(row.teamId) ?? '…'}
                  {complete && row.tiedByDraw && (
                    <Badge variant="destructive" className="ml-2">
                      {t.tiedByDraw}
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-center">{row.played}</TableCell>
                <TableCell className="text-center">{row.wins}</TableCell>
                <TableCell className="text-center">{row.losses}</TableCell>
                <TableCell className="hidden text-center sm:table-cell">
                  {row.pointsFor}:{row.pointsAgainst}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {ordering && (
        <Dialog open onOpenChange={(open) => !open && setOrdering(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.drawOrderTitle}</DialogTitle>
              <DialogDescription>{t.drawOrderHint}</DialogDescription>
            </DialogHeader>
            <ol className="flex flex-col gap-2">
              {ordering.map((id, index) => (
                <li
                  key={id}
                  className="flex items-center justify-between gap-2 rounded-md border p-2"
                >
                  <span>
                    {index + 1}. {names.get(id)}
                  </span>
                  <span className="flex gap-1">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={t.moveUp}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUpIcon />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={t.moveDown}
                      disabled={index === ordering.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDownIcon />
                    </Button>
                  </span>
                </li>
              ))}
            </ol>
            <DialogFooter>
              <Button disabled={saveDraw.isPending} onClick={() => saveDraw.mutate(ordering)}>
                {messages.common.save}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/**
 * Overall table after the group stage: all 1st places, then 2nd, 3rd… The first
 * `qualifiers` rows go to the elimination; a line marks the cut.
 */
function OverallTable({
  groups,
  qualifiers,
  names,
}: {
  groups: LiveGroup[];
  qualifiers: number;
  names: Map<string, string>;
}) {
  const rows = overallTable(groups.map((g) => g.rows));
  return (
    <div className="flex flex-col gap-2">
      <div>
        <h3 className="font-semibold">{t.overallTable}</h3>
        <p className="text-muted-foreground text-xs">{t.overallTableHint(qualifiers)}</p>
      </div>
      <div className="surface overflow-x-auto rounded-2xl">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8">#</TableHead>
              <TableHead>{t.team}</TableHead>
              <TableHead>{t.position}</TableHead>
              <TableHead className="text-center">{t.played}</TableHead>
              <TableHead className="text-center">{t.wins}</TableHead>
              <TableHead className="hidden text-center sm:table-cell">{t.points}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const inside = row.rank <= qualifiers;
              return (
                <TableRow
                  key={row.teamId}
                  className={row.rank === qualifiers ? 'border-b-brand border-b-2' : undefined}
                >
                  <TableCell>{row.rank}</TableCell>
                  <TableCell className="font-medium">
                    {names.get(row.teamId) ?? '…'}
                    {inside && (
                      <Badge variant="secondary" className="ml-2">
                        {t.qualified}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {row.position}º {messages.competition.group} {groups[row.groupIndex]?.name}
                  </TableCell>
                  <TableCell className="text-center">{row.played}</TableCell>
                  <TableCell className="text-center">{row.wins}</TableCell>
                  <TableCell className="hidden text-center sm:table-cell">
                    {row.pointsFor}:{row.pointsAgainst}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
