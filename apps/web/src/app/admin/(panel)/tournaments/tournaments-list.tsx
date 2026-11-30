'use client';

import { StarIcon } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { qk, useFeatured, useTournaments } from '@/lib/admin-queries';
import { api } from '@/lib/api';
import { formatEventDate } from '@/lib/format';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';
import { NewTournamentDialog } from './new-tournament-dialog';
import { StatusBadge } from './status-badge';

const t = messages.admin.tournaments;

export function TournamentsList() {
  const tournaments = useTournaments();
  const featured = useFeatured();
  const setFeatured = useApiMutation(
    (tournamentId: string | null) => api.put('/settings/featured-tournament', { tournamentId }),
    { invalidate: [qk.featured], success: t.featuredUpdated },
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-3xl font-medium tracking-tight sm:text-4xl">{t.title}</h1>
        <NewTournamentDialog />
      </div>

      {tournaments.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : tournaments.data?.length === 0 ? (
        <p className="text-muted-foreground">{t.empty}</p>
      ) : (
        <div className="surface overflow-x-auto rounded-2xl">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.fields.name}</TableHead>
                <TableHead>{messages.admin.teams.status}</TableHead>
                <TableHead className="hidden sm:table-cell">{t.fields.date}</TableHead>
                <TableHead className="hidden sm:table-cell">
                  {messages.admin.tournaments.tabs.divisions}
                </TableHead>
                <TableHead className="text-right">{messages.common.actions}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tournaments.data?.map((tournament) => {
                const isFeatured = featured.data?.tournamentId === tournament.id;
                return (
                  <TableRow key={tournament.id}>
                    <TableCell>
                      <Link
                        href={`/admin/tournaments/${tournament.id}`}
                        className="font-medium hover:underline"
                      >
                        {tournament.name}
                      </Link>
                      {isFeatured && (
                        <Badge variant="secondary" className="ml-2">
                          <StarIcon /> {t.featured}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={tournament.status} />
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {formatEventDate(tournament.date, 'short')}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {tournament._count.divisions}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={setFeatured.isPending}
                        onClick={() => setFeatured.mutate(isFeatured ? null : tournament.id)}
                      >
                        {isFeatured ? t.unsetFeatured : t.setFeatured}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
