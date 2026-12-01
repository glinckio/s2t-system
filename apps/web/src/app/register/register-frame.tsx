'use client';

import type { PublicTournament, UploadKind } from '@s2t/shared';
import { cn } from 'cn';
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CameraIcon,
  CheckIcon,
  ChevronLeftIcon,
  Loader2Icon,
  UploadIcon,
  XIcon,
} from 'lucide-react';
import Link from 'next/link';
import { type ComponentProps, type ReactNode, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BrandLockup, splitTournamentName } from '@/components/brand';
import { daysUntil, mapsUrl, posterDate, spotsOf } from '@/components/public/immersive-hero';
import { ThemeToggle } from '@/components/theme-toggle';
import { venueAddress, venueLabel } from '@/lib/postal-code';
import { uploadImage } from '@/lib/upload';
import { messages } from '@/messages/pt-BR';

const t = messages.register;

/**
 * Registration layout: on large screens a purple side panel (tournament poster, the
 * steps and the countdown) next to the form; on phones a top bar with the step count and
 * a dark dock at the bottom holding the main action.
 */
export function RegisterFrame({
  tournament,
  bannerUrl,
  steps,
  current,
  title,
  aside,
  onBack,
  actions,
  children,
}: {
  tournament: PublicTournament;
  /** Photo behind the side panel (the chosen category's banner); defaults to the first one. */
  bannerUrl?: string | null | undefined;
  steps: string[];
  /** 0-based; `steps.length` = everything done (success screen). */
  current: number;
  title: [string, string];
  aside?: ReactNode;
  /** Back one step (phone top bar); undefined = back home. */
  onBack?: (() => void) | undefined;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const done = current >= steps.length;
  const label = steps[Math.min(current, steps.length - 1)]!;
  return (
    <div className="bg-paper text-foreground flex min-h-svh flex-1 flex-col lg:grid lg:grid-cols-[minmax(360px,30%)_1fr]">
      <SidePanel
        tournament={tournament}
        bannerUrl={bannerUrl ?? firstBanner(tournament)}
        steps={steps}
        current={current}
      />

      <div className="flex min-w-0 flex-col">
        {/* Phone top bar */}
        <div className="bg-paper sticky top-0 z-30 flex flex-col gap-3 px-4 pt-3 pb-3 lg:hidden">
          <div className="flex items-center justify-between gap-3">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                aria-label={t.back}
                className="-ml-2 inline-flex size-9 items-center justify-center"
              >
                <ChevronLeftIcon className="size-5" aria-hidden />
              </button>
            ) : (
              <Link
                href="/"
                aria-label={t.backHome}
                className="-ml-2 inline-flex size-9 items-center justify-center"
              >
                <ChevronLeftIcon className="size-5" aria-hidden />
              </Link>
            )}
            <span className="poster-cond truncate text-[11px]">
              {tournament.name} · {t.title}
            </span>
            <span className="poster-cond text-brand-ink text-[11px] tabular-nums">
              {Math.min(current + 1, steps.length)}/{steps.length}
            </span>
          </div>
          <Progress total={steps.length} current={current} />
        </div>

        <main className="mx-auto flex w-full max-w-[880px] flex-1 flex-col px-4 pt-3 pb-36 lg:px-14 lg:pt-12 lg:pb-16">
          <div className="hidden flex-col gap-3 lg:flex">
            {!done && (
              <p className="poster-cond text-brand-ink text-xs">
                {t.stepOf(current + 1, steps.length, label)}
              </p>
            )}
            <Progress total={steps.length} current={current} />
          </div>

          <div key={current} className="mt-2 flex items-end justify-between gap-4 lg:mt-8">
            <h1 className="poster-big text-[clamp(2.75rem,12vw,4rem)] lg:text-[clamp(3.25rem,4.6vw,4.75rem)]">
              <span className="animate-poster-rise block [animation-delay:120ms]">{title[0]}</span>
              {title[1] && (
                <>
                  {' '}
                  <span className="animate-poster-rise text-brand-ink block [animation-delay:240ms]">
                    {title[1]}
                  </span>
                </>
              )}
            </h1>
            {aside && <span className="animate-poster-rise [animation-delay:240ms]">{aside}</span>}
          </div>

          <div key={`c${current}`} className="poster-stagger mt-6 flex flex-col gap-6 lg:mt-8">
            {children}
          </div>

          {actions && (
            <div
              key={`a${current}`}
              className="lg:animate-poster-rise bg-ink fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 px-4 py-3 text-white lg:static lg:mt-10 lg:bg-transparent lg:p-0 lg:text-current lg:[animation-delay:900ms]"
            >
              {actions}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function Progress({ total, current }: { total: number; current: number }) {
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${total}, 1fr)` }}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className="bg-foreground/15 h-1" aria-hidden>
          {i <= current && (
            <span
              className={cn(
                'bg-brand block h-full origin-left',
                i === current && 'animate-poster-fill [animation-delay:0ms]',
              )}
            />
          )}
        </span>
      ))}
    </div>
  );
}

function SidePanel({
  tournament,
  bannerUrl,
  steps,
  current,
}: {
  tournament: PublicTournament;
  bannerUrl: string | null;
  steps: string[];
  current: number;
}) {
  const [lead, accent] = splitTournamentName(tournament.name);
  const [first, ...rest] = (accent ? lead : tournament.name).split(/\s+/);
  const lines = [first, rest.join(' ')].filter(Boolean);
  const { filled, max } = spotsOf(tournament);
  const days = tournament.date ? daysUntil(tournament.date) : null;
  const venue = venueLabel(tournament);
  const where = [tournament.date && posterDate(tournament.date), venue].filter(Boolean).join(' · ');

  return (
    <aside className="bg-panel sticky top-0 isolate hidden h-svh [scrollbar-width:none] flex-col gap-7 overflow-x-hidden overflow-y-auto px-10 py-8 text-white lg:flex">
      {bannerUrl && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- organizer's banner photo */}
          <img
            key={bannerUrl}
            src={bannerUrl}
            alt=""
            className="animate-poster-photo absolute inset-0 -z-20 size-full object-cover"
          />
          <div className="bg-panel-veil absolute inset-0 -z-10" aria-hidden />
        </>
      )}
      <div className="flex items-center justify-between gap-3">
        <Link href="/" aria-label={t.backHome} className="rounded-full">
          <BrandLockup />
        </Link>
        <ThemeToggle className="text-white hover:bg-white/15 hover:text-white" />
      </div>

      <span className="poster-cond bg-sun text-ink inline-flex h-6 items-center gap-1.5 self-start px-2.5 text-[11px]">
        <span className="bg-ink size-1.5 animate-pulse rounded-full" aria-hidden />
        {t.title}
      </span>

      <p className="poster-big text-[clamp(3.5rem,6vw,6.5rem)]" aria-hidden>
        {lines.map((line, i) => (
          <span
            key={line}
            className="animate-poster-rise block"
            style={{ animationDelay: `${120 * (i + 1)}ms` }}
          >
            {line}
          </span>
        ))}
        {accent && (
          <span className="font-marker text-sun animate-poster-draw mt-3 block -rotate-3 text-[0.5em] leading-none font-normal tracking-normal normal-case not-italic">
            {accent}
          </span>
        )}
      </p>

      {where &&
        (venue ? (
          <a
            href={mapsUrl(venueAddress(tournament) ?? '')}
            target="_blank"
            rel="noopener noreferrer"
            className="poster-cond inline-flex items-center gap-1.5 self-start text-sm underline underline-offset-4"
          >
            {where}
            <ArrowUpRightIcon className="size-3.5" aria-hidden />
          </a>
        ) : (
          <p className="poster-cond text-sm">{where}</p>
        ))}

      <ol className="flex flex-col gap-3.5">
        {steps.map((step, i) => {
          const state = i < current ? 'done' : i === current ? 'current' : 'todo';
          return (
            <li
              key={step}
              className="animate-poster-slide flex items-center gap-4"
              style={{ animationDelay: `${360 + i * 170}ms` }}
              aria-current={state === 'current' ? 'step' : undefined}
            >
              <span
                className={cn(
                  'poster-cond inline-flex size-9 items-center justify-center text-sm',
                  state === 'done' && 'bg-sun text-ink',
                  state === 'current' && 'text-ink bg-white',
                  state === 'todo' && 'border-2 border-white/40 text-white/60',
                )}
              >
                {state === 'done' ? <CheckIcon className="size-4" strokeWidth={3} /> : i + 1}
              </span>
              <span className={cn('poster-cond text-sm', state === 'todo' && 'text-white/60')}>
                {step}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="animate-poster-rise mt-auto flex flex-col gap-2 border-t border-white/20 pt-6 [animation-delay:900ms]">
        {days !== null && days >= 0 && (
          <>
            <span className="poster-cond text-sun text-[11px]">{t.startsIn}</span>
            <span className="poster-big text-4xl tabular-nums">{t.daysLeft(days)}</span>
          </>
        )}
        {max > 0 && (
          <>
            <span className="poster-cond text-[11px] text-white/75">
              {t.spotsSummary(filled, max)}
            </span>
            <span className="block h-1.5 bg-white/20" aria-hidden>
              <span
                className="bg-sun animate-poster-fill block h-full origin-left"
                style={{ width: `${Math.min(100, (filled / max) * 100)}%` }}
              />
            </span>
          </>
        )}
      </div>
    </aside>
  );
}

/** Yellow slanted main action (continue / submit). */
export function PrimaryAction({
  children,
  className,
  arrow = true,
  ...props
}: ComponentProps<'button'> & { arrow?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        'poster-cond bg-sun text-ink inline-flex h-12 -skew-x-[10deg] items-center justify-center px-6 text-[15px] transition-[filter,opacity] hover:brightness-95 disabled:pointer-events-none disabled:opacity-45 lg:h-14 lg:px-8',
        className,
      )}
    >
      <span className="inline-flex skew-x-[10deg] items-center gap-2.5">
        {children}
        {arrow && <ArrowRightIcon className="size-4" strokeWidth={2.5} aria-hidden />}
      </span>
    </button>
  );
}

/** Outlined slanted secondary action (back). Desktop only: phones use the top bar. */
export function SecondaryAction({ children, className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        'poster-cond border-line bg-card hover:bg-muted hidden h-12 -skew-x-[10deg] items-center border-2 px-6 text-sm transition-colors lg:inline-flex',
        className,
      )}
    >
      <span className="inline-flex skew-x-[10deg]">{children}</span>
    </button>
  );
}

/** Square input with a 2px ink border (poster style). */
export const posterInput =
  'border-line bg-card placeholder:text-muted-foreground focus-visible:ring-brand/40 h-12 w-full border-2 px-4 text-base outline-none focus-visible:ring-4 aria-invalid:border-destructive';

const ACCEPT = 'image/jpeg,image/png,image/webp';

/** Dashed drop target for the team crest (square) or a player photo (round). */
export function ImageDrop({
  kind,
  value,
  onChange,
  label,
  caption,
  round = false,
}: {
  kind: UploadKind;
  value: string | null;
  onChange: (url: string | null) => void;
  /** Accessible name of the file input. */
  label: string;
  caption: string;
  round?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    if (!ACCEPT.split(',').includes(file.type)) {
      toast.error(messages.admin.upload.invalid);
      return;
    }
    setBusy(true);
    try {
      onChange(await uploadImage(file, kind));
    } catch {
      toast.error(messages.admin.upload.failed);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <div className="relative shrink-0">
      <label
        htmlFor={id}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void pick(e.dataTransfer.files[0]);
        }}
        className={cn(
          'group flex cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden border-2 border-dashed text-center transition-colors',
          round
            ? 'border-brand-ink text-brand-ink hover:bg-brand-subtle size-[104px] rounded-full'
            : 'border-line hover:bg-muted size-[120px]',
        )}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- user upload, already resized
          <img src={value} alt="" className="size-full object-cover" />
        ) : busy ? (
          <Loader2Icon className="size-5 animate-spin" aria-hidden />
        ) : (
          <>
            {round ? (
              <CameraIcon className="size-5" aria-hidden />
            ) : (
              <UploadIcon className="size-5" aria-hidden />
            )}
            <span className="poster-cond px-2 text-[10px] leading-tight">{caption}</span>
          </>
        )}
      </label>
      <input
        ref={input}
        id={id}
        type="file"
        accept={ACCEPT}
        aria-label={label}
        className="sr-only"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label={t.removeImage}
          className="bg-ink absolute -top-1.5 -right-1.5 inline-flex size-6 items-center justify-center rounded-full text-white"
        >
          <XIcon className="size-3.5" aria-hidden />
        </button>
      )}
    </div>
  );
}

const firstBanner = (tournament: PublicTournament) =>
  tournament.divisions.find((d) => d.bannerUrl)?.bannerUrl ?? null;
