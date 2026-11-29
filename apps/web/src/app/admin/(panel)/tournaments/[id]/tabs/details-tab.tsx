'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { Field } from '@/components/admin/field';
import { ImageUpload } from '@/components/admin/image-upload';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { qk } from '@/lib/admin-queries';
import type { TournamentDetail } from '@/lib/admin-types';
import { api } from '@/lib/api';
import { fromDateTimeLocal, toDateTimeLocal } from '@/lib/format';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.tournaments;

const Schema = z.object({
  name: z.string().trim().min(3).max(120),
  slug: z
    .string()
    .trim()
    .min(3)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, t.fields.slugHint),
  description: z.string().max(5000),
  location: z.string().max(200),
  startsAt: z.string(),
  endsAt: z.string(),
  bannerUrl: z.string().nullable(),
  registrationInstructions: z.string().max(2000),
});
type Values = z.infer<typeof Schema>;

export function DetailsTab({ tournament }: { tournament: TournamentDetail }) {
  const router = useRouter();
  const form = useForm<Values>({
    resolver: zodResolver(Schema),
    values: {
      name: tournament.name,
      slug: tournament.slug,
      description: tournament.description ?? '',
      location: tournament.location ?? '',
      startsAt: toDateTimeLocal(tournament.startsAt),
      endsAt: toDateTimeLocal(tournament.endsAt),
      bannerUrl: tournament.bannerUrl,
      registrationInstructions: tournament.registrationInstructions ?? '',
    },
  });

  const save = useApiMutation(
    (v: Values) =>
      api.patch(`/tournaments/${tournament.id}`, {
        version: tournament.version,
        name: v.name,
        slug: v.slug,
        description: v.description || null,
        location: v.location || null,
        startsAt: fromDateTimeLocal(v.startsAt),
        endsAt: fromDateTimeLocal(v.endsAt),
        bannerUrl: v.bannerUrl,
        registrationInstructions: v.registrationInstructions || null,
      }),
    { invalidate: [qk.tournament(tournament.id), qk.tournaments], success: messages.common.saved },
  );

  const remove = useApiMutation(() => api.delete(`/tournaments/${tournament.id}`), {
    invalidate: [qk.tournaments],
    success: t.deleted,
    onSuccess: () => router.replace('/admin/tournaments'),
  });

  const { errors, isDirty } = form.formState;

  return (
    <form
      className="flex max-w-2xl flex-col gap-4"
      onSubmit={form.handleSubmit((v) => save.mutate(v))}
      noValidate
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="d-name" label={t.fields.name} error={errors.name?.message}>
          <Input id="d-name" {...form.register('name')} />
        </Field>
        <Field
          id="d-slug"
          label={t.fields.slug}
          hint={t.fields.slugHint}
          error={errors.slug?.message}
        >
          <Input id="d-slug" {...form.register('slug')} />
        </Field>
        <Field id="d-location" label={t.fields.location}>
          <Input id="d-location" {...form.register('location')} />
        </Field>
        <div />
        <Field id="d-start" label={t.fields.startsAt}>
          <Input id="d-start" type="datetime-local" {...form.register('startsAt')} />
        </Field>
        <Field id="d-end" label={t.fields.endsAt}>
          <Input id="d-end" type="datetime-local" {...form.register('endsAt')} />
        </Field>
      </div>
      <Field id="d-desc" label={t.fields.description}>
        <Textarea id="d-desc" rows={4} {...form.register('description')} />
      </Field>
      <Field
        id="d-instructions"
        label={t.fields.registrationInstructions}
        hint={t.fields.registrationInstructionsHint}
      >
        <Textarea id="d-instructions" rows={3} {...form.register('registrationInstructions')} />
      </Field>
      <Field id="d-banner" label={t.fields.banner}>
        <Controller
          control={form.control}
          name="bannerUrl"
          render={({ field }) => (
            <ImageUpload
              kind="tournament-banner"
              label={t.fields.banner}
              value={field.value}
              onChange={(url) => field.onChange(url)}
            />
          )}
        />
      </Field>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <Button type="submit" disabled={!isDirty || save.isPending}>
          {save.isPending ? messages.common.saving : messages.common.save}
        </Button>
        {tournament.status === 'DRAFT' && (
          <ConfirmDialog
            trigger={
              <Button type="button" variant="destructive">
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
    </form>
  );
}
