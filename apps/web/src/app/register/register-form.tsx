'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  acceptsRegistrations,
  resolveTeamName,
  rosterSizeLimits,
  validateRoster,
} from '@s2t/domain';
import {
  type ChargeUpdatedPayload,
  ContactInput,
  type FeaturedResponse,
  type Gender,
  PlayerInput,
  type PublicCharge,
  type PublicDivision,
  type PublicTournament,
  type RegistrationResult,
} from '@s2t/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { FormError } from '@/components/admin/form-error';
import { PixCode } from '@/components/pix-code';
import { Turnstile, TURNSTILE_SITE_KEY } from '@/components/public/turnstile';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { getLiveSocket } from '@/lib/live/socket';
import { LegalDialog } from '@/components/public/legal-document';
import { TournamentDeadlines } from '@/components/public/tournament-deadlines';
import { divisionLabel, formatDeadline } from '@/lib/format';
import { withPhoneMask } from '@/lib/phone';
import { messages } from '@/messages/pt-BR';
import {
  ImageDrop,
  PrimaryAction,
  posterInput,
  RegisterFrame,
  SecondaryAction,
} from './register-frame';

const t = messages.register;
const TEAM_NAME_MAX = 80;

const Schema = z.object({
  divisionId: z.string().min(1, t.required),
  /** Quartet only (validated per step): a duo is named after its two players. */
  teamName: z.string().trim().max(TEAM_NAME_MAX),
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
  /** Registration terms, incl. parental consent for athletes under 18. */
  termsAccepted: z.boolean().refine((v) => v, t.required),
  /** Honeypot: humans never see or fill it. */
  website: z.string().max(0),
});
type Values = z.infer<typeof Schema>;

type Step = 'division' | 'team' | 'players' | 'review';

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

/** "Rafael Alves Souza" → "Rafael S." */
function shortName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] ?? '';
  return `${parts[0]} ${parts.at(-1)![0]!.toUpperCase()}.`;
}

/** "Tubarões SL" → "TS" (scoreboard badge when there is no crest). */
function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

const isFull = (d: PublicDivision) => d.teams.length >= d.rules.maxTeams;

export function RegisterForm() {
  const featured = useQuery({
    queryKey: ['public', 'featured'],
    queryFn: () => api.get<FeaturedResponse>('/public/featured'),
  });
  const [result, setResult] = useState<RegistrationResult | null>(null);
  const [round, setRound] = useState(0);
  const tournament = featured.data?.tournament;

  if (featured.isPending) {
    return (
      <div className="bg-paper flex-1 p-6 lg:p-14">
        <Skeleton className="mx-auto h-96 w-full max-w-3xl" />
      </div>
    );
  }
  const deadline = tournament?.registrationDeadline
    ? new Date(tournament.registrationDeadline)
    : null;
  // A registration just sent stays on its success screen even if the deadline passes.
  if (!result && (!tournament || !acceptsRegistrations(tournament.status, deadline))) {
    return (
      <main className="bg-paper flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="poster-big text-4xl">{t.closed}</p>
        <Link href="/" className="poster-cond text-brand-ink text-sm underline">
          {t.backHome}
        </Link>
      </main>
    );
  }

  if (result && tournament) {
    return (
      <Success
        tournament={tournament}
        result={result}
        onAgain={() => {
          setResult(null);
          setRound((n) => n + 1);
        }}
      />
    );
  }

  if (!tournament) return null;
  return <Wizard key={round} tournament={tournament} onDone={setResult} />;
}

