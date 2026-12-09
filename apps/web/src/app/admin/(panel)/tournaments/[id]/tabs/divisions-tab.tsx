'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  type Category,
  type CompetitionFormat,
  DivisionRules,
  hasBracket,
  hasGroupStage,
  type Modality,
  PLAYABLE_FORMATS,
} from '@s2t/shared';
import { PencilIcon, PlusIcon, TrashIcon } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { FormError } from '@/components/admin/form-error';
import { Field } from '@/components/admin/field';
import { ImageUpload } from '@/components/admin/image-upload';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { qk, useCourts, useDivisions } from '@/lib/admin-queries';
import type { Division, TournamentDetail } from '@/lib/admin-types';
import { api } from '@/lib/api';
import { describeFormat, rulesSummary } from '@/lib/division-summary';
import {
  divisionLabel,
  formatMoney,
  fromMoneyInput,
  MONEY_INPUT,
  toMoneyInput,
} from '@/lib/format';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.divisions;

const FORMATS: CompetitionFormat[] = [
  'GROUPS_KNOCKOUT',
  'ROUND_ROBIN',
  'SINGLE_ELIMINATION',
  'DOUBLE_ELIMINATION',
];

const Form = z
  .object({
    format: z.enum(FORMATS as [CompetitionFormat, ...CompetitionFormat[]]),
    maxTeams: z.coerce.number().int().min(2).max(128),
    modality: z.enum(['DUO', 'QUARTET']),
    category: z.enum(['FEMALE', 'MALE', 'MIXED']),
    groupCount: z.coerce.number().int().min(1).max(32),
    qualifiers: z.coerce.number().int().min(2).max(64),
    groupBestOf: z.coerce.number(),
    groupTieBreakPoints: z.coerce.number().int().min(1).max(99),
    knockoutBestOf: z.coerce.number(),
    knockoutTieBreakPoints: z.coerce.number().int().min(1).max(99),
    maxReserves: z.coerce.number().int().min(0).max(10),
    estimatedMatchMinutes: z.coerce.number().int().min(5).max(240),
    courtIds: z.array(z.string()),
    bannerUrl: z.string().min(1, messages.admin.divisions.fields.bannerRequired),
    entryFee: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || MONEY_INPUT.test(v),
        messages.admin.divisions.fields.entryFeeInvalid,
      ),
  })
  .refine((v) => v.format !== 'GROUPS_KNOCKOUT' || v.qualifiers <= v.maxTeams, {
    message: messages.admin.divisions.qualifiersOverMax,
    path: ['qualifiers'],
  });
type FormInput = z.input<typeof Form>;
type FormValues = z.output<typeof Form>;

function toRules(v: FormValues): DivisionRules {
  const matchRules = (bestOf: number, tieBreakPoints: number) => ({
    bestOf,
    setPoints: 21,
    tieBreakPoints,
  });
  return DivisionRules.parse({
    format: v.format,
    maxTeams: v.maxTeams,
    maxReserves: v.modality === 'QUARTET' ? v.maxReserves : 0,
    groupStage:
      v.format === 'GROUPS_KNOCKOUT'
        ? { groupCount: v.groupCount, qualifiers: v.qualifiers }
        : undefined,
    groupMatchRules: matchRules(v.groupBestOf, v.groupTieBreakPoints),
    knockoutMatchRules: hasBracket(v.format)
      ? matchRules(v.knockoutBestOf, v.knockoutTieBreakPoints)
      : undefined,
    estimatedMatchMinutes: v.estimatedMatchMinutes,
  });
}

