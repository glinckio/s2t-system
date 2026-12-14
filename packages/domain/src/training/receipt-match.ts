import { personKey } from '../prizes/prize-pool.js';
import { shiftMonth } from './month.js';

/** A student as seen by the receipt matcher. */
export interface ReceiptStudent {
  id: string;
  name: string;
  /** Other names that may show up on a receipt (parent, partner, company...). */
  payerNames: readonly string[];
  phone: string | null;
  monthlyFeeCents: number;
}

/** What the WhatsApp agent read from a payment receipt and its message. */
export interface ReceiptData {
  /** Payer name printed on the receipt. */
  payerName?: string | null | undefined;
  /** Text the student sent with the receipt ("mensalidade do Pedro"). */
  message?: string | null | undefined;
  /** WhatsApp number that sent the receipt. */
  senderPhone?: string | null | undefined;
  amountCents: number;
}

export type ReceiptMatchStatus = 'MATCHED' | 'AMOUNT_MISMATCH' | 'AMBIGUOUS' | 'UNMATCHED';
export type ReceiptMatchedBy = 'PAYER_NAME' | 'MESSAGE' | 'PHONE';

export interface ReceiptMatch {
  status: ReceiptMatchStatus;
  /** Set when exactly one student was identified (MATCHED or AMOUNT_MISMATCH). */
  studentId: string | null;
  matchedBy: ReceiptMatchedBy | null;
  /** Every student that fit, for manual review when AMBIGUOUS. */
  candidateIds: string[];
}

/** Connectives that banks keep or drop at will ("João da Silva" = "JOAO SILVA"). */
const CONNECTIVES = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

const nameTokens = (name: string) =>
  personKey(name.replace(/[^\p{L}\s]/gu, ' '))
    .split(' ')
    .filter((t) => t && !CONNECTIVES.has(t));

/**
 * `short` fits inside `long`: same first name, then every other token of `short` found in
 * order in `long` — whole, as an initial ("P" for "Pedro") or, for the last token, as a
 * prefix of 4+ letters (banks truncate long names).
 */
function fitsInside(short: readonly string[], long: readonly string[]): boolean {
  if (short.length === 0 || short[0] !== long[0]) return false;
  let at = 1;
  for (let i = 1; i < short.length; i++) {
    const token = short[i]!;
    const isLast = i === short.length - 1;
    let found = false;
    while (at < long.length && !found) {
      const candidate = long[at++]!;
      found =
        candidate === token ||
        (token.length === 1 && candidate.startsWith(token)) ||
        (isLast && token.length >= 4 && candidate.startsWith(token));
    }
    if (!found) return false;
  }
  return true;
}

/**
 * Whether a receipt name and a registered name are the same person. A first name alone
 * is never enough unless the registered name is a single word.
 */
export function namesMatch(receiptName: string, registeredName: string): boolean {
  const a = nameTokens(receiptName);
  const b = nameTokens(registeredName);
  if (a.length === 0 || b.length === 0) return false;
  if (Math.min(a.length, b.length) === 1) return a.length === b.length && a[0] === b[0];
  return a.length <= b.length ? fitsInside(a, b) : fitsInside(b, a);
}

/** The message mentions the student: first and last name, in that order. */
function mentions(message: string, registeredName: string): boolean {
  const words = nameTokens(message);
  const name = nameTokens(registeredName);
  if (name.length < 2) return false;
  const first = words.indexOf(name[0]!);
  return first !== -1 && words.indexOf(name.at(-1)!, first + 1) !== -1;
}

/** Area code + last 8 digits: survives "+55", formatting and the extra mobile 9. */
export function phoneKey(phone: string): string | null {
  let digits = phone.replace(/\D/g, '');
  if (digits.length >= 12 && digits.startsWith('55')) digits = digits.slice(2);
  if (digits.length < 10) return null;
  return digits.slice(0, 2) + digits.slice(-8);
}

/**
 * Finds the student a receipt belongs to. Looks at the payer name first (student name or
 * one of their payer names), then at the message text, then at the sender's phone. When
 * a step finds several students, the later steps are used to break the tie. A payment is
 * only confirmed for a single student whose fee equals the amount paid; anything else is
 * left for the organizer to check by hand.
 */
