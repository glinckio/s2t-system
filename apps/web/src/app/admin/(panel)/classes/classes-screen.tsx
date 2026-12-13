'use client';

import { monthKeyOf } from '@s2t/domain';
import type { TrainingClass, TrainingClassRequest } from '@s2t/shared';
import {
  CalendarDaysIcon,
  ClockIcon,
  MapPinIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from 'lucide-react';
import { type FormEvent, type ReactElement, useState } from 'react';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { Field } from '@/components/admin/field';
import { FormError } from '@/components/admin/form-error';
import { MoneyInput, parseMoney } from '@/components/admin/money-input';
import { PageHeader } from '@/components/admin/page-header';
import { Badge } from '@/components/ui/badge';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { qk, useFinanceSummary, useStudents, useTrainingClasses } from '@/lib/admin-queries';
import { api } from '@/lib/api';
import { formatMoney, toMoneyInput } from '@/lib/format';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const tr = messages.admin.training;
const t = tr.classes;

/** "Ter · Qui" */
export const weekdaysLabel = (days: number[]) => days.map((d) => tr.weekdays[d]).join(' · ');

/** "19:00–20:30" */
export const timeLabel = (c: { startTime: string; endTime: string | null }) =>
  c.endTime ? `${c.startTime}–${c.endTime}` : c.startTime;

export function ClassesScreen() {
  const classes = useTrainingClasses();
  const students = useStudents();
  // Venue name lives in the bookkeeping settings.
  const summary = useFinanceSummary(monthKeyOf(new Date()));
  const venue = summary.data?.settings.venueName;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t.title}
        description={
          <>
            {t.subtitle}
            {venue && (
              <span className="text-foreground mt-1 flex items-center gap-1 font-medium">
                <MapPinIcon className="size-3.5" aria-hidden /> {t.venue(venue)}
              </span>
            )}
          </>
        }
        actions={
          <ClassDialog
            trigger={
              <Button>
                <PlusIcon /> {t.new}
              </Button>
            }
          />
        }
      />
      {classes.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : !classes.data?.length ? (
        <div className="surface flex flex-col items-center gap-1 rounded-2xl px-6 py-12 text-center">
          <CalendarDaysIcon className="text-muted-foreground mb-2 size-8" aria-hidden />
          <p className="font-semibold">{t.empty}</p>
          <p className="text-muted-foreground text-sm">{t.emptyHint}</p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {classes.data.map((c) => (
            <ClassCard
              key={c.id}
              trainingClass={c}
              studentNames={(students.data ?? [])
                .filter((s) => s.active && s.classIds.includes(c.id))
                .map((s) => s.name)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function ClassCard({
  trainingClass: c,
  studentNames,
}: {
  trainingClass: TrainingClass;
  studentNames: string[];
}) {
  const remove = useApiMutation(() => api.delete(`/training-classes/${c.id}`), {
    invalidate: [qk.training],
    success: tr.deleted,
  });

  return (
    <li className={`surface flex flex-col gap-3 rounded-2xl p-4 ${c.active ? '' : 'opacity-70'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="truncate font-semibold">{c.name}</h2>
          <p className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="flex items-center gap-1">
              <CalendarDaysIcon className="size-3.5" aria-hidden /> {weekdaysLabel(c.weekdays)}
            </span>
            <span className="flex items-center gap-1">
              <ClockIcon className="size-3.5" aria-hidden /> {timeLabel(c)}
            </span>
          </p>
        </div>
        {!c.active && <Badge variant="secondary">{tr.inactive}</Badge>}
      </div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{t.studentCount(c.studentCount)}</span>
        <span className="text-muted-foreground">
          {formatMoney(c.courtCostCents)}
          {tr.perMonth}
        </span>
      </div>
      <p className="text-muted-foreground line-clamp-3 text-xs">
        {studentNames.length ? studentNames.join(', ') : t.noStudents}
      </p>
      <div className="mt-auto flex justify-end gap-1">
        <ClassDialog
          trainingClass={c}
          trigger={
            <Button size="sm" variant="ghost">
              <PencilIcon /> {messages.common.edit}
            </Button>
          }
        />
        <ConfirmDialog
          title={t.deleteTitle(c.name)}
          description={t.deleteHint}
          confirmLabel={messages.common.delete}
          destructive
          onConfirm={() => remove.mutateAsync(undefined)}
          trigger={
            <Button size="sm" variant="ghost" aria-label={messages.common.delete}>
              <TrashIcon />
            </Button>
          }
        />
      </div>
    </li>
  );
}

function ClassDialog({
  trainingClass,
  trigger,
}: {
  trainingClass?: TrainingClass;
  trigger: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const initial = () => ({
    name: trainingClass?.name ?? '',
    weekdays: trainingClass?.weekdays ?? [],
    startTime: trainingClass?.startTime ?? '',
    endTime: trainingClass?.endTime ?? '',
    courtCost: toMoneyInput(trainingClass?.courtCostCents ?? 0),
    active: trainingClass?.active ?? true,
    notes: trainingClass?.notes ?? '',
  });
  const [form, setForm] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const save = useApiMutation(
    (body: TrainingClassRequest) =>
      trainingClass
        ? api.put(`/training-classes/${trainingClass.id}`, body)
        : api.post('/training-classes', body),
    { invalidate: [qk.training], success: tr.saved, onSuccess: () => setOpen(false) },
  );

  const courtCostCents = parseMoney(form.courtCost);
  const errors = {
    name: !form.name.trim() ? t.nameRequired : undefined,
    weekdays: form.weekdays.length === 0 ? t.daysRequired : undefined,
    startTime: !form.startTime ? t.timeRequired : undefined,
    courtCost: courtCostCents === null ? tr.moneyInvalid : undefined,
  };
  const shown = (error: string | undefined) => (submitted ? error : undefined);

  function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean) || courtCostCents === null) return;
    save.mutate({
      name: form.name.trim(),
      weekdays: form.weekdays,
      startTime: form.startTime,
      endTime: form.endTime || null,
      courtCostCents,
      active: form.active,
      notes: form.notes.trim() || null,
    });
  }

  const formId = `class-${trainingClass?.id ?? 'new'}`;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setForm(initial());
          setSubmitted(false);
          save.reset();
        }
      }}
    >
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{trainingClass ? t.edit : t.new}</DialogTitle>
        </DialogHeader>
        <form id={formId} className="flex flex-col gap-4" onSubmit={submit} noValidate>
          <Field id={`${formId}-name`} label={t.name} error={shown(errors.name)}>
            <Input
              id={`${formId}-name`}
              placeholder={t.namePlaceholder}
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
            />
          </Field>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">{t.days}</legend>
            <div className="flex flex-wrap gap-1.5">
              {tr.weekdays.map((label, day) => {
                const on = form.weekdays.includes(day);
                return (
                  <Button
                    key={label}
                    type="button"
                    size="sm"
                    variant={on ? 'default' : 'outline'}
                    aria-pressed={on}
                    title={tr.weekdaysLong[day]}
                    onClick={() =>
                      set(
                        'weekdays',
                        on
                          ? form.weekdays.filter((d) => d !== day)
                          : [...form.weekdays, day].sort((a, b) => a - b),
                      )
                    }
                  >
                    {label}
                  </Button>
                );
              })}
            </div>
            {shown(errors.weekdays) && (
              <p className="text-destructive text-xs" role="alert">
                {errors.weekdays}
              </p>
            )}
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            <Field id={`${formId}-start`} label={t.start} error={shown(errors.startTime)}>
              <Input
                id={`${formId}-start`}
                type="time"
                value={form.startTime}
                onChange={(e) => set('startTime', e.target.value)}
              />
            </Field>
            <Field id={`${formId}-end`} label={`${t.end} (${messages.common.optional})`}>
              <Input
                id={`${formId}-end`}
                type="time"
                value={form.endTime}
                onChange={(e) => set('endTime', e.target.value)}
              />
            </Field>
          </div>
          <Field
            id={`${formId}-court`}
            label={t.courtCost}
            hint={t.courtCostHint}
            error={shown(errors.courtCost)}
          >
            <MoneyInput
              id={`${formId}-court`}
              value={form.courtCost}
              onChange={(e) => set('courtCost', e.target.value)}
            />
          </Field>
          <Field id={`${formId}-notes`} label={`${tr.notes} (${messages.common.optional})`}>
            <Textarea
              id={`${formId}-notes`}
              rows={2}
              maxLength={1000}
              value={form.notes}
              onChange={(e) => set('notes', e.target.value)}
            />
          </Field>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span className="flex flex-col">
              <span className="font-medium">{tr.active}</span>
              <span className="text-muted-foreground text-xs">{t.activeHint}</span>
            </span>
            <Switch checked={form.active} onCheckedChange={(v) => set('active', v)} />
          </label>
        </form>
        <FormError error={save.error} />
        <DialogFooter>
          <Button type="submit" form={formId} disabled={save.isPending}>
            {save.isPending ? messages.common.saving : messages.common.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