function toForm(d?: Division): FormInput {
  return {
    format: d?.rules.format ?? 'GROUPS_KNOCKOUT',
    maxTeams: d?.rules.maxTeams ?? 16,
    modality: d?.modality ?? 'DUO',
    category: d?.category ?? 'MIXED',
    groupCount: d?.rules.groupStage?.groupCount ?? 2,
    qualifiers: d?.rules.groupStage?.qualifiers ?? 4,
    groupBestOf: d?.rules.groupMatchRules.bestOf ?? 1,
    groupTieBreakPoints: d?.rules.groupMatchRules.tieBreakPoints ?? 15,
    knockoutBestOf: d?.rules.knockoutMatchRules?.bestOf ?? 3,
    knockoutTieBreakPoints: d?.rules.knockoutMatchRules?.tieBreakPoints ?? 15,
    maxReserves: d?.rules.maxReserves ?? 0,
    estimatedMatchMinutes: d?.rules.estimatedMatchMinutes ?? 40,
    courtIds: d?.courts?.map((c) => c.courtId) ?? [],
    bannerUrl: d?.bannerUrl ?? '',
    entryFee: toMoneyInput(d?.entryFeeCents),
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
              <Card key={division.id} className="overflow-hidden pt-0">
                <div className="bg-brand relative aspect-[16/6]">
                  {division.bannerUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- uploaded banner photo
                    <img
                      src={division.bannerUrl}
                      alt=""
                      loading="lazy"
                      className="absolute inset-0 size-full object-cover"
                    />
                  ) : (
                    <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-white/90">
                      {t.fields.bannerRequired}
                    </p>
                  )}
                </div>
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
                  {rulesSummary(r).map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                  {division.entryFeeCents != null && (
                    <p>
                      {t.fields.entryFee(division.modality)}: {formatMoney(division.entryFeeCents)}
                    </p>
                  )}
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
  const courts = useCourts(tournamentId);
  const invalidate = [
    qk.divisions(tournamentId),
    qk.tournament(tournamentId),
    qk.courts(tournamentId),
    qk.matches(tournamentId),
  ];

  const save = useApiMutation(
    (v: FormValues) =>
      division
        ? api.patch(`/divisions/${division.id}`, {
            version: division.version,
            // After the draw the rules are locked, but the courts can still change.
            ...(locked ? {} : { rules: toRules(v) }),
            courtIds: v.courtIds,
            bannerUrl: v.bannerUrl,
            entryFeeCents: fromMoneyInput(v.entryFee),
          })
        : api.post(`/tournaments/${tournamentId}/divisions`, {
            modality: v.modality,
            category: v.category,
            rules: toRules(v),
            bannerUrl: v.bannerUrl,
            entryFeeCents: fromMoneyInput(v.entryFee),
            courtIds: v.courtIds,
          }),
    { invalidate, success: t.saved, onSuccess: onClose },
  );

  const [
    format,
    modality,
    maxTeamsRaw,
    groupCountRaw,
    qualifiersRaw,
    groupBestOfRaw,
    knockoutBestOfRaw,
    courtIdsRaw,
    minutesRaw,
  ] = useWatch({
    control: form.control,
    name: [
      'format',
      'modality',
      'maxTeams',
      'groupCount',
      'qualifiers',
      'groupBestOf',
      'knockoutBestOf',
      'courtIds',
      'estimatedMatchMinutes',
    ],
  });
  const playable = PLAYABLE_FORMATS.includes(format);
  const summary = describeFormat({
    format,
    groupCount: Number(groupCountRaw),
    qualifiers: Number(qualifiersRaw),
    maxTeams: Number(maxTeamsRaw),
    courts: courtIdsRaw?.length ?? 0,
    minutes: Number(minutesRaw),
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
              <Field id="dv-max" label={t.fields.maxTeams} hint={t.fields.maxTeamsHint}>
                <Input id="dv-max" type="number" min={2} {...form.register('maxTeams')} />
              </Field>
              {modality === 'QUARTET' && (
                <Field id="dv-res" label={t.fields.maxReserves} hint={t.fields.maxReservesHint}>
                  <Input id="dv-res" type="number" min={0} {...form.register('maxReserves')} />
                </Field>
              )}
            </Section>

            <Section title={t.sections.format} hint={t.formatHints[format]} wide>
              <Field id="dv-format" label={t.fields.format}>
                <NativeSelect id="dv-format" {...form.register('format')}>
                  {FORMATS.map((f) => (
                    <option key={f} value={f}>
                      {t.formats[f]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </Section>

            {playable && hasGroupStage(format) && (
              <Section title={t.sections.groups}>
                {format === 'GROUPS_KNOCKOUT' && (
                  <Field id="dv-groups" label={t.fields.groupCount} hint={t.fields.groupCountHint}>
                    <Input id="dv-groups" type="number" min={1} {...form.register('groupCount')} />
                  </Field>
                )}
                <Field
                  id="dv-gbo"
                  label={
                    format === 'ROUND_ROBIN' ? t.fields.roundRobinBestOf : t.fields.groupBestOf
                  }
                  hint={t.setPointsNote}
                >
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
            )}

            {playable && hasBracket(format) && (
              <Section title={t.sections.knockout}>
                {format === 'GROUPS_KNOCKOUT' && (
                  <Field id="dv-q" label={t.fields.qualifiers} hint={t.fields.qualifiersHint}>
                    <Input id="dv-q" type="number" min={2} {...form.register('qualifiers')} />
                  </Field>
                )}
                <Field id="dv-kbo" label={t.fields.knockoutBestOf} hint={t.setPointsNote}>
                  <NativeSelect id="dv-kbo" {...form.register('knockoutBestOf')}>
                    {[1, 3, 5].map((n) => (
                      <option key={n} value={n}>
                        {t.bestOf[n]}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                {knockoutBestOf > 1 && (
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
            )}
          </fieldset>
          {/* Fee and banner can change at any time (even after the draw). */}
          <Field
            id="dv-fee"
            label={t.fields.entryFee(modality)}
            hint={t.fields.entryFeeHint}
            error={form.formState.errors.entryFee?.message}
          >
            <div className="relative">
              <span className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm">
                R$
              </span>
              <Input
                id="dv-fee"
                inputMode="decimal"
                placeholder="150,00"
                className="pl-10"
                {...form.register('entryFee')}
              />
            </div>
          </Field>
          <Field
            id="dv-banner"
            label={t.fields.banner}
            hint={t.fields.bannerHint}
            error={form.formState.errors.bannerUrl?.message}
          >
            <Controller
              control={form.control}
              name="bannerUrl"
              render={({ field }) => (
                <ImageUpload
                  kind="division-banner"
                  label={t.fields.banner}
                  value={field.value || null}
                  onChange={(url) => field.onChange(url ?? '')}
                />
              )}
            />
          </Field>
          <Section title={t.sections.schedule}>
            <div className="flex flex-col gap-2 sm:col-span-2">
              <p className="text-sm font-medium">{t.fields.courts}</p>
              {(courts.data ?? []).length === 0 ? (
                <p className="text-muted-foreground text-xs">{t.fields.noCourts}</p>
              ) : (
                <Controller
                  control={form.control}
                  name="courtIds"
                  render={({ field }) => (
                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                      {(courts.data ?? []).map((court) => (
                        <label key={court.id} className="flex items-center gap-2 text-sm">
                          <Checkbox
                            checked={field.value.includes(court.id)}
                            onCheckedChange={(checked) =>
                              field.onChange(
                                checked
                                  ? [...field.value, court.id]
                                  : field.value.filter((id) => id !== court.id),
                              )
                            }
                          />
                          {court.name}
                        </label>
                      ))}
                    </div>
                  )}
                />
              )}
              <p className="text-muted-foreground text-xs">{t.fields.courtsHint}</p>
            </div>
            <fieldset disabled={locked} className="contents">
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
            </fieldset>
          </Section>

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
          {!playable && <p className="text-muted-foreground mr-auto text-sm">{t.notAvailable}</p>}
          <Button type="submit" form="division-form" disabled={!playable || save.isPending}>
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
  wide = false,
  children,
}: {
  title: string;
  hint?: string;
  /** One column (long selects). */
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      </div>
      <div className={wide ? 'grid gap-4' : 'grid gap-4 sm:grid-cols-2'}>{children}</div>
    </section>
  );
}
