'use client';

import {
  type MailProvider,
  type MailSettings,
  type MailSettingsRequest,
  Phone,
  type WhatsAppConnectResult,
} from '@s2t/shared';
import { CheckCircle2Icon, MailIcon, MessageCircleIcon, QrCodeIcon, SendIcon } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { Field } from '@/components/admin/field';
import { FormError } from '@/components/admin/form-error';
import { PageHeader } from '@/components/admin/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { qk, useMailSettings, useWhatsAppStatus } from '@/lib/admin-queries';
import { api } from '@/lib/api';
import { formatPhone } from '@/lib/phone';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.integrations;

export function IntegrationsScreen() {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader title={t.title} description={t.subtitle} />
      <WhatsAppCard />
      <MailCard />
    </div>
  );
}

// ─── WhatsApp ────────────────────────────────────────────────────────────────

const OK_BADGE = 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
const WAIT_BADGE = 'bg-amber-500/15 text-amber-700 dark:text-amber-300';

function WhatsAppCard() {
  const w = t.whatsapp;
  const [requested, setRequested] = useState<WhatsAppConnectResult | null>(null);
  const [pairingNumber, setPairingNumber] = useState('');
  const status = useWhatsAppStatus(requested !== null);
  const state = status.data?.state;
  // Once the phone reads the QR code the state turns open and the linking step goes away.
  const link = state === 'open' ? null : requested;

  const connect = useApiMutation(
    (number: string | null) =>
      api.post<WhatsAppConnectResult>('/settings/whatsapp/connect', { number }),
    {
      invalidate: [qk.whatsapp],
      onSuccess: (result) => setRequested(result.state === 'open' ? null : result),
    },
  );
  const logout = useApiMutation(() => api.post('/settings/whatsapp/logout'), {
    invalidate: [qk.whatsapp],
    success: w.disconnected,
  });

  const pairingValid = Phone.safeParse(pairingNumber).success;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageCircleIcon className="size-5" /> {w.title}
        </CardTitle>
        <CardDescription>{w.description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!status.data ? (
          <Skeleton className="h-10 w-full" />
        ) : !status.data.configured ? (
          <p className="text-muted-foreground text-sm">{w.notConfigured}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Badge
                className={state === 'open' ? OK_BADGE : state === 'connecting' ? WAIT_BADGE : ''}
                variant={state === 'open' || state === 'connecting' ? 'default' : 'secondary'}
              >
                {state === 'open' && <CheckCircle2Icon />} {w.state[state!]}
              </Badge>
              {state === 'open' && status.data.number && (
                <span className="text-sm">
                  {w.connectedAs(status.data.profileName ?? '', status.data.number)}
                </span>
              )}
              <div className="ml-auto flex gap-2">
                {state !== 'open' && (
                  <Button
                    onClick={() => connect.mutate(null)}
                    disabled={connect.isPending || state === 'unreachable'}
                  >
                    <QrCodeIcon /> {link ? w.newQr : w.connect}
                  </Button>
                )}
                {(state === 'open' || state === 'connecting') && (
                  <ConfirmDialog
                    title={w.disconnect}
                    description={w.disconnectConfirm}
                    confirmLabel={w.disconnect}
                    destructive
                    onConfirm={async () => {
                      await logout.mutateAsync(undefined);
                      setRequested(null);
                    }}
                    trigger={<Button variant="outline">{w.disconnect}</Button>}
                  />
                )}
              </div>
            </div>

            {link && (
              <div className="bg-muted/50 flex flex-col gap-4 rounded-xl p-4 sm:flex-row">
                {link.qrCode && (
                  // eslint-disable-next-line @next/next/no-img-element -- data URL from Evolution
                  <img
                    src={link.qrCode}
                    alt={w.qrAlt}
                    width={240}
                    height={240}
                    className="size-60 shrink-0 rounded-lg bg-white p-2"
                  />
                )}
                <div className="flex flex-col gap-3 text-sm">
                  <p>{w.qrHelp}</p>
                  {link.pairingCode && pairingNumber && (
                    <div>
                      <p className="text-muted-foreground text-xs">{w.pairingCode}</p>
                      <p className="font-mono text-2xl font-bold tracking-[0.2em]">
                        {link.pairingCode}
                      </p>
                      <p className="text-muted-foreground text-xs">{w.pairingHelp}</p>
                    </div>
                  )}
                  <Separator />
                  <Field id="wa-pairing" label={w.pairingNumber} hint={w.pairingHint}>
                    <div className="flex gap-2">
                      <Input
                        id="wa-pairing"
                        inputMode="tel"
                        placeholder="(48) 99999-0000"
                        value={pairingNumber}
                        onChange={(e) => setPairingNumber(formatPhone(e.target.value))}
                      />
                      <Button
                        variant="outline"
                        disabled={!pairingValid || connect.isPending}
                        onClick={() => connect.mutate(pairingNumber)}
                      >
                        {w.pairingAsk}
                      </Button>
                    </div>
                  </Field>
                </div>
              </div>
            )}

            {state === 'open' && <WhatsAppTest />}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function WhatsAppTest() {
  const w = t.whatsapp;
  const [phone, setPhone] = useState('');
  const send = useApiMutation((to: string) => api.post('/settings/whatsapp/test', { phone: to }), {
    success: w.testSent,
  });
  const valid = Phone.safeParse(phone).success;
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) send.mutate(phone);
      }}
    >
      <Separator />
      <Field id="wa-test" label={w.testTitle}>
        <div className="flex gap-2">
          <Input
            id="wa-test"
            inputMode="tel"
            placeholder={w.testPhone}
            value={phone}
            onChange={(e) => setPhone(formatPhone(e.target.value))}
          />
          <Button type="submit" variant="outline" disabled={!valid || send.isPending}>
            <SendIcon /> {w.testSend}
          </Button>
        </div>
      </Field>
    </form>
  );
}

