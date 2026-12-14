'use client';

import {
  type BillPaymentRequest,
  type Expense,
  ExpenseCategory,
  type ExpenseRequest,
  type FinanceSettings,
  type FinanceSummary,
  type MonthBill,
} from '@s2t/shared';
import {
  CheckIcon,
  LandmarkIcon,
  PencilIcon,
  PlusIcon,
  ReceiptIcon,
  TrashIcon,
  VolleyballIcon,
} from 'lucide-react';
import { type FormEvent, type ReactElement, type ReactNode, useState } from 'react';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { Field } from '@/components/admin/field';
import { FormError } from '@/components/admin/form-error';
import { MoneyInput, parseMoney } from '@/components/admin/money-input';
import { MonthPicker, useMonth } from '@/components/admin/month-picker';
import { PageHeader } from '@/components/admin/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { qk, useExpenses, useFinanceSummary } from '@/lib/admin-queries';
import { api } from '@/lib/api';
import {
  formatDate,
  formatMoney,
  formatMonth,
  fromDateInput,
  toBrazilDateInput,
  toMoneyInput,
} from '@/lib/format';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const tr = messages.admin.training;
const t = tr.finance;

export function FinanceScreen() {
  const [month, setMonth] = useMonth();
  const summary = useFinanceSummary(month);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t.title}
        description={t.subtitle}
        actions={<MonthPicker month={month} onChange={setMonth} />}
      />
      {summary.data ? (
        <>
          <Overview summary={summary.data} />
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_380px]">
            <BillsSection summary={summary.data} />
            <div className="flex flex-col gap-4">
              <Breakdown summary={summary.data} />
              <BankCard summary={summary.data} />
              <SettingsCard settings={summary.data.settings} />
            </div>
          </div>
        </>
      ) : (
        <Skeleton className="h-48 w-full" />
      )}
      <ExpensesSection />
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: number;
  hint?: ReactNode;
  tone?: 'default' | 'brand';
}) {
  const brand = tone === 'brand';
  return (
    <div
      className={`flex flex-col gap-1 rounded-2xl p-4 ${
        brand ? 'bg-primary text-primary-foreground shadow-sm' : 'surface'
      }`}
    >
      <span className={`text-xs font-medium ${brand ? 'opacity-85' : 'text-muted-foreground'}`}>
        {label}
      </span>
      <span
        className={`font-display text-2xl tabular-nums ${value < 0 && !brand ? 'text-destructive' : ''}`}
      >
        {formatMoney(value)}
      </span>
      {hint && (
        <span className={`text-xs ${brand ? 'opacity-85' : 'text-muted-foreground'}`}>{hint}</span>
      )}
    </div>
  );
}

function Overview({ summary: s }: { summary: FinanceSummary }) {
  const students = s.paidCount + s.pendingCount;
  const bills = s.paidBillsCount + s.unpaidBillsCount;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <Stat label={t.expected} value={s.expectedRevenueCents} hint={t.expectedHint(students)} />
      <Stat
        label={t.received}
        value={s.receivedCents}
        hint={s.pendingCents > 0 ? t.receivedHint(formatMoney(s.pendingCents)) : undefined}
      />
      <Stat
        label={t.paidBills}
        value={s.paidExpensesCents}
        hint={t.paidBillsHint(s.paidBillsCount, bills, formatMoney(s.unpaidExpensesCents))}
      />
      <Stat label={t.reserve} value={s.reserveCents} hint={t.reserveHint} />
      <Stat
        label={t.availableNow}
        value={s.availableNowCents}
        tone="brand"
        hint={t.forecast(formatMoney(s.expectedNetCents))}
      />
    </div>
  );
}

