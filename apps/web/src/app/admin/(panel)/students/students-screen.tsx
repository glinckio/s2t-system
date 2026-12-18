'use client';

import type {
  Student,
  StudentPayment,
  StudentPaymentRequest,
  StudentRequest,
  TrainingClass,
} from '@s2t/shared';
import { Phone } from '@s2t/shared';
import {
  CheckIcon,
  ExternalLinkIcon,
  MessageCircleIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
  UserRoundIcon,
} from 'lucide-react';
import { type FormEvent, type ReactElement, useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { Field } from '@/components/admin/field';
import { FormError } from '@/components/admin/form-error';
import { MoneyInput, parseMoney } from '@/components/admin/money-input';
import { MonthPicker, useMonth } from '@/components/admin/month-picker';
import { PageHeader } from '@/components/admin/page-header';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Textarea } from '@/components/ui/textarea';
import { qk, useStudentPayments, useStudents, useTrainingClasses } from '@/lib/admin-queries';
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
import { receiptFileUrl, ReceiptsReview } from './receipts-review';

const tr = messages.admin.training;
const t = tr.students;

type StatusFilter = 'ALL' | 'PENDING' | 'PAID';

const PAID_BADGE =
  'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 cursor-pointer';
const TO_CHECK_BADGE =
  'bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 cursor-pointer';

