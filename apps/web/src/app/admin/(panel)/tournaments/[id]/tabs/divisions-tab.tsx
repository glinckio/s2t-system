'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type Category, DivisionRules, type Modality } from '@s2t/shared';
import { PencilIcon, PlusIcon, TrashIcon } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { FormError } from '@/components/admin/form-error';
import { Field } from '@/components/admin/field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { qk, useDivisions } from '@/lib/admin-queries';
import type { Division, TournamentDetail } from '@/lib/admin-types';
import { api } from '@/lib/api';
import { describeFormat } from '@/lib/division-summary';
import { divisionLabel } from '@/lib/format';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.divisions;

const Form = z.object({
  modality: z.enum(['DUO', 'QUARTET']),
  category: z.enum(['FEMALE', 'MALE', 'MIXED']),
  groupCount: z.coerce.number().int().min(1).max(32),
  qualifiersPerGroup: z.coerce.number().int().min(0).max(16),
  groupBestOf: z.coerce.number(),
  groupTieBreakPoints: z.coerce.number().int().min(1).max(99),
  knockoutBestOf: z.coerce.number(),
  knockoutTieBreakPoints: z.coerce.number().int().min(1).max(99),
  maxReserves: z.coerce.number().int().min(0).max(10),
  estimatedMatchMinutes: z.coerce.number().int().min(5).max(240),
});
type FormInput = z.input<typeof Form>;
type FormValues = z.output<typeof Form>;

function toRules(v: FormValues): DivisionRules {
  return DivisionRules.parse({
    maxReserves: v.modality === 'QUARTET' ? v.maxReserves : 0,
    groupStage: { groupCount: v.groupCount, qualifiersPerGroup: v.qualifiersPerGroup },
    groupMatchRules: {
      bestOf: v.groupBestOf,
      setPoints: 21,
      tieBreakPoints: v.groupTieBreakPoints,
    },
    knockoutMatchRules:
      v.qualifiersPerGroup > 0
        ? { bestOf: v.knockoutBestOf, setPoints: 21, tieBreakPoints: v.knockoutTieBreakPoints }
        : undefined,
    estimatedMatchMinutes: v.estimatedMatchMinutes,
  });
}

function toForm(d?: Division): FormInput {
  return {
    modality: d?.modality ?? 'DUO',
    category: d?.category ?? 'MIXED',
    groupCount: d?.rules.groupStage.groupCount ?? 1,
    qualifiersPerGroup: d?.rules.groupStage.qualifiersPerGroup ?? 0,
    groupBestOf: d?.rules.groupMatchRules.bestOf ?? 1,
    groupTieBreakPoints: d?.rules.groupMatchRules.tieBreakPoints ?? 15,
    knockoutBestOf: d?.rules.knockoutMatchRules?.bestOf ?? 3,
    knockoutTieBreakPoints: d?.rules.knockoutMatchRules?.tieBreakPoints ?? 15,
    maxReserves: d?.rules.maxReserves ?? 0,
    estimatedMatchMinutes: d?.rules.estimatedMatchMinutes ?? 40,
  };
}

