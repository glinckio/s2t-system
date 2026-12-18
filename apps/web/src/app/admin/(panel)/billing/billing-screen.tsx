'use client';

import {
  CHARGE_EXPIRATION_MINUTES,
  type Charge,
  type ChargeNotifyResult,
  ChargeStatus,
  type CreateChargeRequest,
  Phone,
} from '@s2t/shared';
import { MailIcon, MessageCircleIcon, PlusIcon, QrCodeIcon, SendIcon, XIcon } from 'lucide-react';
import { type FormEvent, type ReactElement, useState } from 'react';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { Field } from '@/components/admin/field';
import { FormError } from '@/components/admin/form-error';
import { MoneyInput, parseMoney } from '@/components/admin/money-input';
import { PageHeader } from '@/components/admin/page-header';
import { PixCode } from '@/components/pix-code';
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
import { qk, useBillingStatus, useCharge, useCharges } from '@/lib/admin-queries';
import { api } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import { formatPhone } from '@/lib/phone';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.billing;

const STATUS_BADGE: Record<ChargeStatus, string> = {
  PENDING: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  PAID: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  EXPIRED: 'bg-muted text-muted-foreground',
  CANCELLED: 'bg-muted text-muted-foreground',
  REFUNDED: 'bg-destructive/10 text-destructive',
};

type Filter = ChargeStatus | 'ALL';

export function BillingScreen() {
  const [filter, setFilter] = useState<Filter>('ALL');
  const status = useBillingStatus();
  const charges = useCharges(filter);
  const [created, setCreated] = useState<string | null>(null);
  const enabled = status.data?.enabled ?? false;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t.title}
        description={t.subtitle}
        actions={
          <NewChargeDialog
            onCreated={setCreated}
            trigger={
              <Button disabled={!enabled}>
                <PlusIcon /> {t.newCharge}
              </Button>
            }
          />
        }
      />
      {status.data && !enabled && (
        <p className="surface text-muted-foreground rounded-2xl p-4 text-sm">{t.disabled}</p>
      )}

      <div className="flex flex-wrap gap-1.5">
        {(['ALL', ...ChargeStatus.options] as const).map((value) => (
          <Button
            key={value}
            size="sm"
            variant={filter === value ? 'default' : 'outline'}
            onClick={() => setFilter(value)}
          >
            {value === 'ALL' ? t.filterAll : t.status[value]}
          </Button>
        ))}
      </div>

      {charges.data ? (
        <div className="surface overflow-x-auto rounded-2xl">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.columns.payer}</TableHead>
                <TableHead className="hidden md:table-cell">{t.columns.description}</TableHead>
                <TableHead className="text-right">{t.columns.amount}</TableHead>
                <TableHead>{t.columns.status}</TableHead>
                <TableHead className="hidden lg:table-cell">{t.columns.expires}</TableHead>
                <TableHead className="text-right">{messages.common.actions}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {charges.data.map((charge) => (
                <ChargeRow key={charge.id} charge={charge} />
              ))}
              {charges.data.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground py-8 text-center">
                    {t.empty}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      ) : (
        <Skeleton className="h-64 w-full rounded-2xl" />
      )}

      <PixDialog chargeId={created} open={created !== null} onClose={() => setCreated(null)} />
    </div>
  );
}

function ChargeRow({ charge }: { charge: Charge }) {
  const [viewing, setViewing] = useState(false);
  const pending = charge.status === 'PENDING';
  const notify = useApiMutation(
    () => api.post<ChargeNotifyResult>(`/charges/${charge.id}/notify`),
    { invalidate: [qk.charges], success: t.notified },
  );
  const cancel = useApiMutation(() => api.post(`/charges/${charge.id}/cancel`), {
    invalidate: [qk.charges],
    success: t.cancelled,
  });

  return (
    <TableRow>
      <TableCell>
        <div className="font-medium">{charge.payerName}</div>
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
          <span>{t.kind[charge.kind]}</span>
          {charge.payerPhone && <span>{formatPhone(charge.payerPhone)}</span>}
          {charge.whatsappSentAt && (
            <MessageCircleIcon className="size-3.5" aria-label="WhatsApp" />
          )}
          {charge.emailSentAt && <MailIcon className="size-3.5" aria-label="E-mail" />}
        </div>
        <div className="text-muted-foreground text-xs md:hidden">{charge.description}</div>
      </TableCell>
      <TableCell className="hidden max-w-72 truncate md:table-cell" title={charge.description}>
        {charge.description}
      </TableCell>
      <TableCell className="text-right tabular-nums">{formatMoney(charge.amountCents)}</TableCell>
      <TableCell>
        <Badge className={STATUS_BADGE[charge.status]}>{t.status[charge.status]}</Badge>
        {charge.paidAt && (
          <div className="text-muted-foreground mt-0.5 text-xs">
            {formatDateTime(charge.paidAt)}
          </div>
        )}
      </TableCell>
      <TableCell className="text-muted-foreground hidden text-sm lg:table-cell">
        {formatDateTime(charge.expiresAt)}
      </TableCell>
      <TableCell>
        <div className="flex justify-end gap-1">
          {pending && (
            <>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={t.actions.view}
                title={t.actions.view}
                onClick={() => setViewing(true)}
              >
                <QrCodeIcon />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={t.actions.notify}
                title={t.actions.notify}
                disabled={notify.isPending || (!charge.payerPhone && !charge.payerEmail)}
                onClick={() => notify.mutate(undefined)}
              >
                <SendIcon />
              </Button>
            </>
          )}
          {pending && (
            <ConfirmDialog
              title={t.actions.cancel}
              description={t.actions.cancelConfirm}
              confirmLabel={t.actions.cancel}
              destructive
              onConfirm={() => cancel.mutateAsync(undefined)}
              trigger={
                <Button size="icon-sm" variant="ghost" aria-label={t.actions.cancel}>
                  <XIcon />
                </Button>
              }
            />
          )}
        </div>
        <PixDialog
          chargeId={viewing ? charge.id : null}
          open={viewing}
          onClose={() => setViewing(false)}
        />
      </TableCell>
    </TableRow>
  );
}