function Success({
  tournament,
  result,
  onAgain,
}: {
  tournament: PublicTournament;
  result: RegistrationResult;
  onAgain: () => void;
}) {
  const steps = [t.steps.division, t.steps.team, t.steps.players, t.steps.review];
  return (
    <RegisterFrame
      tournament={tournament}
      steps={steps}
      current={steps.length}
      title={[t.successTitle, '']}
      actions={
        <>
          <button
            type="button"
            onClick={onAgain}
            className="poster-cond text-sm underline underline-offset-4"
          >
            {t.newRegistration}
          </button>
          <Link
            href="/"
            className="poster-cond bg-sun text-ink inline-flex h-12 -skew-x-[10deg] items-center px-6 text-[15px] lg:h-14 lg:px-8"
          >
            <span className="skew-x-[10deg]">{t.backHome}</span>
          </Link>
        </>
      }
    >
      <p className="font-marker text-brand-ink animate-poster-pop origin-left text-3xl">
        {t.cheer}
      </p>
      {result.charge ? (
        <PixPayment initial={result.charge} />
      ) : (
        <p className="text-muted-foreground max-w-xl text-base">{t.successBody}</p>
      )}
      {!result.charge && (result.registrationInstructions || result.paymentDeadline) && (
        <div className="bg-ink flex flex-col gap-2 p-6 text-white">
          <p className="poster-cond text-sun text-xs">{t.paymentInstructions}</p>
          {result.paymentDeadline && (
            <p className="poster-cond text-lg">
              {messages.public.paymentUntil(formatDeadline(result.paymentDeadline))}
            </p>
          )}
          {result.registrationInstructions && (
            <p className="whitespace-pre-line">{result.registrationInstructions}</p>
          )}
        </div>
      )}
    </RegisterFrame>
  );
}

/**
 * The entry fee Pix. Mercado Pago's webhook settles it; the screen hears it on the
 * charge's socket room (and reloads once after a reconnect, in case it was missed).
 */
function PixPayment({ initial }: { initial: PublicCharge }) {
  const charge = useQuery({
    queryKey: ['public', 'charge', initial.id],
    queryFn: () => api.get<PublicCharge>(`/public/charges/${initial.id}`),
    initialData: initial,
    staleTime: Infinity,
  });
  const queryClient = useQueryClient();
  const { refetch } = charge;

  useEffect(() => {
    const socket = getLiveSocket();
    const room = { chargeId: initial.id };
    const subscribe = () => socket.emit('subscribe', room, () => undefined);
    const onConnect = () => {
      subscribe();
      void refetch();
    };
    const onUpdate = (payload: ChargeUpdatedPayload) => {
      if (payload.chargeId !== initial.id) return;
      queryClient.setQueryData<PublicCharge>(['public', 'charge', initial.id], (old) =>
        old ? { ...old, status: payload.status, paidAt: payload.paidAt } : old,
      );
    };
    socket.on('connect', onConnect);
    socket.on('charge.updated', onUpdate);
    if (socket.connected) subscribe();
    return () => {
      socket.off('connect', onConnect);
      socket.off('charge.updated', onUpdate);
      socket.emit('unsubscribe', room, () => undefined);
    };
  }, [initial.id, queryClient, refetch]);
  const data = charge.data;

  if (data.status === 'PAID') {
    return (
      <div className="bg-ink flex flex-col gap-2 p-6 text-white" role="status">
        <p className="poster-cond text-sun text-2xl">{t.pixPaidTitle}</p>
        <p>{t.pixPaidBody}</p>
      </div>
    );
  }
  if (data.status !== 'PENDING') {
    return <p className="text-muted-foreground max-w-xl text-base">{t.pixClosed}</p>;
  }
  return (
    <div className="bg-ink flex flex-col gap-4 p-6 text-white">
      <p className="poster-cond text-sun text-xs">{t.pixTitle}</p>
      <p className="max-w-xl text-sm opacity-80">{t.pixBody}</p>
      <PixCode charge={data} />
    </div>
  );
}