export function matchReceipt(
  receipt: ReceiptData,
  students: readonly ReceiptStudent[],
): ReceiptMatch {
  const payer = receipt.payerName?.trim();
  const message = receipt.message?.trim();
  const sender = receipt.senderPhone ? phoneKey(receipt.senderPhone) : null;

  const steps: [ReceiptMatchedBy, ReceiptStudent[]][] = [
    [
      'PAYER_NAME',
      payer
        ? students.filter((s) => [s.name, ...s.payerNames].some((n) => namesMatch(payer, n)))
        : [],
    ],
    [
      'MESSAGE',
      message
        ? students.filter((s) => [s.name, ...s.payerNames].some((n) => mentions(message, n)))
        : [],
    ],
    ['PHONE', sender ? students.filter((s) => s.phone && phoneKey(s.phone) === sender) : []],
  ];

  for (const [index, [by, found]] of steps.entries()) {
    if (found.length === 0) continue;
    if (found.length === 1) return decide(found[0]!, by, receipt.amountCents);
    // Tie: keep the candidates that a later step also points to.
    for (const [, later] of steps.slice(index + 1)) {
      const narrowed = found.filter((s) => later.includes(s));
      if (narrowed.length === 1) return decide(narrowed[0]!, by, receipt.amountCents);
    }
    return { status: 'AMBIGUOUS', studentId: null, matchedBy: null, candidateIds: ids(found) };
  }
  return { status: 'UNMATCHED', studentId: null, matchedBy: null, candidateIds: [] };
}

const ids = (students: readonly ReceiptStudent[]) => students.map((s) => s.id);

function decide(student: ReceiptStudent, by: ReceiptMatchedBy, amountCents: number): ReceiptMatch {
  return {
    status: student.monthlyFeeCents === amountCents ? 'MATCHED' : 'AMOUNT_MISMATCH',
    studentId: student.id,
    matchedBy: by,
    candidateIds: [student.id],
  };
}

/** How far back a receipt may settle an unpaid fee, and how far ahead it may prepay. */
export const RECEIPT_MONTH_WINDOW = 2;

/**
 * Month a receipt pays for: the oldest unpaid month from `RECEIPT_MONTH_WINDOW` months
 * before the payment (never before the student joined) up to the payment month; when all
 * of those are paid, the next unpaid month ahead (prepayment). `null` when every month in
 * the window is already paid, so the organizer decides.
 */
export function receiptMonth(input: {
  paymentMonth: string;
  joinedMonth: string;
  paidMonths: readonly string[];
}): string | null {
  const paid = new Set(input.paidMonths);
  const earliest = shiftMonth(input.paymentMonth, -RECEIPT_MONTH_WINDOW);
  let month = input.joinedMonth > earliest ? input.joinedMonth : earliest;
  if (month > input.paymentMonth) month = input.paymentMonth;
  const last = shiftMonth(input.paymentMonth, RECEIPT_MONTH_WINDOW);
  for (; month <= last; month = shiftMonth(month, 1)) {
    if (!paid.has(month)) return month;
  }
  return null;
}

/**
 * The receipt was paid to the organizer: the receiver name printed on it matches one of
 * the accepted names, or the receiver Pix key equals one of the accepted keys (digits only
 * for CPF/phone keys, case-insensitive otherwise).
 */
export function paidToUs(
  receipt: { receiverName?: string | null; receiverKey?: string | null },
  accepted: { names: readonly string[]; keys: readonly string[] },
): boolean {
  const name = receipt.receiverName?.trim();
  if (name && accepted.names.some((n) => namesMatch(name, n))) return true;
  const key = receipt.receiverKey?.trim();
  if (!key) return false;
  const norm = (k: string) => (/[a-z@]/i.test(k) ? k.trim().toLowerCase() : k.replace(/\D/g, ''));
  return accepted.keys.some((k) => norm(k) !== '' && norm(k) === norm(key));
}