export function StudentsScreen() {
  const [month, setMonth] = useMonth();
  const students = useStudents();
  const classes = useTrainingClasses();
  const payments = useStudentPayments(month);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [classId, setClassId] = useState('');

  const paymentBy = useMemo(
    () => new Map((payments.data ?? []).map((p) => [p.studentId, p])),
    [payments.data],
  );
  const classNames = useMemo(
    () => new Map((classes.data ?? []).map((c) => [c.id, c.name])),
    [classes.data],
  );

  const active = (students.data ?? []).filter((s) => s.active);
  const inactive = (students.data ?? []).filter((s) => !s.active);
  const paidCount = active.filter((s) => paymentBy.has(s.id)).length;
  const pendingCents = active
    .filter((s) => !paymentBy.has(s.id))
    .reduce((sum, s) => sum + s.monthlyFeeCents, 0);

  const query = normalize(search);
  const visible = active.filter(
    (s) =>
      (!query || normalize(s.name).includes(query)) &&
      (!classId || s.classIds.includes(classId)) &&
      (status === 'ALL' || (status === 'PAID') === paymentBy.has(s.id)),
  );

  const loading = students.isPending || payments.isPending;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t.title}
        description={t.subtitle}
        actions={
          <StudentDialog
            classes={classes.data ?? []}
            trigger={
              <Button>
                <PlusIcon /> {t.new}
              </Button>
            }
          />
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthPicker month={month} onChange={setMonth} />
        {active.length > 0 && (
          <div className="flex flex-col items-end gap-1.5">
            <p className="text-sm">
              <span className="font-semibold">{t.progress(paidCount, active.length)}</span>
              {pendingCents > 0 && (
                <span className="text-muted-foreground">
                  {' · '}
                  {t.pendingAmount(formatMoney(pendingCents))}
                </span>
              )}
            </p>
            <div
              className="bg-muted h-1.5 w-48 overflow-hidden rounded-full"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={active.length}
              aria-valuenow={paidCount}
              aria-label={t.status}
            >
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${(paidCount / active.length) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>

      <ReceiptsReview students={students.data ?? []} />

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : !students.data?.length ? (
        <div className="surface flex flex-col items-center gap-1 rounded-2xl px-6 py-12 text-center">
          <UserRoundIcon className="text-muted-foreground mb-2 size-8" aria-hidden />
          <p className="font-semibold">{t.empty}</p>
          <p className="text-muted-foreground text-sm">{t.emptyHint}</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-52 flex-1 sm:max-w-xs">
              <SearchIcon
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                aria-hidden
              />
              <Input
                type="search"
                className="pl-9"
                placeholder={t.search}
                aria-label={t.search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="surface flex gap-1 rounded-xl p-1" role="group" aria-label={t.status}>
              {(
                [
                  ['ALL', t.filterAll],
                  ['PENDING', t.filterPending],
                  ['PAID', t.filterPaid],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  size="sm"
                  variant={status === value ? 'default' : 'ghost'}
                  aria-pressed={status === value}
                  onClick={() => setStatus(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <NativeSelect
              aria-label={t.filterClass}
              className="w-auto"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
            >
              <option value="">{t.allClasses}</option>
              {classes.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="surface overflow-x-auto rounded-2xl">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.name}</TableHead>
                  <TableHead className="hidden md:table-cell">{t.classes}</TableHead>
                  <TableHead className="text-right">{t.fee}</TableHead>
                  <TableHead>{formatMonth(month)}</TableHead>
                  <TableHead className="text-right">{messages.common.actions}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((student) => (
                  <StudentRow
                    key={student.id}
                    student={student}
                    month={month}
                    payment={paymentBy.get(student.id)}
                    classNames={classNames}
                    classes={classes.data ?? []}
                  />
                ))}
                {visible.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-muted-foreground py-8 text-center">
                      {t.noResults}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {inactive.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-muted-foreground eyebrow text-[11px]">{t.inactiveSection}</h2>
              <ul className="surface divide-y rounded-2xl">
                {inactive.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 px-4 py-2">
                    <span className="text-muted-foreground text-sm">{s.name}</span>
                    <StudentActions student={s} classes={classes.data ?? []} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function StudentRow({
  student,
  month,
  payment,
  classNames,
  classes,
}: {
  student: Student;
  month: string;
  payment: StudentPayment | undefined;
  classNames: Map<string, string>;
  classes: TrainingClass[];
}) {
  const pay = useApiMutation(
    () =>
      api.put(`/students/${student.id}/payments/${month}`, {
        amountCents: student.monthlyFeeCents,
      }),
    { invalidate: [qk.training], success: t.markedPaid(student.name) },
  );

  return (
    <TableRow>
      <TableCell>
        <div className="font-medium">{student.name}</div>
        {student.phone && <div className="text-muted-foreground text-xs">{student.phone}</div>}
        <div className="text-muted-foreground text-xs md:hidden">
          {student.classIds.map((id) => classNames.get(id)).join(', ')}
        </div>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        <div className="flex flex-wrap gap-1">
          {student.classIds.length ? (
            student.classIds.map((id) => (
              <Badge key={id} variant="outline">
                {classNames.get(id)}
              </Badge>
            ))
          ) : (
            <span className="text-muted-foreground text-xs">{t.noClass}</span>
          )}
        </div>
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {formatMoney(student.monthlyFeeCents)}
      </TableCell>
      <TableCell>
        {payment ? (
          <PaymentDialog
            student={student}
            month={month}
            payment={payment}
            trigger={
              <button type="button" className="flex flex-col items-start gap-0.5 text-left">
                {payment.receiptId && !payment.verifiedAt ? (
                  <Badge className={TO_CHECK_BADGE} title={t.toCheckHint}>
                    <MessageCircleIcon /> {t.toCheck}
                  </Badge>
                ) : (
                  <Badge className={PAID_BADGE}>
                    <CheckIcon /> {t.paid}
                  </Badge>
                )}
                <span className="text-muted-foreground text-xs">
                  {payment.amountCents !== student.monthlyFeeCents
                    ? t.paidDifferent(formatMoney(payment.amountCents))
                    : t.paidOn(formatDate(payment.paidAt))}
                </span>
              </button>
            }
          />
        ) : (
          <div className="flex items-center gap-2">
            <Badge variant="destructive">{t.pending}</Badge>
            <Button
              size="sm"
              variant="outline"
              disabled={pay.isPending}
              onClick={() => pay.mutate(undefined)}
            >
              {t.markPaid}
            </Button>
          </div>
        )}
      </TableCell>
      <TableCell className="text-right">
        <StudentActions student={student} classes={classes} />
      </TableCell>
    </TableRow>
  );
}

function StudentActions({ student, classes }: { student: Student; classes: TrainingClass[] }) {
  const remove = useApiMutation(() => api.delete(`/students/${student.id}`), {
    invalidate: [qk.training],
    success: tr.deleted,
  });
  return (
    <div className="flex justify-end gap-1">
      <StudentDialog
        student={student}
        classes={classes}
        trigger={
          <Button size="icon-sm" variant="ghost" aria-label={messages.common.edit}>
            <PencilIcon />
          </Button>
        }
      />
      <ConfirmDialog
        title={t.deleteTitle(student.name)}
        description={t.deleteHint}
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
  );
}

/** Paid fee details: fix the amount/date or send it back to pending. */
function PaymentDialog({
  student,
  month,
  payment,
  trigger,
}: {
  student: Student;
  month: string;
  payment: StudentPayment;
  trigger: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [paidAt, setPaidAt] = useState('');
  const [notes, setNotes] = useState('');
  const amountCents = parseMoney(amount);
  const url = `/students/${student.id}/payments/${month}`;

  const save = useApiMutation((body: StudentPaymentRequest) => api.put(url, body), {
    invalidate: [qk.training],
    success: tr.saved,
    onSuccess: () => setOpen(false),
  });
  const undo = useApiMutation(() => api.delete(url), {
    invalidate: [qk.training],
    success: t.paymentUndone,
    onSuccess: () => setOpen(false),
  });
  const verify = useApiMutation(() => api.post(`${url}/verify`), {
    invalidate: [qk.training],
    success: t.verified,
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
      notes: notes.trim() || null,
    });
  }

  const formId = `payment-${student.id}`;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setAmount(toMoneyInput(payment.amountCents));
          setPaidAt(toBrazilDateInput(payment.paidAt));
          setNotes(payment.notes ?? '');
          save.reset();
        }
      }}
    >
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.paymentTitle(student.name, formatMonth(month))}</DialogTitle>
        </DialogHeader>
        {payment.receiptId && (
          <div className="bg-muted/60 flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm">
            <span>{payment.verifiedAt ? t.fromReceipt : t.toCheckHint}</span>
            <div className="flex gap-2">
              <a
                href={receiptFileUrl(payment.receiptId)}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ size: 'sm', variant: 'outline' })}
              >
                <ExternalLinkIcon /> {t.viewReceipt}
              </a>
              {!payment.verifiedAt && (
                <Button
                  size="sm"
                  disabled={verify.isPending}
                  onClick={() => verify.mutate(undefined)}
                >
                  <CheckIcon /> {t.verify}
                </Button>
              )}
            </div>
          </div>
        )}
        <form id={formId} className="flex flex-col gap-4" onSubmit={submit} noValidate>
          <div className="grid grid-cols-2 gap-3">
            <Field
              id={`${formId}-amount`}
              label={t.amount}
              error={amountCents === null ? tr.moneyInvalid : undefined}
            >
              <MoneyInput
                id={`${formId}-amount`}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field id={`${formId}-date`} label={t.paidAt}>
              <Input
                id={`${formId}-date`}
                type="date"
                value={paidAt}
                onChange={(e) => setPaidAt(e.target.value)}
              />
            </Field>
          </div>
          <Field id={`${formId}-notes`} label={`${tr.notes} (${messages.common.optional})`}>
            <Textarea
              id={`${formId}-notes`}
              rows={2}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
        </form>
        <FormError error={save.error ?? undo.error ?? verify.error} />
        <DialogFooter className="sm:justify-between">
          <Button
            variant="outline"
            disabled={undo.isPending}
            onClick={() => undo.mutate(undefined)}
          >
            {t.undoPayment}
          </Button>
          <Button type="submit" form={formId} disabled={save.isPending || amountCents === null}>
            {save.isPending ? messages.common.saving : messages.common.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StudentDialog({
  student,
  classes,
  trigger,
}: {
  student?: Student;
  classes: TrainingClass[];
  trigger: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const initial = () => ({
    name: student?.name ?? '',
    phone: student?.phone ?? '',
    payerNames: student?.payerNames.join(', ') ?? '',
    fee: toMoneyInput(student?.monthlyFeeCents),
    classIds: student?.classIds ?? [],
    active: student?.active ?? true,
    notes: student?.notes ?? '',
  });
  const [form, setForm] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const save = useApiMutation(
    (body: StudentRequest) =>
      student ? api.put(`/students/${student.id}`, body) : api.post('/students', body),
    { invalidate: [qk.training], success: tr.saved, onSuccess: () => setOpen(false) },
  );

  const feeCents = parseMoney(form.fee);
  const errors = {
    name: !form.name.trim() ? t.nameRequired : undefined,
    phone: form.phone.trim() && !Phone.safeParse(form.phone).success ? t.phoneInvalid : undefined,
    fee: feeCents === null ? tr.moneyInvalid : undefined,
  };
  const shown = (error: string | undefined) => (submitted ? error : undefined);

  function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean) || feeCents === null) return;
    save.mutate({
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      payerNames: form.payerNames
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean),
      monthlyFeeCents: feeCents,
      classIds: form.classIds,
      active: form.active,
      notes: form.notes.trim() || null,
    });
  }

  const formId = `student-${student?.id ?? 'new'}`;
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
          <DialogTitle>{student ? t.edit : t.new}</DialogTitle>
        </DialogHeader>
        <form id={formId} className="flex flex-col gap-4" onSubmit={submit} noValidate>
          <Field id={`${formId}-name`} label={t.name} error={shown(errors.name)}>
            <Input
              id={`${formId}-name`}
              autoComplete="off"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field
              id={`${formId}-phone`}
              label={`${t.phone} (${messages.common.optional})`}
              error={shown(errors.phone)}
            >
              <Input
                id={`${formId}-phone`}
                type="tel"
                autoComplete="off"
                placeholder="(51) 99999-0000"
                value={form.phone}
                onChange={(e) => set('phone', e.target.value)}
              />
            </Field>
            <Field id={`${formId}-fee`} label={t.fee} error={shown(errors.fee)}>
              <MoneyInput
                id={`${formId}-fee`}
                value={form.fee}
                onChange={(e) => set('fee', e.target.value)}
              />
            </Field>
          </div>
          <p className="text-muted-foreground -mt-2 text-xs">
            {t.feeHint} {t.phoneHint}
          </p>
          <Field id={`${formId}-payers`} label={`${t.payerNames} (${messages.common.optional})`}>
            <Input
              id={`${formId}-payers`}
              autoComplete="off"
              placeholder="Maria Souza, João Souza"
              value={form.payerNames}
              onChange={(e) => set('payerNames', e.target.value)}
            />
          </Field>
          <p className="text-muted-foreground -mt-2 text-xs">{t.payerNamesHint}</p>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">{t.classes}</legend>
            <p className="text-muted-foreground text-xs">
              {classes.length ? t.classesHint : t.noClasses}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {classes.map((c) => {
                const checked = form.classIds.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className="hover:bg-muted/60 flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(on) =>
                        set(
                          'classIds',
                          on ? [...form.classIds, c.id] : form.classIds.filter((id) => id !== c.id),
                        )
                      }
                    />
                    <span className="truncate">{c.name}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <Field id={`${formId}-notes`} label={`${tr.notes} (${messages.common.optional})`}>
            <Textarea
              id={`${formId}-notes`}
              rows={2}
              maxLength={1000}
              value={form.notes}
              onChange={(e) => set('notes', e.target.value)}
            />
          </Field>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span className="flex flex-col">
              <span className="font-medium">{tr.active}</span>
              <span className="text-muted-foreground text-xs">{tr.activeHint}</span>
            </span>
            <Switch checked={form.active} onCheckedChange={(v) => set('active', v)} />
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

const normalize = (value: string) =>
  value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