function Breakdown({ summary: s }: { summary: FinanceSummary }) {
  const line = (label: string, cents: number, sign: '+' | '−') => (
    <div className="flex items-baseline justify-between gap-4 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">
        {sign} {formatMoney(cents)}
      </span>
    </div>
  );
  const total = (label: string, cents: number, big = false) => (
    <div className="flex items-baseline justify-between gap-4 border-t-2 py-2.5">
      <span className="font-semibold">{label}</span>
      <span
        className={`tabular-nums ${big ? 'font-display text-xl' : 'font-semibold'} ${
          cents < 0 ? 'text-destructive' : big ? 'text-primary' : ''
        }`}
      >
        {formatMoney(cents)}
      </span>
    </div>
  );
  return (
    <section className="surface flex flex-col rounded-2xl p-5">
      <h2 className="font-semibold">
        {t.breakdown} · {formatMonth(s.month)}
      </h2>
      <div className="mt-2 flex flex-col">
        {line(t.breakdownReceived, s.receivedCents, '+')}
        {line(t.breakdownPaidBills, s.paidExpensesCents, '−')}
        {total(t.cashNow, s.cashNowCents)}
        {line(t.breakdownUnpaidBills, s.unpaidExpensesCents, '−')}
        {line(t.breakdownReserve, s.reserveCents, '−')}
        {total(t.availableNow, s.availableNowCents, true)}
      </div>
      <p className="text-muted-foreground text-xs">
        {t.forecastHint(formatMoney(s.expectedNetCents))}
      </p>
    </section>
  );
}

function BankCard({ summary: s }: { summary: FinanceSummary }) {
  return (
    <div className="surface flex items-center gap-4 rounded-2xl p-5">
      <span className="bg-primary/10 text-primary inline-flex size-10 shrink-0 items-center justify-center rounded-xl">
        <LandmarkIcon className="size-5" aria-hidden />
      </span>
      <div className="flex flex-1 flex-col">
        <span className="text-muted-foreground text-xs font-medium">{t.bank}</span>
        <span className="font-display text-xl tabular-nums">
          {formatMoney(s.settings.bankBalanceCents)}
        </span>
        <span className="text-muted-foreground text-xs">
          {s.reserveCents > 0
            ? t.bankAfter(formatMoney(s.settings.bankBalanceCents + s.reserveCents))
            : t.bankHint}
        </span>
      </div>
    </div>
  );
}

/** Bills of the month with a "Paguei" button each; the summary recalculates on every change. */
function BillsSection({ summary: s }: { summary: FinanceSummary }) {
  const total = s.bills.length;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-semibold">{t.billsTitle}</h2>
          <p className="text-muted-foreground text-sm">{t.billsSubtitle}</p>
        </div>
        {total > 0 && (
          <span className="text-sm font-medium">{t.billsProgress(s.paidBillsCount, total)}</span>
        )}
      </div>
      {total === 0 ? (
        <p className="surface text-muted-foreground rounded-2xl px-4 py-8 text-center text-sm">
          {t.noBills}
        </p>
      ) : (
        <ul className="surface divide-y rounded-2xl">
          {s.bills.map((bill) => (
            <BillRow key={`${bill.kind}-${bill.id}`} bill={bill} month={s.month} />
          ))}
        </ul>
      )}
    </section>
  );
}

const billUrl = (bill: MonthBill, month: string) =>
  bill.kind === 'COURT'
    ? `/training-classes/${bill.id}/court-payments/${month}`
    : `/expenses/${bill.id}/payments/${month}`;

