'use client';

import { monthKeyOf, shiftMonth } from '@s2t/domain';
import type { PaymentReceipt, ReceiptAssignRequest, Student } from '@s2t/shared';
import { ExternalLinkIcon, FileTextIcon, RotateCwIcon } from 'lucide-react';
import { useState } from 'react';
import { Field } from '@/components/admin/field';
import { FormError } from '@/components/admin/form-error';
import { MoneyInput, parseMoney } from '@/components/admin/money-input';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { qk, useReceipts } from '@/lib/admin-queries';
import { api } from '@/lib/api';
import { formatDate, formatDateTime, formatMoney, formatMonth, toMoneyInput } from '@/lib/format';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.training.receipts;

export const receiptFileUrl = (id: string) => `/api/receipts/${id}/file`;

/** WhatsApp receipts that were not settled automatically. Hidden when there are none. */
export function ReceiptsReview({ students }: { students: Student[] }) {
  const receipts = useReceipts();
  if (!receipts.data?.length) return null;
  return (
    <section className="flex flex-col gap-3" aria-labelledby="receipts-title">
      <div>
        <h2 id="receipts-title" className="font-semibold">
          {t.title} <Badge variant="secondary">{receipts.data.length}</Badge>
        </h2>
        <p className="text-muted-foreground text-sm">{t.subtitle}</p>
      </div>
      <ul className="grid gap-3 xl:grid-cols-2">
        {receipts.data.map((receipt) => (
          <ReceiptCard key={receipt.id} receipt={receipt} students={students} />
        ))}
      </ul>
    </section>
  );
}

function ReceiptCard({ receipt, students }: { receipt: PaymentReceipt; students: Student[] }) {
  const active = students.filter((s) => s.active);
  const suggested =
    receipt.studentId ?? (receipt.candidateIds.length === 1 ? receipt.candidateIds[0]! : '');
  const [studentId, setStudentId] = useState(suggested);
  const baseMonth = receipt.month ?? monthKeyOf(new Date(receipt.paidAt ?? receipt.receivedAt));
  const [month, setMonth] = useState(baseMonth);
  const [amount, setAmount] = useState(
    toMoneyInput(
      receipt.amountCents ?? students.find((s) => s.id === suggested)?.monthlyFeeCents ?? null,
    ),
  );
  const amountCents = parseMoney(amount);
  const months = [-2, -1, 0, 1, 2].map((d) => shiftMonth(baseMonth, d));

  // Candidates first, then everyone else.
  const ordered = [
    ...active.filter((s) => receipt.candidateIds.includes(s.id)),
    ...active.filter((s) => !receipt.candidateIds.includes(s.id)),
  ];

  const opts = { invalidate: [qk.training] };
  const assign = useApiMutation(
    (body: ReceiptAssignRequest) => api.put(`/receipts/${receipt.id}/assign`, body),
    { ...opts, success: t.assigned },
  );
  const dismiss = useApiMutation(() => api.delete(`/receipts/${receipt.id}`), {
    ...opts,
    success: t.dismissed,
  });
  const retry = useApiMutation(() => api.post(`/receipts/${receipt.id}/retry`), {
    ...opts,
    success: t.retried,
  });
  const busy = assign.isPending || dismiss.isPending || retry.isPending;
  const pending = receipt.status === 'PENDING';
  const reason = pending ? t.reasons.PENDING : receipt.reason && t.reasons[receipt.reason];
  const isPdf = receipt.mimeType === 'application/pdf';

  return (
    <li className="surface flex gap-4 rounded-2xl p-4">
      <a
        href={receiptFileUrl(receipt.id)}
        target="_blank"
        rel="noreferrer"
        className="bg-muted flex h-36 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border"
        aria-label={t.openFile}
      >
        {isPdf ? (
          <FileTextIcon className="text-muted-foreground size-8" aria-hidden />
        ) : (
          // Private file served by the API with the admin's cookie: next/image can't proxy it.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={receiptFileUrl(receipt.id)} alt="" className="size-full object-cover" />
        )}
      </a>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <p className="text-sm font-medium">
            {t.from(receipt.senderName ?? receipt.senderPhone, receipt.senderPhone)}
          </p>
          <p className="text-muted-foreground text-xs">
            {t.receivedAt(formatDateTime(receipt.receivedAt))}
          </p>
          {receipt.message && <p className="text-xs italic">“{receipt.message}”</p>}
          {reason && (
            <p className="text-sm text-amber-700 dark:text-amber-300" role="status">
              {reason}
            </p>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
          <dt className="text-muted-foreground">{t.payer}</dt>
          <dd className="truncate">{receipt.payerName ?? t.unknown}</dd>
          <dt className="text-muted-foreground">{t.receiver}</dt>
          <dd className="truncate">{receipt.receiverName ?? t.unknown}</dd>
          <dt className="text-muted-foreground">{t.amount}</dt>
          <dd className="tabular-nums">
            {receipt.amountCents != null ? formatMoney(receipt.amountCents) : t.unknown}
          </dd>
          <dt className="text-muted-foreground">{t.paidAt}</dt>
          <dd>{receipt.paidAt ? formatDate(receipt.paidAt) : t.unknown}</dd>
        </dl>

        {!pending && (
          <div className="grid grid-cols-2 gap-2">
            <Field id={`receipt-${receipt.id}-student`} label={t.student} className="col-span-2">
              <NativeSelect
                id={`receipt-${receipt.id}-student`}
                value={studentId}
                onChange={(e) => {
                  setStudentId(e.target.value);
                  const fee = active.find((s) => s.id === e.target.value)?.monthlyFeeCents;
                  if (receipt.amountCents == null && fee != null) setAmount(toMoneyInput(fee));
                }}
              >
                <option value="">{t.chooseStudent}</option>
                {ordered.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field id={`receipt-${receipt.id}-month`} label={t.month}>
              <NativeSelect
                id={`receipt-${receipt.id}-month`}
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              >
                {months.map((m) => (
                  <option key={m} value={m}>
                    {formatMonth(m)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field
              id={`receipt-${receipt.id}-amount`}
              label={t.amount}
              error={amountCents === null ? messages.admin.training.moneyInvalid : undefined}
            >
              <MoneyInput
                id={`receipt-${receipt.id}-amount`}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
          </div>
        )}

        <FormError error={assign.error ?? dismiss.error ?? retry.error} />

        <div className="flex flex-wrap items-center gap-2">
          {!pending && (
            <Button
              size="sm"
              disabled={busy || !studentId || amountCents === null}
              onClick={() =>
                amountCents !== null && assign.mutate({ studentId, month, amountCents })
              }
            >
              {t.assign}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={busy || pending}
            onClick={() => retry.mutate(undefined)}
          >
            <RotateCwIcon /> {pending ? t.reading : t.retry}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => dismiss.mutate(undefined)}
          >
            {t.dismiss}
          </Button>
          <a
            href={receiptFileUrl(receipt.id)}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ size: 'sm', variant: 'ghost' })}
          >
            <ExternalLinkIcon /> {t.openFile}
          </a>
        </div>
      </div>
    </li>
  );
}
