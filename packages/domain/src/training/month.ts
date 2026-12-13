/** Billing month as "YYYY-MM". Monthly fees and expenses are tracked per month. */
export type MonthKey = string;

export const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Classes happen in Brazil: the month turns at midnight São Paulo time. */
export const BILLING_TIME_ZONE = 'America/Sao_Paulo';

const calendarDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: BILLING_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
});

/** Month an instant falls in, in Brazil time ("2026-12"). */
export function monthKeyOf(at: Date): MonthKey {
  const parts = calendarDay.formatToParts(at);
  const year = parts.find((p) => p.type === 'year')!.value;
  const month = parts.find((p) => p.type === 'month')!.value;
  return `${year}-${month}`;
}

/** "2026-12" + 1 → "2027-01"; negative deltas go back. */
export function shiftMonth(month: MonthKey, delta: number): MonthKey {
  if (!MONTH_KEY.test(month)) throw new RangeError(`invalid month ${month}`);
  const [year, mon] = month.split('-').map(Number) as [number, number];
  const index = year * 12 + (mon - 1) + delta;
  const y = Math.floor(index / 12);
  const m = index - y * 12 + 1;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
}