function Wizard({
  tournament,
  onDone,
}: {
  tournament: PublicTournament;
  onDone: (r: RegistrationResult) => void;
}) {
  const divisions = tournament.divisions;
  const open = divisions.filter((d) => !isFull(d));
  const [step, setStep] = useState<Step>('division');
  const [athlete, setAthlete] = useState(0);
  const [rosterError, setRosterError] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<unknown>(null);
  /** Which legal document is open in a modal (terms / privacy policy). */
  const [legalOpen, setLegalOpen] = useState<'terms' | 'privacy' | null>(null);
  const onToken = useCallback((token: string | undefined) => setCaptchaToken(token), []);

  const first = open.length === 1 ? open[0] : undefined;
  const form = useForm<Values>({
    resolver: zodResolver(Schema),
    defaultValues: {
      divisionId: first?.id ?? '',
      teamName: '',
      crestUrl: null,
      players: emptyPlayers(first),
      contact: { name: '', phone: '', email: '' },
      consent: false,
      termsAccepted: false,
      website: '',
    },
  });
  const players = useFieldArray({ control: form.control, name: 'players' });
  const divisionId = useWatch({ control: form.control, name: 'divisionId' });
  const teamName = useWatch({ control: form.control, name: 'teamName' }) ?? '';
  const crestUrl = useWatch({ control: form.control, name: 'crestUrl' });
  const roster = useWatch({ control: form.control, name: 'players' }) ?? [];
  const division = divisions.find((d) => d.id === divisionId);
  const quartet = division?.modality === 'QUARTET';
  const limits = division
    ? rosterSizeLimits({
        modality: division.modality,
        category: division.category,
        maxReserves: division.rules.maxReserves,
      })
    : null;
  const { errors, isSubmitting } = form.formState;

  const flow: Step[] = quartet
    ? ['division', 'team', 'players', 'review']
    : ['division', 'players', 'review'];
  const index = flow.indexOf(step);
  const labels = flow.map((s) => t.steps[s]);

  function go(next: Step) {
    setStep(next);
    window.scrollTo({ top: 0 });
  }

  function back() {
    if (step === 'players' && athlete > 0) return setAthlete(athlete - 1);
    if (index > 0) go(flow[index - 1]!);
  }

  async function next() {
    if (step === 'division') {
      if (!(await form.trigger('divisionId'))) return;
      setAthlete(0);
      return go(flow[1]!);
    }
    if (step === 'team') {
      if (!teamName.trim()) return form.setError('teamName', { message: t.required });
      if (!(await form.trigger('teamName'))) return;
      return go('players');
    }
    if (step === 'players') {
      if (!(await form.trigger(`players.${athlete}.name`))) return;
      if (athlete < players.fields.length - 1) return setAthlete(athlete + 1);
      if (!(await form.trigger('players'))) return;
      if (division && limits) {
        const problems = validateRoster(
          {
            modality: division.modality,
            category: division.category,
            maxReserves: division.rules.maxReserves,
          },
          form.getValues('players'),
        );
        setRosterError(problems.length > 0);
        if (problems.length > 0) return;
      }
      return go('review');
    }
  }

  async function submit(values: Values) {
    setSubmitError(null);
    try {
      const res = await api.post<RegistrationResult>(
        `/public/tournaments/${tournament.slug}/registrations`,
        {
          divisionId: values.divisionId,
          teamName: quartet ? values.teamName : undefined,
          crestUrl: quartet ? values.crestUrl : null,
          players: values.players,
          contact: { ...values.contact, email: values.contact.email || null },
          consent: true,
          termsAccepted: true,
          captchaToken,
          website: values.website || undefined,
        },
      );
      onDone(res);
    } catch (error) {
      setSubmitError(error);
    }
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    if (step !== 'review') {
      // Enter inside a field moves on instead of sending half a registration.
      e.preventDefault();
      void next();
      return;
    }
    void form.handleSubmit(submit)(e);
  }

  const shownName = quartet
    ? teamName.trim() || t.teamName
    : resolveTeamName(
        'DUO',
        roster.map((p) => ({ name: shortName(p.name) || '—' })),
        null,
      );

  let content: React.ReactNode = null;
  let actions: React.ReactNode = null;
  let aside: React.ReactNode = null;

  if (step === 'division') {
    content = (
      <>
        <p className="text-muted-foreground -mt-2 text-sm">{t.divisionIntro}</p>
        <TournamentDeadlines tournament={tournament} />
        <div
          role="radiogroup"
          aria-label={t.division}
          className="poster-stagger grid gap-3 sm:grid-cols-2"
          aria-invalid={Boolean(errors.divisionId)}
        >
          {divisions.map((d) => (
            <DivisionCard
              key={d.id}
              division={d}
              selected={d.id === divisionId}
              onSelect={() => {
                if (d.id === divisionId) return;
                form.setValue('divisionId', d.id, { shouldValidate: true });
                players.replace(emptyPlayers(d));
                setAthlete(0);
              }}
            />
          ))}
        </div>
        {errors.divisionId && (
          <p className="text-destructive text-sm" role="alert">
            {t.chooseDivision}
          </p>
        )}
      </>
    );
    actions = (
      <>
        <span className="poster-cond flex min-w-0 flex-col text-xs lg:flex-row lg:gap-1.5 lg:text-sm">
          <span className="text-[10px] text-white/60 lg:text-sm lg:text-current">
            {t.selected}:
          </span>
          <span className="truncate">{division ? divisionLabel(division) : '—'}</span>
        </span>
        <PrimaryAction onClick={next}>{t.continue}</PrimaryAction>
      </>
    );
  }

  if (step === 'team') {
    content = (
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="r-team" className="poster-cond text-[11px]">
              {t.teamName}
            </label>
            <input
              id="r-team"
              autoComplete="off"
              maxLength={TEAM_NAME_MAX}
              aria-invalid={Boolean(errors.teamName)}
              className={cn(posterInput, 'poster-cond h-14 text-xl')}
              {...form.register('teamName')}
            />
            <span className="text-muted-foreground text-xs">
              {errors.teamName?.message ?? t.charCount(teamName.length, TEAM_NAME_MAX)}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <Controller
              control={form.control}
              name="crestUrl"
              render={({ field }) => (
                <ImageDrop
                  kind="team-crest"
                  value={field.value}
                  onChange={field.onChange}
                  label={t.crest}
                  caption={t.sendCrest}
                />
              )}
            />
            <p className="text-muted-foreground max-w-xs text-xs leading-relaxed">{t.crestHint}</p>
          </div>
        </div>

        <div
          className="animate-poster-slide-r flex flex-col gap-2 [animation-delay:700ms]"
          aria-hidden
        >
          <span className="poster-cond text-brand-ink text-[11px]">{t.scoreboardPreview}</span>
          <div className="bg-ink flex flex-col gap-3 p-4 text-white">
            <ScoreRow name={shownName} badge={crestUrl ?? initials(teamName) ?? '?'} score={21} />
            <ScoreRow name={t.opponent} badge="AD" score={18} dim />
          </div>
        </div>
      </div>
    );
    actions = (
      <>
        <SecondaryAction onClick={back}>{t.back}</SecondaryAction>
        <PrimaryAction onClick={next} className="max-lg:w-full">
          {t.continueToPlayers}
        </PrimaryAction>
      </>
    );
  }

  if (step === 'players' && division && limits) {
    const field = players.fields[athlete];
    const reserve = athlete >= limits.min;
    const mixed = division.category === 'MIXED';
    aside = (
      <span className="poster-big text-brand-ink text-4xl tabular-nums lg:text-5xl">
        {athlete + 1}/{players.fields.length}
      </span>
    );
    content = (
      <>
        <div className="flex flex-wrap gap-2">
          {players.fields.map((f, i) => {
            const name = roster[i]?.name?.trim();
            const state = i === athlete ? 'current' : name ? 'done' : 'todo';
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setAthlete(i)}
                aria-current={i === athlete ? 'step' : undefined}
                className={cn(
                  'flex h-12 min-w-[84px] flex-1 -skew-x-[10deg] items-center justify-center border-2 px-3 transition-colors',
                  state === 'current' && 'bg-brand border-brand text-white',
                  state === 'done' && 'bg-brand-subtle border-brand-ink',
                  state === 'todo' && 'border-line bg-card',
                )}
              >
                <span className="flex skew-x-[10deg] items-baseline gap-2 lg:flex-row">
                  <span className="poster-big text-xl">{i + 1}</span>
                  <span className="poster-cond max-w-[14ch] truncate text-[10px]">
                    {state === 'current' ? t.filling : name ? shortName(name) : t.pending}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {field && (
          <div
            key={field.id}
            className={cn(
              'border-line bg-card animate-poster-rise grid gap-6 border-2 p-5 sm:p-6',
              !quartet && 'sm:grid-cols-[120px_minmax(0,1fr)]',
            )}
          >
            {!quartet && (
              <div className="flex items-center gap-4 sm:flex-col sm:text-center">
                <Controller
                  control={form.control}
                  name={`players.${athlete}.photoUrl`}
                  render={({ field: photo }) => (
                    <ImageDrop
                      kind="player-photo"
                      round
                      value={photo.value}
                      onChange={photo.onChange}
                      label={`${t.photo} ${athlete + 1}`}
                      caption={t.photo}
                    />
                  )}
                />
                <p className="text-muted-foreground text-xs">{t.photoHint}</p>
              </div>
            )}
            <div className="flex min-w-0 flex-col gap-4">
              <div className="flex items-baseline justify-between gap-3">
                <p className="poster-big text-3xl">
                  {t.athlete(athlete + 1)}
                  {reserve && <span className="text-brand-ink"> · {t.reserve}</span>}
                </p>
                {reserve && (
                  <button
                    type="button"
                    className="poster-cond text-destructive text-xs underline"
                    onClick={() => {
                      players.remove(athlete);
                      setAthlete(Math.max(0, athlete - 1));
                    }}
                  >
                    {t.removePlayer}
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`r-p${athlete}`} className="poster-cond text-[11px]">
                  {t.playerName}
                  <span className="sr-only"> {athlete + 1}</span>
                </label>
                <input
                  id={`r-p${athlete}`}
                  autoComplete="off"
                  placeholder={t.namePlaceholder}
                  aria-invalid={Boolean(errors.players?.[athlete]?.name)}
                  className={posterInput}
                  {...form.register(`players.${athlete}.name`)}
                />
                {errors.players?.[athlete]?.name && (
                  <p className="text-destructive text-xs" role="alert">
                    {errors.players[athlete]?.name?.message}
                  </p>
                )}
              </div>
              {mixed && (
                <Controller
                  control={form.control}
                  name={`players.${athlete}.gender`}
                  render={({ field: gender }) => (
                    <div className="flex flex-col gap-1.5">
                      <span className="poster-cond text-[11px]" id={`r-g${athlete}`}>
                        {t.genderMixed}
                      </span>
                      <div
                        role="radiogroup"
                        aria-labelledby={`r-g${athlete}`}
                        className="grid grid-cols-2 gap-2 sm:max-w-sm"
                      >
                        {(['MALE', 'FEMALE'] as const).map((g) => (
                          <button
                            key={g}
                            type="button"
                            role="radio"
                            aria-checked={gender.value === g}
                            onClick={() => {
                              gender.onChange(g);
                              setRosterError(false);
                            }}
                            className={cn(
                              'h-11 border-2 text-sm transition-colors',
                              gender.value === g
                                ? 'bg-ink border-ink text-white dark:border-white dark:bg-white dark:text-[#111827]'
                                : 'border-line bg-card hover:bg-muted',
                            )}
                          >
                            {messages.gender[g]}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                />
              )}
            </div>
          </div>
        )}

        {rosterError && (
          <p className="text-destructive text-sm" role="alert">
            {t.mixedError}
          </p>
        )}

        <p className="text-muted-foreground -mt-2 text-xs">
          {t.rosterHint(limits.min, limits.max)}
          {division.category === 'MIXED' && ` ${t.mixedHint}`}
        </p>

        {players.fields.length < limits.max && (
          <button
            type="button"
            onClick={() => {
              players.append({
                name: '',
                gender: division.category === 'MIXED' ? 'MALE' : division.category,
                photoUrl: null,
              });
              setAthlete(players.fields.length);
            }}
            className="poster-cond border-line hover:bg-card inline-flex h-10 items-center gap-2 self-start border-2 border-dashed px-4 text-xs"
          >
            <PlusIcon className="size-4" aria-hidden />
            {t.addPlayer}
          </button>
        )}
      </>
    );
    const last = athlete >= players.fields.length - 1;
    actions = (
      <>
        <SecondaryAction onClick={back}>{t.back}</SecondaryAction>
        <PrimaryAction onClick={next} className="max-lg:w-full">
          {last ? t.continueToReview : t.nextPlayer(athlete + 2)}
        </PrimaryAction>
      </>
    );
  }

  if (step === 'review' && division) {
    content = (
      <>
        <div className="bg-ink flex flex-col gap-4 p-5 text-white sm:flex-row sm:items-stretch sm:justify-between sm:p-6">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="poster-cond text-[11px] text-white/60">{t.team}</span>
            <span className="poster-big truncate text-3xl">{shownName}</span>
            <span className="text-[13px] text-white/70">
              {roster.map((p) => shortName(p.name)).join(' · ')}
            </span>
          </div>
          <div className="flex flex-col gap-1 border-white/25 sm:border-l sm:border-dashed sm:pl-6">
            <span className="poster-cond text-sun text-[11px]">{divisionLabel(division)}</span>
            {tournament.date && (
              <span className="poster-big text-3xl tabular-nums">
                {tournament.date.slice(8, 10)}.{tournament.date.slice(5, 7)}
              </span>
            )}
            <button
              type="button"
              onClick={() => go('division')}
              className="self-start text-xs underline underline-offset-2"
            >
              {t.editRegistration}
            </button>
          </div>
        </div>

        <fieldset className="flex flex-col gap-4">
          <legend className="poster-cond mb-3 text-sm">{t.contact}</legend>
          <ReviewField id="r-cname" label={t.contactName} error={errors.contact?.name?.message}>
            <input
              id="r-cname"
              autoComplete="name"
              aria-invalid={Boolean(errors.contact?.name)}
              className={posterInput}
              {...form.register('contact.name')}
            />
          </ReviewField>
          <div className="grid gap-4 sm:grid-cols-2">
            <ReviewField
              id="r-cphone"
              label={t.contactPhone}
              error={errors.contact?.phone ? t.invalidPhone : undefined}
            >
              <input
                id="r-cphone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="(00) 00000-0000"
                aria-invalid={Boolean(errors.contact?.phone)}
                className={posterInput}
                {...withPhoneMask(form.register('contact.phone'))}
              />
            </ReviewField>
            <ReviewField id="r-cemail" label={t.contactEmail}>
              <input
                id="r-cemail"
                type="email"
                autoComplete="email"
                placeholder="voce@email.com"
                className={posterInput}
                {...form.register('contact.email')}
              />
            </ReviewField>
          </div>
        </fieldset>

        {/* Honeypot: hidden from people and assistive tech. */}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="r-website">Website</label>
          <input id="r-website" tabIndex={-1} autoComplete="off" {...form.register('website')} />
        </div>

        <Controller
          control={form.control}
          name="termsAccepted"
          render={({ field }) => (
            <div className="bg-card flex items-start gap-3 p-4">
              <Checkbox
                id="r-terms"
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                aria-invalid={Boolean(errors.termsAccepted)}
                className="mt-0.5"
              />
              <div className="flex flex-col gap-1 text-sm">
                <label htmlFor="r-terms" className="leading-snug">
                  {t.termsConsent}
                </label>
                <button
                  type="button"
                  onClick={() => setLegalOpen('terms')}
                  className="text-brand-ink self-start font-medium underline underline-offset-2"
                >
                  {t.termsLink}
                </button>
                {errors.termsAccepted && <p className="text-destructive text-xs">{t.required}</p>}
              </div>
              <LegalDialog
                document={messages.terms}
                open={legalOpen === 'terms'}
                onOpenChange={(open) => setLegalOpen(open ? 'terms' : null)}
                onAccept={() => field.onChange(true)}
              />
            </div>
          )}
        />

        <Controller
          control={form.control}
          name="consent"
          render={({ field }) => (
            <div className="bg-card flex items-start gap-3 p-4">
              <Checkbox
                id="r-consent"
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                aria-invalid={Boolean(errors.consent)}
                className="mt-0.5"
              />
              <div className="flex flex-col gap-1 text-sm">
                <label htmlFor="r-consent" className="leading-snug">
                  {t.consent}
                </label>
                <button
                  type="button"
                  onClick={() => setLegalOpen('privacy')}
                  className="text-brand-ink self-start font-medium underline underline-offset-2"
                >
                  {t.privacyLink}
                </button>
                {errors.consent && <p className="text-destructive text-xs">{t.required}</p>}
              </div>
              <LegalDialog
                document={messages.privacy}
                open={legalOpen === 'privacy'}
                onOpenChange={(open) => setLegalOpen(open ? 'privacy' : null)}
                onAccept={() => field.onChange(true)}
              />
            </div>
          )}
        />

        <Turnstile onToken={onToken} />
        <FormError error={submitError} />
      </>
    );
    actions = (
      <>
        <SecondaryAction onClick={back}>{t.back}</SecondaryAction>
        <PrimaryAction
          // Own key: React must not reuse the "continue" button (type="button") as the
          // submit button, or the click that opens this step would also send the form.
          key="submit"
          type="submit"
          className="max-lg:w-full"
          disabled={isSubmitting || (Boolean(TURNSTILE_SITE_KEY) && !captchaToken)}
        >
          {isSubmitting ? t.submitting : t.submit}
        </PrimaryAction>
      </>
    );
  }

  const title = t.stepTitles[step];
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-1 flex-col">
      <RegisterFrame
        tournament={tournament}
        bannerUrl={division?.bannerUrl}
        steps={labels}
        current={index}
        title={[title[0], title[1]]}
        aside={aside}
        onBack={step === 'division' ? undefined : back}
        actions={actions}
      >
        {content}
      </RegisterFrame>
    </form>
  );
}

function DivisionCard({
  division,
  selected,
  onSelect,
}: {
  division: PublicDivision;
  selected: boolean;
  onSelect: () => void;
}) {
  const filled = division.teams.length;
  const max = division.rules.maxTeams;
  const left = Math.max(0, max - filled);
  const full = left === 0;
  const size = rosterSizeLimits({
    modality: division.modality,
    category: division.category,
    maxReserves: 0,
  }).min;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={divisionLabel(division)}
      disabled={full}
      onClick={onSelect}
      className={cn(
        'flex flex-col gap-2.5 border-2 p-3.5 text-left transition-colors sm:gap-3 sm:p-5',
        selected
          ? 'bg-brand border-brand text-white'
          : 'border-line bg-card hover:bg-muted/60 text-foreground',
        full && 'cursor-not-allowed opacity-55',
      )}
    >
      <span className="flex items-center justify-between gap-3">
        <span
          className={cn(
            'poster-cond hidden text-[11px] sm:inline',
            selected ? 'text-white/85' : 'text-muted-foreground',
          )}
        >
          {messages.modality[division.modality]} · {t.athletesCount(size)}
        </span>
        <span className="poster-big text-[1.6rem] sm:hidden">{divisionLabel(division)}</span>
        <span
          className={cn(
            'poster-cond inline-flex h-6 shrink-0 items-center px-2 text-[10px]',
            !full && left === 1 ? 'bg-sun text-ink' : 'bg-muted text-muted-foreground',
          )}
        >
          {full ? t.full : left === 1 ? t.lastSpot : t.spotsLeft(left)}
        </span>
      </span>
      <span className="poster-big hidden text-[2.5rem] sm:block">
        {messages.category[division.category]}
      </span>
      <span className="flex items-center gap-3">
        <span
          className={cn('h-1 flex-1', selected ? 'bg-white/25' : 'bg-foreground/10')}
          aria-hidden
        >
          <span
            className={cn('block h-full', selected ? 'bg-sun' : 'bg-brand')}
            style={{ width: `${max > 0 ? Math.min(100, (filled / max) * 100) : 0}%` }}
          />
        </span>
        <span className="text-xs tabular-nums">
          <span className="sm:hidden">{t.athletesCount(size)} · </span>
          {t.teamsOf(filled, max)}
        </span>
      </span>
    </button>
  );
}

function ScoreRow({
  name,
  badge,
  score,
  dim = false,
}: {
  name: string;
  badge: string;
  score: number;
  dim?: boolean;
}) {
  const image = badge.startsWith('http') || badge.startsWith('/');
  return (
    <div className={cn('flex items-center gap-3', dim && 'opacity-45')}>
      <span className="poster-cond inline-flex size-9 shrink-0 items-center justify-center overflow-hidden bg-white/10 text-xs text-[#b794f0]">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- user upload preview
          <img src={badge} alt="" className="size-full object-cover" />
        ) : (
          badge || '—'
        )}
      </span>
      <span className="poster-cond min-w-0 flex-1 truncate text-lg">{name}</span>
      <span className="poster-big text-4xl tabular-nums">{score}</span>
    </div>
  );
}

function ReviewField({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="poster-cond text-[11px]">
        {label}
      </label>
      {children}
      {error && (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