export function DivisionsTab({ tournament }: { tournament: TournamentDetail }) {
  const divisions = useDivisions(tournament.id);
  const [editing, setEditing] = useState<Division | 'new' | null>(null);
  const invalidate = [qk.divisions(tournament.id), qk.tournament(tournament.id)];
  const remove = useApiMutation((id: string) => api.delete(`/divisions/${id}`), {
    invalidate,
    success: t.deleted,
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing('new')}>
          <PlusIcon /> {t.new}
        </Button>
      </div>
      {divisions.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : divisions.data?.length === 0 ? (
        <p className="text-muted-foreground">{t.empty}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {divisions.data?.map((division) => {
            const r = division.rules;
            const locked = (division._count?.matches ?? 0) > 0;
            return (
              <Card key={division.id}>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle>{divisionLabel(division)}</CardTitle>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={messages.common.edit}
                      onClick={() => setEditing(division)}
                    >
                      <PencilIcon />
                    </Button>
                    {!locked && (division._count?.teams ?? 0) === 0 && (
                      <ConfirmDialog
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={messages.common.delete}
                          >
                            <TrashIcon />
                          </Button>
                        }
                        title={t.deleteTitle}
                        destructive
                        confirmLabel={messages.common.delete}
                        onConfirm={() => remove.mutateAsync(division.id)}
                      />
                    )}
                  </div>
                </CardHeader>
                <CardContent className="text-muted-foreground flex flex-col gap-1 text-sm">
                  <p>{t.summary(r.groupStage.groupCount, r.groupStage.qualifiersPerGroup)}</p>
                  <p>
                    {messages.competition.groupStage}: {t.bestOf[r.groupMatchRules.bestOf]}
                    {r.knockoutMatchRules &&
                      ` · ${messages.competition.knockout}: ${t.bestOf[r.knockoutMatchRules.bestOf]}`}
                  </p>
                  <p>
                    <Badge variant="secondary">
                      {division._count?.teams ?? 0} {t.teams}
                    </Badge>
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      {editing && (
        <DivisionDialog
          tournamentId={tournament.id}
          division={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function DivisionDialog({
  tournamentId,
  division,
  onClose,
}: {
  tournamentId: string;
  division: Division | undefined;
  onClose: () => void;
}) {
  const form = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(Form),
    defaultValues: toForm(division),
  });
  const locked = (division?._count?.matches ?? 0) > 0;
  const invalidate = [qk.divisions(tournamentId), qk.tournament(tournamentId)];

  const save = useApiMutation(
    (v: FormValues) =>
      division
        ? api.patch(`/divisions/${division.id}`, { version: division.version, rules: toRules(v) })
        : api.post(`/tournaments/${tournamentId}/divisions`, {
            modality: v.modality,
            category: v.category,
            rules: toRules(v),
          }),
    { invalidate, success: t.saved, onSuccess: onClose },
  );

  const [modality, groupCountRaw, qualifiersRaw, groupBestOfRaw, knockoutBestOfRaw] = useWatch({
    control: form.control,
    name: ['modality', 'groupCount', 'qualifiersPerGroup', 'groupBestOf', 'knockoutBestOf'],
  });
  const qualifiers = Number(qualifiersRaw);
  const summary = describeFormat({
    groupCount: Number(groupCountRaw),
    qualifiersPerGroup: qualifiers,
    teams: division?._count?.teams,
  });
  const groupBestOf = Number(groupBestOfRaw);
  const knockoutBestOf = Number(knockoutBestOfRaw);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{division ? divisionLabel(division) : t.new}</DialogTitle>
        </DialogHeader>
        {locked && <p className="text-muted-foreground text-sm">{t.locked}</p>}
        <form
          id="division-form"
          className="flex flex-col gap-6"
          onSubmit={form.handleSubmit((v) => save.mutate(v))}
          noValidate
        >
          <fieldset disabled={locked} className="contents">
            <Section title={t.sections.who}>
              <Field id="dv-modality" label={t.fields.modality}>
                {/* Modality/category are fixed after creation: offer only the current value
                    (a disabled field would be submitted as undefined). */}
                <NativeSelect id="dv-modality" {...form.register('modality')}>
                  {(division ? [division.modality] : (['DUO', 'QUARTET'] as Modality[])).map(
                    (m) => (
                      <option key={m} value={m}>
                        {messages.modality[m]}
                      </option>
                    ),
                  )}
                </NativeSelect>
              </Field>
              <Field id="dv-category" label={t.fields.category}>
                <NativeSelect id="dv-category" {...form.register('category')}>
                  {(division
                    ? [division.category]
                    : (['MIXED', 'MALE', 'FEMALE'] as Category[])
                  ).map((c) => (
                    <option key={c} value={c}>
                      {messages.category[c]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              {modality === 'QUARTET' && (
                <Field id="dv-res" label={t.fields.maxReserves} hint={t.fields.maxReservesHint}>
                  <Input id="dv-res" type="number" min={0} {...form.register('maxReserves')} />
                </Field>
              )}
            </Section>

            <Section title={t.sections.groups} hint={t.sections.groupsHint}>
              <Field id="dv-groups" label={t.fields.groupCount} hint={t.fields.groupCountHint}>
                <Input id="dv-groups" type="number" min={1} {...form.register('groupCount')} />
              </Field>
              <Field id="dv-gbo" label={t.fields.groupBestOf} hint={t.setPointsNote}>
                <NativeSelect id="dv-gbo" {...form.register('groupBestOf')}>
                  {[1, 3, 5].map((n) => (
                    <option key={n} value={n}>
                      {t.bestOf[n]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              {groupBestOf > 1 && (
                <Field id="dv-gtb" label={t.fields.tieBreakPoints} hint={t.fields.tieBreakHint}>
                  <Input
                    id="dv-gtb"
                    type="number"
                    min={1}
                    {...form.register('groupTieBreakPoints')}
                  />
                </Field>
              )}
            </Section>

            <Section title={t.sections.knockout} hint={t.sections.knockoutHint}>
              <Field id="dv-q" label={t.fields.qualifiersPerGroup} hint={t.fields.qualifiersHint}>
                <Input id="dv-q" type="number" min={0} {...form.register('qualifiersPerGroup')} />
              </Field>
              {qualifiers > 0 && (
                <Field id="dv-kbo" label={t.fields.knockoutBestOf} hint={t.setPointsNote}>
                  <NativeSelect id="dv-kbo" {...form.register('knockoutBestOf')}>
                    {[1, 3, 5].map((n) => (
                      <option key={n} value={n}>
                        {t.bestOf[n]}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              )}
              {qualifiers > 0 && knockoutBestOf > 1 && (
                <Field id="dv-ktb" label={t.fields.tieBreakPoints} hint={t.fields.tieBreakHint}>
                  <Input
                    id="dv-ktb"
                    type="number"
                    min={1}
                    {...form.register('knockoutTieBreakPoints')}
                  />
                </Field>
              )}
            </Section>

            <Section title={t.sections.schedule}>
              <Field
                id="dv-min"
                label={t.fields.estimatedMatchMinutes}
                hint={t.fields.estimatedMatchMinutesHint}
              >
                <Input
                  id="dv-min"
                  type="number"
                  min={5}
                  {...form.register('estimatedMatchMinutes')}
                />
              </Field>
            </Section>
          </fieldset>

          {summary.length > 0 && (
            <div className="bg-muted/50 rounded-lg border p-4" aria-live="polite">
              <p className="mb-1 text-sm font-semibold">{t.sections.summary}</p>
              <ul className="text-muted-foreground flex flex-col gap-1 text-sm">
                {summary.map((line) => (
                  <li
                    key={line}
                    className={line.startsWith('Atenção') ? 'text-destructive font-medium' : ''}
                  >
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </form>
        <FormError error={save.error} />
        <DialogFooter>
          <Button type="submit" form="division-form" disabled={locked || save.isPending}>
            {save.isPending ? messages.common.saving : messages.common.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Titled block of fields inside the division dialog. */
function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}
