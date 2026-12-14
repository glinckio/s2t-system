import { z } from 'zod';
import { Phone, TrimmedName, Uuid } from './common.js';

/**
 * Volleyball training classes ("turmas"), their students, monthly fees and the
 * organizer's monthly bookkeeping. Money is always in cents.
 */

const Cents = z.number().int().min(0).max(100_000_000);
const Notes = z.string().trim().max(1000).nullish();

/** "YYYY-MM" — the month a fee or summary refers to. */
export const MonthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export type MonthKey = z.infer<typeof MonthKey>;

/** 0 = Sunday … 6 = Saturday (same as Date#getDay). */
export const Weekday = z.number().int().min(0).max(6);

/** "19:30" */
export const ClockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const TrainingClassRequest = z.object({
  name: TrimmedName,
  weekdays: z
    .array(Weekday)
    .min(1)
    .max(7)
    .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
  startTime: ClockTime,
  endTime: ClockTime.nullish(),
  active: z.boolean().default(true),
  notes: Notes,
});
export type TrainingClassRequest = z.infer<typeof TrainingClassRequest>;

export interface TrainingClass {
  id: string;
  name: string;
  weekdays: number[];
  startTime: string;
  endTime: string | null;
  active: boolean;
  notes: string | null;
  /** Active students enrolled. */
  studentCount: number;
  createdAt: string;
  updatedAt: string;
}

export const StudentRequest = z.object({
  name: TrimmedName,
  phone: Phone.nullish(),
  monthlyFeeCents: Cents,
  /** Classes the student is in (one or more; a guest can be added to any class). */
  classIds: z.array(Uuid).max(50).default([]),
  active: z.boolean().default(true),
  notes: Notes,
});
export type StudentRequest = z.infer<typeof StudentRequest>;

export interface Student {
  id: string;
  name: string;
  phone: string | null;
  monthlyFeeCents: number;
  classIds: string[];
  active: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Marks a student's fee as paid for a month (manual confirmation). */
export const StudentPaymentRequest = z.object({
  amountCents: Cents,
  /** When the money arrived; defaults to now. */
  paidAt: z.iso.datetime().nullish(),
  notes: Notes,
});
export type StudentPaymentRequest = z.infer<typeof StudentPaymentRequest>;

export interface StudentPayment {
  id: string;
  studentId: string;
  month: string;
  amountCents: number;
  paidAt: string;
  notes: string | null;
}

export const ExpenseCategory = z.enum(['COURT', 'CREDIT_CARD', 'SERVICE', 'SUBSCRIPTION', 'OTHER']);
export type ExpenseCategory = z.infer<typeof ExpenseCategory>;

/** A fixed monthly expense (website, credit card, Claude Code subscription...). */
export const ExpenseRequest = z.object({
  name: TrimmedName,
  category: ExpenseCategory,
  amountCents: Cents,
  active: z.boolean().default(true),
  notes: Notes,
});
export type ExpenseRequest = z.infer<typeof ExpenseRequest>;

export interface Expense {
  id: string;
  name: string;
  category: ExpenseCategory;
  amountCents: number;
  active: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Marks a bill (fixed expense or court rent of a class) as paid in a month. */
export const BillPaymentRequest = z.object({
  /** What was actually paid; defaults to the budgeted amount in the web form. */
  amountCents: Cents,
  /** When it was paid; defaults to now. */
  paidAt: z.iso.datetime().nullish(),
});
export type BillPaymentRequest = z.infer<typeof BillPaymentRequest>;

/** One bill of a month and whether it was paid. */
export interface MonthBill {
  /** EXPENSE = fixed expense; COURT = court rent of a class. */
  kind: 'EXPENSE' | 'COURT';
  /** Expense id or class id, depending on `kind`. */
  id: string;
  name: string;
  category: ExpenseCategory;
  /** Budgeted monthly amount. */
  amountCents: number;
  payment: { amountCents: number; paidAt: string } | null;
}

/** Bookkeeping settings set by the organizer. */
export const FinanceSettings = z.object({
  /** Partner venue where every class plays (a single one for now). */
  venueName: z.string().trim().max(120).default(''),
  /**
   * Court rent per class per month: the venue charges one hour per class, so every
   * active class costs this amount each month.
   */
  courtFeePerClassCents: Cents.default(0),
  /** Amount kept in the bank every month (not withdrawn). */
  monthlyReserveCents: Cents.default(0),
  /** How much is saved in the bank today, typed by hand to avoid opening the bank app. */
  bankBalanceCents: Cents.default(0),
});
export type FinanceSettings = z.infer<typeof FinanceSettings>;

export interface FinanceSummary {
  month: string;
  settings: FinanceSettings;
  expectedRevenueCents: number;
  receivedCents: number;
  pendingCents: number;
  paidCount: number;
  pendingCount: number;
  courtCostsCents: number;
  otherExpensesCents: number;
  totalExpensesCents: number;
  paidExpensesCents: number;
  unpaidExpensesCents: number;
  paidBillsCount: number;
  unpaidBillsCount: number;
  reserveCents: number;
  /** Left to withdraw if every student pays. */
  expectedNetCents: number;
  /** Received − bills already paid. */
  cashNowCents: number;
  /** Money in hand − bills still to pay − bank reserve. */
  availableNowCents: number;
  /** Every bill of the month with its payment status. */
  bills: MonthBill[];
}
