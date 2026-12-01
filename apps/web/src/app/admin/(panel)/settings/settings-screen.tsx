'use client';

import type { DisplaySettings } from '@s2t/shared';
import { useState } from 'react';
import { Field } from '@/components/admin/field';
import { PageHeader } from '@/components/admin/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { qk, useDisplay, useFeatured, useTournaments } from '@/lib/admin-queries';
import type { TournamentListItem } from '@/lib/admin-types';
import { api } from '@/lib/api';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.settings;

export function SettingsScreen() {
  const tournaments = useTournaments();
  const featured = useFeatured();
  const display = useDisplay();

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <PageHeader title={t.title} description={t.subtitle} />
      {tournaments.data && featured.data && display.data ? (
        <SettingsForm
          tournaments={tournaments.data}
          initialFeatured={featured.data.tournamentId ?? ''}
          initialDisplay={display.data}
        />
      ) : (
        <Skeleton className="h-48 w-full" />
      )}
    </div>
  );
}

/** Rendered only once server data exists, so local state starts from it (no sync effect). */
function SettingsForm({
  tournaments,
  initialFeatured,
  initialDisplay,
}: {
  tournaments: TournamentListItem[];
  initialFeatured: string;
  initialDisplay: DisplaySettings;
}) {
  const [featuredId, setFeaturedId] = useState(initialFeatured);
  const [seconds, setSeconds] = useState(String(initialDisplay.carouselSeconds));
  const secondsValid = /^\d+$/.test(seconds) && Number(seconds) >= 5 && Number(seconds) <= 120;

  const save = useApiMutation(
    async () => {
      await api.put('/settings/featured-tournament', { tournamentId: featuredId || null });
      await api.put('/settings/display', { carouselSeconds: Number(seconds) });
    },
    { invalidate: [qk.featured, qk.display], success: t.saved },
  );

  return (
    <Card>
      <CardContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (secondsValid) save.mutate(undefined);
          }}
        >
          <Field id="s-featured" label={t.featured} hint={t.featuredHint}>
            <NativeSelect
              id="s-featured"
              value={featuredId}
              onChange={(e) => setFeaturedId(e.target.value)}
            >
              <option value="">{t.noFeatured}</option>
              {tournaments.map((tournament) => (
                <option key={tournament.id} value={tournament.id}>
                  {tournament.name} · {messages.tournamentStatus[tournament.status]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field
            id="s-seconds"
            label={t.carouselSeconds}
            error={secondsValid ? undefined : '5 a 120 segundos'}
          >
            <Input
              id="s-seconds"
              type="number"
              min={5}
              max={120}
              value={seconds}
              onChange={(e) => setSeconds(e.target.value)}
            />
          </Field>
          <Button type="submit" className="w-fit" disabled={!secondsValid || save.isPending}>
            {save.isPending ? messages.common.saving : messages.common.save}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