/** Shows one charge's Pix (the list does not carry the QR image's weight around). */
function PixDialog({
  chargeId,
  open,
  onClose,
}: {
  chargeId: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const charge = useCharge(open ? chargeId : null);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{charge.data?.description ?? t.pix.title}</DialogTitle>
        </DialogHeader>
        {charge.data ? (
          <div className="flex flex-col gap-3">
            <p className="text-muted-foreground text-sm">{charge.data.payerName}</p>
            <PixCode charge={charge.data} />
          </div>
        ) : (
          <Skeleton className="h-52 w-full" />
        )}
      </DialogContent>
    </Dialog>
  );
}

function NewChargeDialog({
  trigger,
  onCreated,
}: {
  trigger: ReactElement;
  onCreated: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const initial = () => ({
    description: '',
    amount: '',
    payerName: '',
    payerPhone: '',
    payerEmail: '',
    expiresInMinutes: CHARGE_EXPIRATION_MINUTES.default,
    notify: true,
  });
  const [form, setForm] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const amountCents = parseMoney(form.amount);
  const errors = {
    description: !form.description.trim() ? messages.register.required : undefined,
    amount: !amountCents ? t.form.invalidAmount : undefined,
    payerName: !form.payerName.trim() ? messages.register.required : undefined,
    payerPhone:
      form.payerPhone.trim() && !Phone.safeParse(form.payerPhone).success
        ? messages.register.invalidPhone
        : undefined,
  };
  const shown = (error: string | undefined) => (submitted ? error : undefined);

  const save = useApiMutation((body: CreateChargeRequest) => api.post<Charge>('/charges', body), {
    invalidate: [qk.charges],
    success: t.created,
    onSuccess: (charge) => {
      setOpen(false);
      onCreated(charge.id);
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean) || !amountCents) return;
    save.mutate({
      description: form.description.trim(),
      amountCents,
      payerName: form.payerName.trim(),
      payerPhone: form.payerPhone.trim() || null,
      payerEmail: form.payerEmail.trim() || null,
      expiresInMinutes: form.expiresInMinutes,
      notify: form.notify,
    });
  }

  const id = 'new-charge';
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
          <DialogTitle>{t.newCharge}</DialogTitle>
        </DialogHeader>
        <form id={id} className="flex flex-col gap-4" onSubmit={submit} noValidate>
          <Field
            id={`${id}-description`}
            label={t.form.description}
            error={shown(errors.description)}
          >
            <Input
              id={`${id}-description`}
              maxLength={120}
              placeholder={t.form.descriptionPlaceholder}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id={`${id}-amount`} label={t.form.amount} error={shown(errors.amount)}>
              <MoneyInput
                id={`${id}-amount`}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </Field>
            <Field id={`${id}-expires`} label={t.form.expires}>
              <NativeSelect
                id={`${id}-expires`}
                value={form.expiresInMinutes}
                onChange={(e) => setForm({ ...form, expiresInMinutes: Number(e.target.value) })}
              >
                {t.expiresOptions.map((o) => (
                  <option key={o.minutes} value={o.minutes}>
                    {o.label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <Field id={`${id}-payer`} label={t.form.payerName} error={shown(errors.payerName)}>
            <Input
              id={`${id}-payer`}
              maxLength={80}
              value={form.payerName}
              onChange={(e) => setForm({ ...form, payerName: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field
              id={`${id}-phone`}
              label={`${t.form.payerPhone} (${t.form.optional})`}
              error={shown(errors.payerPhone)}
            >
              <Input
                id={`${id}-phone`}
                inputMode="tel"
                value={form.payerPhone}
                onChange={(e) => setForm({ ...form, payerPhone: formatPhone(e.target.value) })}
              />
            </Field>
            <Field id={`${id}-email`} label={`${t.form.payerEmail} (${t.form.optional})`}>
              <Input
                id={`${id}-email`}
                type="email"
                value={form.payerEmail}
                onChange={(e) => setForm({ ...form, payerEmail: e.target.value })}
              />
            </Field>
          </div>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span className="font-medium">{t.form.notify}</span>
            <Switch
              checked={form.notify}
              disabled={!form.payerPhone.trim() && !form.payerEmail.trim()}
              onCheckedChange={(v) => setForm({ ...form, notify: v })}
            />
          </label>
        </form>
        <FormError error={save.error} />
        <DialogFooter>
          <Button type="submit" form={id} disabled={save.isPending}>
            {save.isPending ? messages.common.saving : t.form.submit}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
