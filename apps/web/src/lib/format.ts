import { decodeSource } from '@s2t/domain';
import type { Category, Modality } from '@s2t/shared';
import { messages } from '@/messages/pt-BR';

export const TIME_ZONE = 'America/Sao_Paulo';

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: TIME_ZONE,
});
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeZone: TIME_ZONE });
const time = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short', timeZone: TIME_ZONE });

export const formatDateTime = (iso: string | null | undefined) =>
  iso ? dateTime.format(new Date(iso)) : '—';
export const formatDate = (iso: string | null | undefined) =>
  iso ? date.format(new Date(iso)) : '—';
export const formatTime = (iso: string | null | undefined) =>
  iso ? time.format(new Date(iso)) : '—';

const deadlineDay = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  timeZone: TIME_ZONE,
});

/** Deadline instant in Brazil time: "10/01 às 23:59". */
export const formatDeadline = (iso: string) =>
  `${deadlineDay.format(new Date(iso))} às ${time.format(new Date(iso))}`;

const shortWeekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: TIME_ZONE });
const calendarDay = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE });

/**
 * Deadline split for the poster, in Brazil time: day "06.02", weekday "sáb", time "23:59"
 * and whole days left from today (0 = today; negative once it is over).
 */
export function deadlineParts(iso: string, now: Date = new Date()) {
  const at = new Date(iso);
  const day = deadlineDay.format(at).replace('/', '.');
  const weekday = shortWeekday.format(at).replace('.', '');
  const daysLeft = Math.round(
    (Date.parse(calendarDay.format(at)) - Date.parse(calendarDay.format(now))) / 86_400_000,
  );
  return { day, weekday, time: time.format(at), daysLeft };
}

/**
 * Tournament day (a calendar date stored at UTC midnight). Formatted in UTC so it never
 * shows the day before in Brazil.
 */
const eventDate = {
  /** "sábado, 13 de fevereiro de 2027" */
  long: new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }),
  /** "13 de fev. de 2027" */
  short: new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeZone: 'UTC' }),
};
export const formatEventDate = (
  iso: string | null | undefined,
  style: keyof typeof eventDate = 'long',
) => (iso ? eventDate[style].format(new Date(iso)) : '—');

/** API day ("2027-02-13T00:00:00.000Z") ⇄ <input type="date"> value ("2027-02-13"). */
export const toDateInput = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '');
export const fromDateInput = (value: string) => value || null;

/** Instant → <input type="date"> value of that day in Brazil ("2026-12-13"). */
export const toBrazilDateInput = (iso: string) => calendarDay.format(new Date(iso));

export const divisionLabel = (d: { modality: Modality; category: Category }) =>
  `${messages.modality[d.modality]} ${messages.category[d.category]}`;

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const wholeMoney = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

/** 15000 → "R$ 150"; 15050 → "R$ 150,50". */
export const formatMoney = (cents: number) =>
  (cents % 100 === 0 ? wholeMoney : money).format(cents / 100);

/** Cents ⇄ money input value ("150" / "150,50"); empty input = not set. */
export const toMoneyInput = (cents: number | null | undefined) =>
  cents == null ? '' : (cents / 100).toFixed(cents % 100 === 0 ? 0 : 2).replace('.', ',');
export const fromMoneyInput = (value: string): number | null => {
  const v = value.trim();
  return v === '' ? null : Math.round(Number(v.replace(/\./g, '').replace(',', '.')) * 100);
};
export const MONEY_INPUT = /^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/;

const monthName = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "2026-12" → "Dezembro de 2026". */
export const formatMonth = (month: string) => {
  const label = monthName.format(new Date(`${month}-01T00:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
};

/** Group index → "A", "B"... */
export const groupLetter = (index: number) => String.fromCharCode(65 + index);

/** Knockout round size → "Final", "Semifinal", "Quartas de final"... */
export function roundLabel(round: number): string {
  return (
    (messages.rounds as Record<number, string>)[round] ?? `${messages.rounds.roundOf} ${round}`
  );
}

/** "G:0:1" → "1º Grupo A"; "W:4:0" → "Vencedor Semifinal 1". */
export function sourceLabel(value: string | null | undefined): string {
  if (!value) return messages.home.toBeDefined;
  const source = decodeSource(value);
  if (!source) return messages.home.toBeDefined;
  if (source.kind === 'GROUP') {
    return `${source.position}º ${messages.competition.group} ${groupLetter(source.groupIndex)}`;
  }
  if (source.kind === 'SEED') return `${messages.competition.seed} ${source.seed}`;
  if (source.kind === 'LOSER') {
    return `${messages.competition.loserOf} ${roundLabel(source.round)}${matchNumber(source)}`;
  }
  if (source.kind === 'LOSERS_WINNER') {
    return `${messages.competition.winnerOf} ${messages.competition.losersShort} ${source.round}.${source.position + 1}`;
  }
  return `${messages.competition.winnerOf} ${roundLabel(source.round)}${matchNumber(source)}`;
}

/** " 2" for "Semifinal 2"; nothing for the final, which is a single match. */
const matchNumber = (source: { round: number; position: number }) =>
  source.round === 2 ? '' : ` ${source.position + 1}`;

/**
 * <input type="datetime-local"> works in the browser's local time.
 * The event happens in Brazil and admins use Brazilian devices, so local == São Paulo.
 */
export function toDateTimeLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDateTimeLocal(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** "Verão 2027 — Praia!" → "verao-2027-praia" */
export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '') // strip accents (combining marks)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/**
 * Display order for match lists: scheduled time first (unscheduled last), then group
 * stage before knockout, group rounds ascending, knockout rounds from first to final.
 */
export function compareMatches(
  a: { scheduledAt: string | null; stage: string; round: number; position: number },
  b: { scheduledAt: string | null; stage: string; round: number; position: number },
): number {
  if (a.scheduledAt !== b.scheduledAt) {
    if (!a.scheduledAt) return 1;
    if (!b.scheduledAt) return -1;
    return a.scheduledAt < b.scheduledAt ? -1 : 1;
  }
  if (a.stage !== b.stage) return STAGE_ORDER[a.stage]! - STAGE_ORDER[b.stage]!;
  if (a.round !== b.round) {
    // Group and losers rounds count up (1, 2…); bracket rounds are sizes counting down (8, 4, 2).
    return a.stage === 'KNOCKOUT' ? b.round - a.round : a.round - b.round;
  }
  return a.position - b.position;
}

const STAGE_ORDER: Record<string, number> = { GROUP: 0, KNOCKOUT: 1, LOSERS: 2, GRAND_FINAL: 3 };

/** "Rodada 2", "Semifinal", "Repescagem — 3ª rodada", "Grande final". */
export function matchPhaseLabel(match: { stage: string; round: number }): string {
  switch (match.stage) {
    case 'GROUP':
      return `${messages.competition.round} ${match.round}`;
    case 'LOSERS':
      return messages.competition.losersRound(match.round);
    case 'GRAND_FINAL':
      return messages.competition.grandFinal;
    default:
      return roundLabel(match.round);
  }
}
