'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { rosterSizeLimits } from '@s2t/domain';
import {
  ContactInput,
  type FeaturedResponse,
  type Gender,
  PlayerInput,
  type PublicDivision,
} from '@s2t/shared';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2Icon, PlusIcon, TrashIcon } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Field } from '@/components/admin/field';
import { FormError } from '@/components/admin/form-error';
import { ImageUpload } from '@/components/admin/image-upload';
import { Turnstile, TURNSTILE_SITE_KEY } from '@/components/public/turnstile';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { divisionLabel } from '@/lib/format';
import { messages } from '@/messages/pt-BR';

const t = messages.register;

const Schema = z.object({
  divisionId: z.string().min(1, t.required),
  /** Quartet only (validated in submit): a duo is named after its two players. */
  teamName: z.string().trim().max(80),
  crestUrl: z.string().nullable(),
  players: z.array(
    PlayerInput.extend({
      name: z.string().trim().min(1, t.required).max(80),
      photoUrl: z.string().nullable(),
    }),
  ),
  contact: ContactInput.extend({
    name: z.string().trim().min(1, t.required).max(80),
    email: z.string().trim().max(200),
  }),
  consent: z.boolean().refine((v) => v, t.required),
  /** Honeypot: humans never see or fill it. */
  website: z.string().max(0),
});
type Values = z.infer<typeof Schema>;

interface RegistrationResult {
  teamId: string;
  status: string;
  registrationInstructions: string | null;
}

function emptyPlayers(division: PublicDivision | undefined) {
  if (!division) return [];
  const { min } = rosterSizeLimits({
    modality: division.modality,
    category: division.category,
    maxReserves: division.rules.maxReserves,
  });
  return Array.from({ length: min }, (_, i) => ({
    name: '',
    gender: (division.category === 'MIXED'
      ? i % 2 === 0
        ? 'MALE'
        : 'FEMALE'
      : division.category) as Gender,
    photoUrl: null,
  }));
}

export function RegisterForm() {
  const featured = useQuery({
    queryKey: ['public', 'featured'],
    queryFn: () => api.get<FeaturedResponse>('/public/featured'),
  });
  const [result, setResult] = useState<RegistrationResult | null>(null);
  const tournament = featured.data?.tournament;

  if (featured.isPending) return <Skeleton className="mx-auto mt-10 h-96 w-full max-w-2xl" />;
  if (!tournament || tournament.status !== 'REGISTRATION_OPEN') {
    return (
      <main className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-lg">{t.closed}</p>
        <Link href="/" className="text-brand-ink hover:underline">
          {t.backHome}
        </Link>
      </main>
    );
  }

  if (result) {
    return (
      <main className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <CheckCircle2Icon className="text-brand-ink size-14" aria-hidden />
        <h1 className="font-display text-4xl font-medium tracking-tight">{t.successTitle}</h1>
        <p className="text-muted-foreground">{t.successBody}</p>
        {result.registrationInstructions && (
          <div className="surface w-full rounded-2xl p-5 text-left">
            <p className="mb-1 font-semibold">{t.paymentInstructions}</p>
            <p className="text-muted-foreground whitespace-pre-line">
              {result.registrationInstructions}
            </p>
          </div>
        )}
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => setResult(null)}>
            {t.newRegistration}
          </Button>
          <Link href="/" className={buttonVariants()}>
            {t.backHome}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <Form
      slug={tournament.slug}
      tournamentName={tournament.name}
      divisions={tournament.divisions}
      onDone={setResult}
    />
  );
}