// ─── E-mail ──────────────────────────────────────────────────────────────────

function MailCard() {
  const settings = useMailSettings();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MailIcon className="size-5" /> {t.mail.title}
        </CardTitle>
        <CardDescription>{t.mail.description}</CardDescription>
      </CardHeader>
      <CardContent>
        {settings.data ? (
          <MailForm key={JSON.stringify(settings.data)} initial={settings.data} />
        ) : (
          <Skeleton className="h-72 w-full" />
        )}
      </CardContent>
    </Card>
  );
}

const email = z.email();

/** Rendered once the saved settings exist, so the form starts from them. */
function MailForm({ initial }: { initial: MailSettings }) {
  const m = t.mail;
  const [form, setForm] = useState({
    enabled: initial.enabled,
    provider: initial.provider,
    fromName: initial.fromName,
    fromEmail: initial.fromEmail,
    replyTo: initial.replyTo ?? '',
    smtpHost: initial.smtpHost ?? '',
    smtpPort: initial.smtpPort ? String(initial.smtpPort) : '587',
    smtpSecure: initial.smtpSecure,
    smtpUser: initial.smtpUser ?? '',
    smtpPassword: '',
    resendApiKey: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const smtp = form.provider === 'SMTP';
  const port = Number(form.smtpPort);
  const errors = {
    fromName: !form.fromName.trim() ? messages.register.required : undefined,
    fromEmail: !email.safeParse(form.fromEmail.trim()).success ? m.invalidEmail : undefined,
    replyTo:
      form.replyTo.trim() && !email.safeParse(form.replyTo.trim()).success
        ? m.invalidEmail
        : undefined,
    smtpHost: smtp && !form.smtpHost.trim() ? messages.register.required : undefined,
    smtpPort:
      smtp && !(Number.isInteger(port) && port > 0 && port < 65536)
        ? messages.register.required
        : undefined,
  };
  const shown = (error: string | undefined) => (submitted ? error : undefined);

  const save = useApiMutation(
    (body: MailSettingsRequest) => api.put<MailSettings>('/settings/mail', body),
    { invalidate: [qk.mail], success: m.saved },
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    save.mutate({
      enabled: form.enabled,
      provider: form.provider,
      fromName: form.fromName.trim(),
      fromEmail: form.fromEmail.trim(),
      replyTo: form.replyTo.trim() || null,
      smtpHost: form.smtpHost.trim() || null,
      smtpPort: smtp ? port : null,
      smtpSecure: form.smtpSecure,
      smtpUser: form.smtpUser.trim() || null,
      ...(form.smtpPassword ? { smtpPassword: form.smtpPassword } : {}),
      ...(form.resendApiKey ? { resendApiKey: form.resendApiKey } : {}),
    });
  }

  const id = 'mail';
  return (
    <div className="flex flex-col gap-4">
      <form id={id} className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span className="flex flex-col">
            <span className="font-medium">{m.enabled}</span>
            <span className="text-muted-foreground text-xs">
              {initial.ready ? m.ready : m.notReady}
            </span>
          </span>
          <Switch
            checked={form.enabled}
            onCheckedChange={(v) => setForm({ ...form, enabled: v })}
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field id={`${id}-from-name`} label={m.fromName} error={shown(errors.fromName)}>
            <Input
              id={`${id}-from-name`}
              placeholder="S2T Vôlei"
              value={form.fromName}
              onChange={(e) => setForm({ ...form, fromName: e.target.value })}
            />
          </Field>
          <Field id={`${id}-from-email`} label={m.fromEmail} error={shown(errors.fromEmail)}>
            <Input
              id={`${id}-from-email`}
              type="email"
              placeholder="pix@seudominio.com.br"
              value={form.fromEmail}
              onChange={(e) => setForm({ ...form, fromEmail: e.target.value })}
            />
          </Field>
        </div>
        <Field
          id={`${id}-reply`}
          label={`${m.replyTo} (${m.optional})`}
          error={shown(errors.replyTo)}
        >
          <Input
            id={`${id}-reply`}
            type="email"
            value={form.replyTo}
            onChange={(e) => setForm({ ...form, replyTo: e.target.value })}
          />
        </Field>

        <Field id={`${id}-provider`} label={m.provider}>
          <NativeSelect
            id={`${id}-provider`}
            value={form.provider}
            onChange={(e) => setForm({ ...form, provider: e.target.value as MailProvider })}
          >
            {(['SMTP', 'RESEND'] as const).map((p) => (
              <option key={p} value={p}>
                {m.providers[p]}
              </option>
            ))}
          </NativeSelect>
        </Field>

        {smtp ? (
          <>
            <p className="text-muted-foreground text-xs">{m.gmailHint}</p>
            <div className="grid gap-3 sm:grid-cols-[1fr_110px]">
              <Field id={`${id}-host`} label={m.smtpHost} error={shown(errors.smtpHost)}>
                <Input
                  id={`${id}-host`}
                  placeholder="smtp.gmail.com"
                  value={form.smtpHost}
                  onChange={(e) => setForm({ ...form, smtpHost: e.target.value })}
                />
              </Field>
              <Field id={`${id}-port`} label={m.smtpPort} error={shown(errors.smtpPort)}>
                <Input
                  id={`${id}-port`}
                  inputMode="numeric"
                  value={form.smtpPort}
                  onChange={(e) =>
                    setForm({ ...form, smtpPort: e.target.value.replace(/\D/g, '') })
                  }
                />
              </Field>
            </div>
            <label className="flex items-center justify-between gap-3 text-sm">
              <span className="flex flex-col">
                <span className="font-medium">{m.smtpSecure}</span>
                <span className="text-muted-foreground text-xs">{m.smtpSecureHint}</span>
              </span>
              <Switch
                checked={form.smtpSecure}
                onCheckedChange={(v) =>
                  setForm({ ...form, smtpSecure: v, smtpPort: v ? '465' : '587' })
                }
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id={`${id}-user`} label={m.smtpUser}>
                <Input
                  id={`${id}-user`}
                  autoComplete="off"
                  value={form.smtpUser}
                  onChange={(e) => setForm({ ...form, smtpUser: e.target.value })}
                />
              </Field>
              <Field
                id={`${id}-password`}
                label={m.smtpPassword}
                hint={initial.hasSmtpPassword ? m.passwordSaved : undefined}
              >
                <Input
                  id={`${id}-password`}
                  type="password"
                  autoComplete="new-password"
                  placeholder={initial.hasSmtpPassword ? '••••••••' : ''}
                  value={form.smtpPassword}
                  onChange={(e) => setForm({ ...form, smtpPassword: e.target.value })}
                />
              </Field>
            </div>
          </>
        ) : (
          <Field
            id={`${id}-resend`}
            label={m.resendApiKey}
            hint={initial.hasResendApiKey ? m.resendKeySaved : m.resendHint}
          >
            <Input
              id={`${id}-resend`}
              type="password"
              autoComplete="new-password"
              placeholder={initial.hasResendApiKey ? '••••••••' : 're_…'}
              value={form.resendApiKey}
              onChange={(e) => setForm({ ...form, resendApiKey: e.target.value })}
            />
          </Field>
        )}
      </form>
      <FormError error={save.error} />
      <div className="flex justify-end">
        <Button type="submit" form={id} disabled={save.isPending}>
          {save.isPending ? messages.common.saving : m.save}
        </Button>
      </div>
      {initial.ready && <MailTest />}
    </div>
  );
}

function MailTest() {
  const m = t.mail;
  const [to, setTo] = useState('');
  const send = useApiMutation(
    (address: string) => api.post('/settings/mail/test', { to: address }),
    {
      success: m.testSent,
    },
  );
  const valid = email.safeParse(to.trim()).success;
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) send.mutate(to.trim());
      }}
    >
      <Separator />
      <Field id="mail-test" label={m.testTitle}>
        <div className="flex gap-2">
          <Input
            id="mail-test"
            type="email"
            placeholder={m.testTo}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
          <Button type="submit" variant="outline" disabled={!valid || send.isPending}>
            <SendIcon /> {m.testSend}
          </Button>
        </div>
      </Field>
    </form>
  );
}