function BillRow({ bill, month }: { bill: MonthBill; month: string }) {
  const pay = useApiMutation(
    () => api.put(billUrl(bill, month), { amountCents: bill.amountCents }),
    { invalidate: [qk.training], success: t.billPaid(bill.name) },
  );
  const Icon = bill.kind === 'COURT' ? VolleyballIcon : ReceiptIcon;
  const paid = bill.payment;

  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <span
        className={`inline-flex size-9 shrink-0 items-center justify-center rounded-xl ${
          paid ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-muted'
        }`}
      >
        {paid ? (
          <CheckIcon className="size-4" aria-hidden />
        ) : (
          <Icon className="size-4" aria-hidden />
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={`truncate font-medium ${paid ? 'text-muted-foreground' : ''}`}>
          {bill.kind === 'COURT' ? t.courtBill(bill.name) : bill.name}
        </span>
        <span className="text-muted-foreground text-xs">
          {t.categories[bill.category]} · {t.budgeted(formatMoney(bill.amountCents))}
        </span>
      </div>
      {paid ? (
        <BillPaymentDialog
          bill={bill}
          month={month}
          trigger={
            <button
              type="button"
              className="hover:bg-muted/60 flex flex-col items-end gap-0.5 rounded-lg px-2 py-1 text-right"
            >
              <span className="text-sm font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                {t.paidAmount(formatMoney(paid.amountCents))}
              </span>
              <span className="text-muted-foreground text-xs">
                {t.paidOn(formatDate(paid.paidAt))}
              </span>
            </button>
          }
        />
      ) : (
        <div className="flex items-center gap-1">
          <BillPaymentDialog
            bill={bill}
            month={month}
            trigger={
              <Button size="sm" variant="ghost" title={t.otherAmount}>
                {t.otherAmount}
              </Button>
            }
          />
          <Button size="sm" disabled={pay.isPending} onClick={() => pay.mutate(undefined)}>
            <CheckIcon /> {t.payBill}
          </Button>
        </div>
      )}
    </li>
  );
}

/** Pay with another amount/date, fix a payment, or send it back to "to pay". */
function BillPaymentDialog({
  bill,
  month,
  trigger,
}: {
  bill: MonthBill;
  month: string;
  trigger: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [paidAt, setPaidAt] = useState('');
  const amountCents = parseMoney(amount);
  const url = billUrl(bill, month);

  const save = useApiMutation((body: BillPaymentRequest) => api.put(url, body), {
    invalidate: [qk.training],
    success: t.billPaid(bill.name),
    onSuccess: () => setOpen(false),
  });
  const undo = useApiMutation(() => api.delete(url), {
    invalidate: [qk.training],
    success: t.billUndone,
    onSuccess: () => setOpen(false),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (amountCents === null) return;
    const day = fromDateInput(paidAt);
    save.mutate({
      amountCents,
      // Noon in Brazil keeps the chosen day whatever the browser's time zone.
      paidAt: day ? new Date(`${day}T12:00:00-03:00`).toISOString() : null,
    });
  }

  const formId = `bill-${bill.kind}-${bill.id}`;
  const name = bill.kind === 'COURT' ? t.courtBill(bill.name) : bill.name;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setAmount(toMoneyInput(bill.payment?.amountCents ?? bill.amountCents));
          setPaidAt(toBrazilDateInput(bill.payment?.paidAt ?? new Date().toISOString()));
          save.reset();
          undo.reset();
        }
      }}
    >
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.billDialogTitle(name, formatMonth(month))}</DialogTitle>
        </DialogHeader>
        <form id={formId} className="flex flex-col gap-4" onSubmit={submit} noValidate>
          <p className="text-muted-foreground text-sm">
            {t.budgeted(formatMoney(bill.amountCents))}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Field
              id={`${formId}-amount`}
              label={t.paidValue}
              error={amountCents === null ? tr.moneyInvalid : undefined}
            >
              <MoneyInput
                id={`${formId}-amount`}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field id={`${formId}-date`} label={t.paidDate}>
              <Input
                id={`${formId}-date`}
                type="date"
                value={paidAt}
                onChange={(e) => setPaidAt(e.target.value)}
              />
            </Field>
          </div>
        </form>
        <FormError error={save.error ?? undo.error} />
        <DialogFooter className={bill.payment ? 'sm:justify-between' : undefined}>
          {bill.payment && (
            <Button
              variant="outline"
              disabled={undo.isPending}
              onClick={() => undo.mutate(undefined)}
            >
              {t.undoBill}
            </Button>
          )}
          <Button type="submit" form={formId} disabled={save.isPending || amountCents === null}>
            {save.isPending ? messages.common.saving : t.payBill}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SettingsCard({ settings }: { settings: FinanceSettings }) {
  const [form, setForm] = useState(() => ({
    venueName: settings.venueName,
    courtFee: toMoneyInput(settings.courtFeePerClassCents),
    reserve: toMoneyInput(settings.monthlyReserveCents),
    bank: toMoneyInput(settings.bankBalanceCents),
  }));
  const courtFee = parseMoney(form.courtFee || '0');
  const reserve = parseMoney(form.reserve || '0');
  const bank = parseMoney(form.bank || '0');
  const save = useApiMutation((body: FinanceSettings) => api.put('/finance/settings', body), {
    invalidate: [qk.training],
    success: tr.saved,
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (courtFee === null || reserve === null || bank === null) return;
    save.mutate({
      venueName: form.venueName.trim(),
      courtFeePerClassCents: courtFee,
      monthlyReserveCents: reserve,
      bankBalanceCents: bank,
    });
  }

  return (
    <form className="surface flex flex-col gap-4 rounded-2xl p-5" onSubmit={submit} noValidate>
      <div>
        <h2 className="font-semibold">{t.settings}</h2>
        <p className="text-muted-foreground text-sm">{t.settingsHint}</p>
      </div>
      <Field id="fin-venue" label={t.venueName}>
        <Input
          id="fin-venue"
          maxLength={120}
          placeholder={t.venuePlaceholder}
          value={form.venueName}
          onChange={(e) => setForm({ ...form, venueName: e.target.value })}
        />
      </Field>
      <Field
        id="fin-court"
        label={t.courtFee}
        hint={t.courtFeeHint}
        error={courtFee === null ? tr.moneyInvalid : undefined}
      >
        <MoneyInput
          id="fin-court"
          value={form.courtFee}
          onChange={(e) => setForm({ ...form, courtFee: e.target.value })}
        />
      </Field>
      <Field
        id="fin-reserve"
        label={t.monthlyReserve}
        hint={t.monthlyReserveHint}
        error={reserve === null ? tr.moneyInvalid : undefined}
      >
        <MoneyInput
          id="fin-reserve"
          value={form.reserve}
          onChange={(e) => setForm({ ...form, reserve: e.target.value })}
        />
      </Field>
      <Field
        id="fin-bank"
        label={t.bankBalance}
        hint={t.bankBalanceHint}
        error={bank === null ? tr.moneyInvalid : undefined}
      >
        <MoneyInput
          id="fin-bank"
          value={form.bank}
          onChange={(e) => setForm({ ...form, bank: e.target.value })}
        />
      </Field>
      <Button type="submit" className="self-end" disabled={save.isPending}>
        {save.isPending ? messages.common.saving : messages.common.save}
      </Button>
    </form>
  );
}

function ExpensesSection() {
  const expenses = useExpenses();

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-semibold">{t.expensesTitle}</h2>
          <p className="text-muted-foreground text-sm">{t.expensesSubtitle}</p>
        </div>
        <ExpenseDialog
          trigger={
            <Button variant="outline">
              <PlusIcon /> {t.newExpense}
            </Button>
          }
        />
      </div>
      {expenses.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <div className="surface overflow-x-auto rounded-2xl">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.expenseName}</TableHead>
                <TableHead className="hidden sm:table-cell">{t.category}</TableHead>
                <TableHead className="text-right">{t.amount}</TableHead>
                <TableHead className="text-right">{messages.common.actions}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expenses.data?.map((expense) => (
                <ExpenseRow key={expense.id} expense={expense} />
              ))}
              {!expenses.data?.length && (
                <TableRow>
                  <TableCell colSpan={4} className="text-muted-foreground py-8 text-center">
                    {t.noExpenses}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

function ExpenseRow({ expense }: { expense: Expense }) {
  const remove = useApiMutation(() => api.delete(`/expenses/${expense.id}`), {
    invalidate: [qk.training],
    success: tr.deleted,
  });
  return (
    <TableRow className={expense.active ? '' : 'opacity-60'}>
      <TableCell>
        <div className="font-medium">
          {expense.name}
          {!expense.active && (
            <Badge variant="secondary" className="ml-2">
              {tr.inactiveStudent}
            </Badge>
          )}
        </div>
        <div className="text-muted-foreground text-xs sm:hidden">
          {t.categories[expense.category]}
        </div>
      </TableCell>
      <TableCell className="hidden sm:table-cell">{t.categories[expense.category]}</TableCell>
      <TableCell className="text-right tabular-nums">{formatMoney(expense.amountCents)}</TableCell>
      <TableCell className="text-right">
        <div className="flex justify-end gap-1">
          <ExpenseDialog
            expense={expense}
            trigger={
              <Button size="icon-sm" variant="ghost" aria-label={messages.common.edit}>
                <PencilIcon />
              </Button>
            }
          />
          <ConfirmDialog
            title={t.deleteExpense(expense.name)}
            description={messages.common.irreversibleHint}
            confirmLabel={messages.common.delete}
            destructive
            onConfirm={() => remove.mutateAsync(undefined)}
            trigger={
              <Button size="icon-sm" variant="ghost" aria-label={messages.common.delete}>
                <TrashIcon />
              </Button>
            }
          />
        </div>
      </TableCell>
    </TableRow>
  );
}

function ExpenseDialog({ expense, trigger }: { expense?: Expense; trigger: ReactElement }) {
  const [open, setOpen] = useState(false);
  const initial = () => ({
    name: expense?.name ?? '',
    category: expense?.category ?? ('SERVICE' as ExpenseCategory),
    amount: toMoneyInput(expense?.amountCents),
    active: expense?.active ?? true,
  });
  const [form, setForm] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const amountCents = parseMoney(form.amount);
  const errors = {
    name: !form.name.trim() ? t.expenseNameRequired : undefined,
    amount: amountCents === null ? tr.moneyInvalid : undefined,
  };
  const shown = (error: string | undefined) => (submitted ? error : undefined);

  const save = useApiMutation(
    (body: ExpenseRequest) =>
      expense ? api.put(`/expenses/${expense.id}`, body) : api.post('/expenses', body),
    { invalidate: [qk.training], success: tr.saved, onSuccess: () => setOpen(false) },
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (errors.name || amountCents === null) return;
    save.mutate({
      name: form.name.trim(),
      category: form.category,
      amountCents,
      active: form.active,
    });
  }

  const formId = `expense-${expense?.id ?? 'new'}`;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setForm(initial());
          setSubmitted(false);
          save.reset();
        }
      }}
    >
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{expense ? t.editExpense : t.newExpense}</DialogTitle>
        </DialogHeader>
        <form id={formId} className="flex flex-col gap-4" onSubmit={submit} noValidate>
          <Field id={`${formId}-name`} label={t.expenseName} error={shown(errors.name)}>
            <Input
              id={`${formId}-name`}
              placeholder={t.expenseNamePlaceholder}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id={`${formId}-category`} label={t.category}>
              <NativeSelect
                id={`${formId}-category`}
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: ExpenseCategory.parse(e.target.value) })
                }
              >
                {ExpenseCategory.options.map((c) => (
                  <option key={c} value={c}>
                    {t.categories[c]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field id={`${formId}-amount`} label={t.amount} error={shown(errors.amount)}>
              <MoneyInput
                id={`${formId}-amount`}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </Field>
          </div>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span className="flex flex-col">
              <span className="font-medium">{tr.active}</span>
              <span className="text-muted-foreground text-xs">{t.expenseActiveHint}</span>
            </span>
            <Switch
              checked={form.active}
              onCheckedChange={(v) => setForm({ ...form, active: v })}
            />
          </label>
        </form>
        <FormError error={save.error} />
        <DialogFooter>
          <Button type="submit" form={formId} disabled={save.isPending}>
            {save.isPending ? messages.common.saving : messages.common.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