function Form({
  slug,
  tournamentName,
  divisions,
  onDone,
}: {
  slug: string;
  tournamentName: string;
  divisions: PublicDivision[];
  onDone: (r: RegistrationResult) => void;
}) {
  const [captchaToken, setCaptchaToken] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<unknown>(null);
  const onToken = useCallback((token: string | undefined) => setCaptchaToken(token), []);

  const form = useForm<Values>({
    resolver: zodResolver(Schema),
    defaultValues: {
      divisionId: divisions.length === 1 ? divisions[0]!.id : '',
      teamName: '',
      crestUrl: null,
      players: divisions.length === 1 ? emptyPlayers(divisions[0]) : [],
      contact: { name: '', phone: '', email: '' },
      consent: false,
      website: '',
    },
  });
  const players = useFieldArray({ control: form.control, name: 'players' });
  const divisionId = useWatch({ control: form.control, name: 'divisionId' });
  const division = divisions.find((d) => d.id === divisionId);
  const limits = division
    ? rosterSizeLimits({
        modality: division.modality,
        category: division.category,
        maxReserves: division.rules.maxReserves,
      })
    : null;
  const { errors, isSubmitting } = form.formState;

  async function submit(values: Values) {
    setSubmitError(null);
    if (division?.modality === 'QUARTET' && !values.teamName) {
      form.setError('teamName', { message: t.required });
      return;
    }
    try {
      const res = await api.post<RegistrationResult>(`/public/tournaments/${slug}/registrations`, {
        divisionId: values.divisionId,
        teamName: division?.modality === 'QUARTET' ? values.teamName : undefined,
        crestUrl: values.crestUrl,
        players: values.players,
        contact: { ...values.contact, email: values.contact.email || null },
        consent: true,
        captchaToken,
        website: values.website || undefined,
      });
      onDone(res);
    } catch (error) {
      setSubmitError(error);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-4 sm:p-8">
      <div>
        <Link href="/" className="text-muted-foreground text-sm hover:underline">
          ← {t.backHome}
        </Link>
        <h1 className="font-display mt-4 text-4xl font-medium tracking-tight sm:text-5xl">
          {t.title}
        </h1>
        <p className="text-muted-foreground">{t.subtitle(tournamentName)}</p>
      </div>

      <form
        className="surface flex flex-col gap-5 rounded-[1.75rem] p-5 sm:p-8"
        onSubmit={form.handleSubmit(submit)}
        noValidate
      >
        <Field id="r-division" label={t.division} error={errors.divisionId?.message}>
          <NativeSelect
            id="r-division"
            {...form.register('divisionId', {
              onChange: (e: React.ChangeEvent<HTMLSelectElement>) =>
                players.replace(emptyPlayers(divisions.find((d) => d.id === e.target.value))),
            })}
          >
            <option value="">{t.chooseDivision}</option>
            {divisions.map((d) => {
              const full = d.teams.length >= d.rules.maxTeams;
              return (
                <option key={d.id} value={d.id} disabled={full}>
                  {divisionLabel(d)}
                  {full && ` (${t.soldOut})`}
                </option>
              );
            })}
          </NativeSelect>
        </Field>

        {division && limits && (
          <>
            {division.modality === 'QUARTET' && (
              <Field id="r-team" label={t.teamName} error={errors.teamName?.message}>
                <Input id="r-team" autoComplete="off" {...form.register('teamName')} />
              </Field>
            )}
            {division.modality === 'QUARTET' && (
              <Field id="r-crest" label={`${t.crest} (${messages.common.optional})`}>
                <Controller
                  control={form.control}
                  name="crestUrl"
                  render={({ field }) => (
                    <ImageUpload
                      kind="team-crest"
                      label={t.crest}
                      value={field.value}
                      onChange={field.onChange}
                    />
                  )}
                />
              </Field>
            )}

            <Separator />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-score text-xl font-bold tracking-wide uppercase">{t.players}</p>
                <p className="text-muted-foreground text-sm">
                  {t.rosterHint(limits.min, limits.max)}
                  {division.category === 'MIXED' && ` ${t.mixedHint}`}
                </p>
              </div>
              {players.fields.length < limits.max && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    players.append({
                      name: '',
                      gender: division.category === 'MIXED' ? 'MALE' : division.category,
                      photoUrl: null,
                    })
                  }
                >
                  <PlusIcon /> {t.addPlayer}
                </Button>
              )}
            </div>
            <ul className="flex flex-col gap-3">
              {players.fields.map((field, index) => (
                <li
                  key={field.id}
                  className="bg-muted/50 flex flex-col gap-3 rounded-2xl border p-4"
                >
                  <div className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
                    <Field
                      id={`r-p${index}`}
                      label={`${t.playerName} ${index + 1}`}
                      error={errors.players?.[index]?.name?.message}
                    >
                      <Input
                        id={`r-p${index}`}
                        autoComplete="off"
                        {...form.register(`players.${index}.name`)}
                      />
                    </Field>
                    <Field id={`r-g${index}`} label={t.gender}>
                      <NativeSelect
                        id={`r-g${index}`}
                        {...form.register(`players.${index}.gender`)}
                      >
                        {(division.category === 'MIXED'
                          ? (['MALE', 'FEMALE'] as const)
                          : [division.category]
                        ).map((g) => (
                          <option key={g} value={g}>
                            {messages.gender[g]}
                          </option>
                        ))}
                      </NativeSelect>
                    </Field>
                    {index >= limits.min ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t.removePlayer}
                        onClick={() => players.remove(index)}
                      >
                        <TrashIcon />
                      </Button>
                    ) : (
                      <span className="hidden sm:block sm:w-8" />
                    )}
                  </div>
                  {division.modality === 'DUO' && (
                    <Controller
                      control={form.control}
                      name={`players.${index}.photoUrl`}
                      render={({ field: photo }) => (
                        <ImageUpload
                          kind="player-photo"
                          label={`${t.photo} ${index + 1}`}
                          value={photo.value}
                          onChange={photo.onChange}
                        />
                      )}
                    />
                  )}
                </li>
              ))}
            </ul>

            <Separator />
            <p className="font-score text-xl font-bold tracking-wide uppercase">{t.contact}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="r-cname" label={t.contactName} error={errors.contact?.name?.message}>
                <Input id="r-cname" autoComplete="name" {...form.register('contact.name')} />
              </Field>
              <Field
                id="r-cphone"
                label={t.contactPhone}
                error={errors.contact?.phone && t.invalidPhone}
              >
                <Input
                  id="r-cphone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  {...form.register('contact.phone')}
                />
              </Field>
              <Field id="r-cemail" label={t.contactEmail}>
                <Input
                  id="r-cemail"
                  type="email"
                  autoComplete="email"
                  {...form.register('contact.email')}
                />
              </Field>
            </div>

            {/* Honeypot: hidden from people and assistive tech. */}
            <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
              <label htmlFor="r-website">Website</label>
              <input
                id="r-website"
                tabIndex={-1}
                autoComplete="off"
                {...form.register('website')}
              />
            </div>

            <Controller
              control={form.control}
              name="consent"
              render={({ field }) => (
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="r-consent"
                    checked={field.value}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                    aria-invalid={Boolean(errors.consent)}
                  />
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="r-consent" className="leading-snug font-normal">
                      {t.consent}
                    </Label>
                    <Link
                      href="/privacy"
                      target="_blank"
                      className="text-brand-ink text-sm hover:underline"
                    >
                      {t.privacyLink}
                    </Link>
                    {errors.consent && <p className="text-destructive text-xs">{t.required}</p>}
                  </div>
                </div>
              )}
            />

            <Turnstile onToken={onToken} />
            <FormError error={submitError} />
            <Button
              type="submit"
              size="lg"
              className="h-12 text-base"
              disabled={isSubmitting || (Boolean(TURNSTILE_SITE_KEY) && !captchaToken)}
            >
              {isSubmitting ? t.submitting : t.submit}
            </Button>
          </>
        )}
      </form>
    </main>
  );
}
