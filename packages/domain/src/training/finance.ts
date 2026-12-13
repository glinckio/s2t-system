/** An active student and the fee they owe every month (in cents). */
export interface BillableStudent {
  id: string;
  monthlyFeeCents: number;
}

/** A fee payment registered for the month being summarized. */
export interface MonthPayment {
  studentId: string;
  amountCents: number;
}

/** A bill of the month: a fixed expense or the court rent of a class. */
export interface BillAmount {
  /** Budgeted monthly amount. */
  amountCents: number;
  /** What was actually paid this month (e.g. the credit card bill varies); null = not paid yet. */
  paidCents: number | null;
}

export interface MonthlyFinanceInput {
  students: readonly BillableStudent[];
  payments: readonly MonthPayment[];
  /** Fixed monthly expenses (credit card, website, subscriptions...). */
  expenses: readonly BillAmount[];
  /** Monthly court rent of each class. */
  courtCosts: readonly BillAmount[];
  /** Amount set aside in the bank every month (never withdrawn). */
  reserveCents: number;
}

/**
 * How the month closes. No cash-flow bookkeeping on purpose: just what should come in,
 * what goes out, what is kept in the bank and what is left to withdraw.
 */
export interface MonthlyFinanceSummary {
  /** Sum of the fees of every active student. */
  expectedRevenueCents: number;
  /** Sum of the payments registered for the month. */
  receivedCents: number;
  /** Fees of the students who have not paid yet. */
  pendingCents: number;
  paidCount: number;
  pendingCount: number;
  /** Court rent of the month (amount paid, or budgeted while unpaid). */
  courtCostsCents: number;
  otherExpensesCents: number;
  /** Court rent + other expenses. */
  totalExpensesCents: number;
  /** Bills already paid this month. */
  paidExpensesCents: number;
  /** Bills still to pay this month. */
  unpaidExpensesCents: number;
  paidBillsCount: number;
  unpaidBillsCount: number;
  reserveCents: number;
  /** What is left to withdraw if every student pays. */
  expectedNetCents: number;
  /** Money in hand: received − bills already paid. */
  cashNowCents: number;
  /**
   * What can be withdrawn right now without hurting the month: money in hand, minus the
   * bills still to pay and the bank reserve.
   */
  availableNowCents: number;
}

const sum = (values: readonly number[]) => values.reduce((total, v) => total + v, 0);
/** A paid bill counts for what was paid; an unpaid one for its budgeted amount. */
const billCost = (bill: BillAmount) => bill.paidCents ?? bill.amountCents;

export function summarizeMonth(input: MonthlyFinanceInput): MonthlyFinanceSummary {
  const paid = new Set(input.payments.map((p) => p.studentId));
  const pending = input.students.filter((s) => !paid.has(s.id));

  const expectedRevenueCents = sum(input.students.map((s) => s.monthlyFeeCents));
  const receivedCents = sum(input.payments.map((p) => p.amountCents));

  const bills = [...input.courtCosts, ...input.expenses];
  const paidBills = bills.filter((b) => b.paidCents !== null);
  const unpaidBills = bills.filter((b) => b.paidCents === null);
  const courtCostsCents = sum(input.courtCosts.map(billCost));
  const otherExpensesCents = sum(input.expenses.map(billCost));
  const totalExpensesCents = courtCostsCents + otherExpensesCents;
  const paidExpensesCents = sum(paidBills.map(billCost));
  const unpaidExpensesCents = sum(unpaidBills.map(billCost));
  const cashNowCents = receivedCents - paidExpensesCents;

  return {
    expectedRevenueCents,
    receivedCents,
    pendingCents: sum(pending.map((s) => s.monthlyFeeCents)),
    paidCount: input.students.length - pending.length,
    pendingCount: pending.length,
    courtCostsCents,
    otherExpensesCents,
    totalExpensesCents,
    paidExpensesCents,
    unpaidExpensesCents,
    paidBillsCount: paidBills.length,
    unpaidBillsCount: unpaidBills.length,
    reserveCents: input.reserveCents,
    expectedNetCents: expectedRevenueCents - totalExpensesCents - input.reserveCents,
    cashNowCents,
    availableNowCents: cashNowCents - unpaidExpensesCents - input.reserveCents,
  };
}
