'use client';

import type { PublicCharge } from '@s2t/shared';
import { cn } from 'cn';
import { CheckIcon, CopyIcon, ExternalLinkIcon } from 'lucide-react';
import { useState } from 'react';
import { formatDateTime, formatMoney } from '@/lib/format';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.billing.pix;

/**
 * A Pix to pay: amount, QR code and the "copia e cola" code with a copy button. Colors
 * come from the parent (`currentColor`), so it fits the dark poster and the admin dialog.
 */
export function PixCode({
  charge,
  className,
}: {
  charge: Pick<PublicCharge, 'amountCents' | 'pixCode' | 'pixQrBase64' | 'ticketUrl' | 'expiresAt'>;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!charge.pixCode) return;
    try {
      await navigator.clipboard.writeText(charge.pixCode);
    } catch {
      // Old browsers / no permission: select the text so a long press copies it.
      document.getElementById('pix-code-text')?.focus();
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className={cn('flex flex-col items-center gap-4 sm:flex-row sm:items-start', className)}>
      {charge.pixQrBase64 && (
        // eslint-disable-next-line @next/next/no-img-element -- inline data URL, nothing to optimize
        <img
          src={`data:image/png;base64,${charge.pixQrBase64}`}
          alt={t.qrAlt}
          width={200}
          height={200}
          className="size-[200px] shrink-0 rounded-lg bg-white p-2"
        />
      )}
      <div className="flex w-full min-w-0 flex-col gap-3">
        <p className="text-3xl font-bold tabular-nums">{formatMoney(charge.amountCents)}</p>
        <p className="text-sm opacity-75">{t.validUntil(formatDateTime(charge.expiresAt))}</p>
        {charge.pixCode && (
          <>
            <textarea
              id="pix-code-text"
              readOnly
              rows={3}
              value={charge.pixCode}
              onFocus={(e) => e.currentTarget.select()}
              aria-label={messages.register.pixTitle}
              className="w-full resize-none rounded-md border border-current/25 bg-transparent p-2 font-mono text-xs break-all"
            />
            <button
              type="button"
              onClick={() => void copy()}
              className="bg-brand text-brand-foreground inline-flex h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold transition-opacity hover:opacity-90"
            >
              {copied ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
              {copied ? t.copied : t.copy}
            </button>
          </>
        )}
        {charge.ticketUrl && (
          <a
            href={charge.ticketUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-sm underline underline-offset-4 opacity-80"
          >
            {t.openTicket} <ExternalLinkIcon className="size-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}
