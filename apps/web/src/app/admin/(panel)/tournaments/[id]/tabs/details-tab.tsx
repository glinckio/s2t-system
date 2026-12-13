'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { AddressFields } from '@/components/admin/address-fields';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { DocumentUpload } from '@/components/admin/document-upload';
import { Field } from '@/components/admin/field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { qk } from '@/lib/admin-queries';
import type { TournamentDetail } from '@/lib/admin-types';
import { api } from '@/lib/api';
import { fromDateInput, fromDateTimeLocal, toDateInput, toDateTimeLocal } from '@/lib/format';
import { AddressSchema, addressBody, addressValues } from '@/lib/postal-code';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.tournaments;

const Schema = AddressSchema.extend({
  name: z.string().trim().min(3).max(120),
  slug: z
    .string()
    .trim()
    .min(3)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, t.fields.slugHint),
  description: z.string().max(5000),
  location: z.string().max(200),
  date: z.string(),
  firstMatchTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  registrationInstructions: z.string().max(2000),
  registrationDeadline: z.string(),
  paymentDeadline: z.string(),
  rulebookUrl: z.string().nullable(),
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
      ...addressValues(tournament),
      date: toDateInput(tournament.date),
      firstMatchTime: tournament.firstMatchTime,
      registrationInstructions: tournament.registrationInstructions ?? '',
      registrationDeadline: toDateTimeLocal(tournament.registrationDeadline),
      paymentDeadline: toDateTimeLocal(tournament.paymentDeadline),
      rulebookUrl: tournament.rulebookUrl,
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
        ...addressBody(v),
        date: fromDateInput(v.date),
        firstMatchTime: v.firstMatchTime,
        registrationInstructions: v.registrationInstructions || null,
        registrationDeadline: fromDateTimeLocal(v.registrationDeadline),
        paymentDeadline: fromDateTimeLocal(v.paymentDeadline),
        rulebookUrl: v.rulebookUrl,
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
      className="flex max-w-4xl flex-col gap-4"
      onSubmit={form.handleSubmit((v) => save.mutate(v))}
      noValidate
    >
      <FormSection title={t.sections.general} hint={t.sections.generalHint}>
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
          <Field id="d-date" label={t.fields.date} hint={t.fields.dateHint}>
            <Input id="d-date" type="date" {...form.register('date')} />
          </Field>
          <Field id="d-time" label={t.fields.firstMatchTime} hint={t.fields.firstMatchTimeHint}>
            <Input id="d-time" type="time" {...form.register('firstMatchTime')} />
          </Field>
        </div>
      </FormSection>
      <FormSection title={t.sections.address} hint={t.sections.addressHint}>
        <Field id="d-location" label={t.fields.location} hint={t.fields.locationHint}>
          <Input id="d-location" {...form.register('location')} />
        </Field>
        <AddressFields form={form} idPrefix="d" />
      </FormSection>
      <FormSection title={t.sections.public} hint={t.sections.publicHint}>
        <Field id="d-desc" label={t.fields.description}>
          <Textarea id="d-desc" rows={4} {...form.register('description')} />
        </Field>
        <Field id="d-rulebook" label={t.fields.rulebook} hint={t.fields.rulebookHint}>
          <Controller
            control={form.control}
            name="rulebookUrl"
            render={({ field }) => (
              <DocumentUpload
                id="d-rulebook"
                kind="tournament-rulebook"
                value={field.value}
                onChange={field.onChange}
                label={t.fields.rulebook}
              />
            )}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="d-reg-deadline"
            label={t.fields.registrationDeadline}
            hint={t.fields.registrationDeadlineHint}
          >
            <Input
              id="d-reg-deadline"
              type="datetime-local"
              {...form.register('registrationDeadline')}
            />
          </Field>
          <Field
            id="d-pay-deadline"
            label={t.fields.paymentDeadline}
            hint={t.fields.paymentDeadlineHint}
          >
            <Input
              id="d-pay-deadline"
              type="datetime-local"
              {...form.register('paymentDeadline')}
            />
          </Field>
        </div>
        <Field
          id="d-instructions"
          label={t.fields.registrationInstructions}
          hint={t.fields.registrationInstructionsHint}
        >
          <Textarea id="d-instructions" rows={3} {...form.register('registrationInstructions')} />
        </Field>
      </FormSection>

      <div className="surface bg-card/90 sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3 shadow-lg backdrop-blur">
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

/** Titled card that groups related fields (title + hint on the left from lg up). */
function FormSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <section className="surface grid gap-5 rounded-3xl p-5 sm:p-6 lg:grid-cols-[220px_1fr] lg:gap-8">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-muted-foreground text-[13px]">{hint}</p>
      </div>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </section>
  );
}
