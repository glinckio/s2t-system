import { html, type SafeHtml } from '@nestjs/mail';

/** What the payer receives on WhatsApp and by e-mail (copy in pt-BR). */
export interface ChargeMessageInput {
  payerName: string;
  description: string;
  amountCents: number;
  pixCode: string;
  expiresAt: Date;
  ticketUrl: string | null;
}

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dateTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export const formatMoney = (cents: number) => money.format(cents / 100).replace(/ /g, ' ');
export const formatDateTime = (at: Date) => dateTime.format(at).replace(',', ' às');

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/**
 * Two WhatsApp messages: the details, then the Pix code alone, so the payer can copy it
 * with a long press. No QR image (the payer is on the phone that pays).
 */
export function whatsappTexts(c: ChargeMessageInput): [string, string] {
  return [
    [
      `Olá, ${firstName(c.payerName)}! 🏐`,
      '',
      `Segue o Pix de *${c.description}*.`,
      `Valor: *${formatMoney(c.amountCents)}*`,
      `Válido até ${formatDateTime(c.expiresAt)}.`,
      '',
      'Copie o código da próxima mensagem e cole no app do seu banco, em Pix › Copia e Cola. A confirmação é automática.',
    ].join('\n'),
    c.pixCode,
  ];
}

export function emailContent(c: ChargeMessageInput): {
  subject: string;
  html: SafeHtml;
  text: string;
} {
  const amount = formatMoney(c.amountCents);
  const until = formatDateTime(c.expiresAt);
  const subject = `Pix: ${c.description}`;
  const text = [
    `Olá, ${firstName(c.payerName)}!`,
    '',
    `Segue o Pix de ${c.description}.`,
    `Valor: ${amount}`,
    `Válido até ${until}.`,
    '',
    'Pix Copia e Cola:',
    c.pixCode,
    ...(c.ticketUrl ? ['', `Ou pague por aqui: ${c.ticketUrl}`] : []),
    '',
    'A confirmação é automática assim que o pagamento cair.',
  ].join('\n');
  const body = html`<div style="font-family:Arial,sans-serif;max-width:520px;color:#1a1a1a">
    <p>Olá, ${firstName(c.payerName)}!</p>
    <p>Segue o Pix de <strong>${c.description}</strong>.</p>
    <p style="font-size:20px;margin:16px 0"><strong>${amount}</strong></p>
    <p>Válido até ${until}.</p>
    <p style="margin-top:24px"><strong>Pix Copia e Cola</strong></p>
    <p
      style="font-family:monospace;font-size:13px;word-break:break-all;background:#f3effa;padding:12px;border-radius:8px"
    >
      ${c.pixCode}
    </p>
    ${c.ticketUrl ? html`<p><a href="${c.ticketUrl}" style="color:#6D2EC0">Ver QR code e pagar</a></p>` : ''}
    <p style="color:#666;font-size:13px">A confirmação é automática assim que o pagamento cair.</p>
  </div>`;
  return { subject, html: body, text };
}
