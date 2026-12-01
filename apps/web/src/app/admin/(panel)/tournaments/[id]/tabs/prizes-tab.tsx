'use client';

import type { Prize } from '@s2t/shared';
import { useQueryClient } from '@tanstack/react-query';
import { GiftIcon, PlayIcon, PlusIcon, TrashIcon, TrophyIcon, Undo2Icon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { Field } from '@/components/admin/field';
import { ImageUpload } from '@/components/admin/image-upload';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { qk, usePrizePool, usePrizes } from '@/lib/admin-queries';
import type { TournamentDetail } from '@/lib/admin-types';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { getLiveSocket } from '@/lib/live/socket';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.prizes;
const MAX_DESCRIPTION = 500;

export function PrizesTab({ tournament }: { tournament: TournamentDetail }) {
  const prizes = usePrizes(tournament.id);
  const pool = usePrizePool(tournament.id);
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const invalidate = [qk.prizes(tournament.id)];
  usePrizesSync(tournament.id);

  const create = useApiMutation(
    () =>
      api.post(`/tournaments/${tournament.id}/prizes`, {
        description: description.trim(),
        imageUrl,
        sortOrder: (prizes.data?.length ?? 0) + 1,
      }),
    {
      invalidate,
      success: t.saved,
      onSuccess: () => {
        setDescription('');
        setImageUrl(null);
      },
    },
  );

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground text-sm">{t.intro}</p>
        <p className="text-muted-foreground text-sm">{t.drawHint}</p>
        {pool.data && (
          <p className="text-sm font-medium">
            {t.pool(pool.data.athletes)}{' '}
            {pool.data.eligible !== pool.data.athletes && (
              <span className="text-muted-foreground font-normal">
                {t.poolEligible(pool.data.eligible)}
              </span>
            )}
          </p>
        )}
      </div>

      <form
        className="surface flex flex-col gap-3 rounded-2xl p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (description.trim()) create.mutate(undefined);
        }}
      >
        <h2 className="font-semibold">{t.new}</h2>
        <Field id="prize-new-description" label={t.description}>
          <Textarea
            id="prize-new-description"
            rows={2}
            maxLength={MAX_DESCRIPTION}
            placeholder={t.descriptionPlaceholder}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <ImageUpload kind="prize-image" label={t.image} value={imageUrl} onChange={setImageUrl} />
        <div>
          <Button type="submit" disabled={!description.trim() || create.isPending}>
            <PlusIcon /> {t.add}
          </Button>
        </div>
      </form>

      {prizes.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : prizes.data?.length === 0 ? (
        <p className="text-muted-foreground">{t.empty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {prizes.data?.map((prize) => (
            <PrizeRow
              key={`${prize.id}:${prize.updatedAt}`}
              prize={prize}
              tournamentId={tournament.id}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function PrizeRow({ prize, tournamentId }: { prize: Prize; tournamentId: string }) {
  const [description, setDescription] = useState(prize.description);
  const [imageUrl, setImageUrl] = useState(prize.imageUrl);
  const invalidate = [qk.prizes(tournamentId)];
  const dirty = description.trim() !== prize.description || imageUrl !== prize.imageUrl;
  const drawn = prize.drawnAt !== null;

  const save = useApiMutation(
    () =>
      api.put(`/prizes/${prize.id}`, {
        description: description.trim(),
        imageUrl,
        sortOrder: prize.sortOrder,
      }),
    { invalidate, success: t.saved },
  );
  const remove = useApiMutation(() => api.delete(`/prizes/${prize.id}`), {
    invalidate,
    success: t.deleted,
  });
  const draw = useApiMutation(() => api.post<Prize>(`/prizes/${prize.id}/draw`), {
    invalidate,
    success: t.started,
  });
  const undo = useApiMutation(() => api.delete(`/prizes/${prize.id}/draw`), {
    invalidate,
    success: t.undone,
  });
  const descriptionId = `prize-${prize.id}-description`;

  return (
    <li className="surface flex flex-col gap-3 rounded-2xl p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <GiftIcon className="text-brand-ink mt-1 hidden size-5 shrink-0 sm:block" aria-hidden />
        <div className="flex flex-1 flex-col gap-3">
          <Field id={descriptionId} label={t.description}>
            <Textarea
              id={descriptionId}
              rows={2}
              maxLength={MAX_DESCRIPTION}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <ImageUpload kind="prize-image" label={t.image} value={imageUrl} onChange={setImageUrl} />
        </div>
        <div className="flex gap-2 sm:flex-col sm:items-end">
          <Button
            size="sm"
            disabled={!dirty || !description.trim() || save.isPending}
            onClick={() => save.mutate(undefined)}
          >
            {save.isPending ? messages.common.saving : messages.common.save}
          </Button>
          <ConfirmDialog
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label={messages.common.delete}>
                <TrashIcon />
              </Button>
            }
            title={t.deleteTitle}
            description={messages.common.irreversibleHint}
            destructive
            confirmLabel={messages.common.delete}
            onConfirm={() => remove.mutateAsync(undefined)}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        {drawn ? (
          <>
            <div className="flex items-center gap-3">
              <TrophyIcon className="text-brand-ink size-6 shrink-0" aria-hidden />
              <div className="flex flex-col">
                <span className="text-muted-foreground text-xs">{t.winner}</span>
                <span className="text-lg font-semibold">{prize.winnerName ?? t.winnerRemoved}</span>
                <span className="text-muted-foreground text-xs">
                  {t.drawnAt(formatDateTime(prize.drawnAt))}
                </span>
              </div>
            </div>
            <ConfirmDialog
              trigger={
                <Button variant="outline" size="sm">
                  <Undo2Icon /> {t.undo}
                </Button>
              }
              title={t.undoTitle}
              description={t.undoHint}
              onConfirm={() => undo.mutateAsync(undefined)}
            />
          </>
        ) : (
          <Button disabled={draw.isPending} onClick={() => draw.mutate(undefined)}>
            <PlayIcon /> {draw.isPending ? t.drawing : t.draw}
          </Button>
        )}
      </div>
    </li>
  );
}

/**
 * Keeps the list in sync with changes made anywhere (this tab, another admin, another
 * device): `prize.drawn` / `prizes.changed` on the tournament room → refetch prizes and pot.
 */
function usePrizesSync(tournamentId: string) {
  const queryClient = useQueryClient();
  useEffect(() => {
    const socket = getLiveSocket();
    // Prefix key: also refreshes the pot summary.
    const refresh = () => void queryClient.invalidateQueries({ queryKey: qk.prizes(tournamentId) });
    const onChange = (payload: { tournamentId: string }) => {
      if (payload.tournamentId === tournamentId) refresh();
    };
    const subscribe = () => socket.emit('subscribe', { tournamentId }, () => undefined);
    const onConnect = () => {
      subscribe();
      refresh(); // a draw may have happened while offline
    };
    socket.on('prize.drawn', onChange);
    socket.on('prizes.changed', onChange);
    socket.on('connect', onConnect);
    if (socket.connected) subscribe();
    return () => {
      socket.off('prize.drawn', onChange);
      socket.off('prizes.changed', onChange);
      socket.off('connect', onConnect);
      socket.emit('unsubscribe', { tournamentId }, () => undefined);
    };
  }, [queryClient, tournamentId]);
}
