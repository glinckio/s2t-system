'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { PlusIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormError } from '@/components/admin/form-error';
import { Field } from '@/components/admin/field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { Tournament } from '@/lib/admin-types';
import { qk } from '@/lib/admin-queries';
import { api } from '@/lib/api';
import { fromDateTimeLocal, slugify } from '@/lib/format';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.tournaments;

const Schema = z.object({
  name: z.string().trim().min(3, 'Mínimo de 3 letras').max(120),
  slug: z
    .string()
    .trim()
    .min(3, 'Mínimo de 3 caracteres')
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, t.fields.slugHint),
  location: z.string().trim().max(200).optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
});
type Values = z.infer<typeof Schema>;

export function NewTournamentDialog() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<Values>({
    resolver: zodResolver(Schema),
    defaultValues: { name: '', slug: '' },
  });
  const [slugTouched, setSlugTouched] = useState(false);

  const create = useApiMutation(
    (v: Values) =>
      api.post<Tournament>('/tournaments', {
        name: v.name,
        slug: v.slug,
        location: v.location || null,
        startsAt: fromDateTimeLocal(v.startsAt ?? ''),
        endsAt: fromDateTimeLocal(v.endsAt ?? ''),
      }),
    {
      invalidate: [qk.tournaments],
      success: t.created,
      onSuccess: (tournament) => {
        setOpen(false);
        form.reset();
        router.push(`/admin/tournaments/${tournament.id}`);
      },
    },
  );

  const { errors } = form.formState;
  const nameField = form.register('name', {
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!slugTouched) form.setValue('slug', slugify(e.target.value));
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button>
            <PlusIcon /> {t.new}
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.new}</DialogTitle>
        </DialogHeader>
        <form
          id="new-tournament"
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit((v) => create.mutate(v))}
          noValidate
        >
          <Field id="t-name" label={t.fields.name} error={errors.name?.message}>
            <Input id="t-name" autoFocus {...nameField} />
          </Field>
          <Field
            id="t-slug"
            label={t.fields.slug}
            hint={t.fields.slugHint}
            error={errors.slug?.message}
          >
            <Input
              id="t-slug"
              {...form.register('slug', { onChange: () => setSlugTouched(true) })}
            />
          </Field>
          <Field id="t-location" label={`${t.fields.location} (${messages.common.optional})`}>
            <Input id="t-location" {...form.register('location')} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="t-start" label={t.fields.startsAt}>
              <Input id="t-start" type="datetime-local" {...form.register('startsAt')} />
            </Field>
            <Field id="t-end" label={t.fields.endsAt}>
              <Input id="t-end" type="datetime-local" {...form.register('endsAt')} />
            </Field>
          </div>
        </form>
        <FormError error={create.error} />
        <DialogFooter>
          <Button type="submit" form="new-tournament" disabled={create.isPending}>
            {create.isPending ? messages.common.saving : messages.common.create}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
