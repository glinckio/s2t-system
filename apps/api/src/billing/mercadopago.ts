import { Inject, Injectable } from '@nestjs/common';
import { centsToAmount } from '@s2t/domain';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { ENV, type Env } from '../config/env.js';

const API = 'https://api.mercadopago.com';

/** A Mercado Pago order (Orders API) with one Pix payment, as far as charges need it. */
export interface ProviderOrder {
  /** "ORD01…": stored as `providerPaymentId`. */
  id: string;
  status: string;
  statusDetail: string | null;
  /** Our charge id (sent as `external_reference`). */
  externalReference: string | null;
  pixCode: string | null;
  pixQrBase64: string | null;
  ticketUrl: string | null;
  /** When the order was last updated: the payment time once it is processed. */
  updatedAt: Date | null;
}

export interface CreatePixInput {
  /** Our charge id: idempotency key and `external_reference`. */
  chargeId: string;
  amountCents: number;
  description: string;
  payerEmail: string;
  payerName: string;
  expiresAt: Date;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null;
const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null;
const date = (v: unknown): Date | null => {
  const s = str(v);
  const d = s ? new Date(s) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

/** Reads the fields we use from a `/v1/orders` response. */
export function parseOrder(body: unknown): ProviderOrder {
  const o = obj(body);
  const id = str(o?.id);
  const status = str(o?.status);
  if (!o || !id || !status) throw new Error('Mercado Pago returned no order');
  const payments = obj(o.transactions)?.payments;
  const method = obj(obj(Array.isArray(payments) ? payments[0] : null)?.payment_method);
  return {
    id,
    status,
    statusDetail: str(o.status_detail),
    externalReference: str(o.external_reference),
    pixCode: str(method?.qr_code),
    pixQrBase64: str(method?.qr_code_base64),
    ticketUrl: str(method?.ticket_url),
    updatedAt: date(o.last_updated_date),
  };
}

/** 90 061 000 ms → "P1DT1H1M" (ISO 8601 duration, whole minutes): the Pix `expiration_time`. */
export function isoDuration(ms: number): string {
  const total = Math.max(1, Math.floor(ms / 60_000));
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const minutes = total % 60;
  const time = `${hours ? `${hours}H` : ''}${minutes ? `${minutes}M` : ''}`;
  return `P${days ? `${days}D` : ''}${time ? `T${time}` : ''}`;
}

/** "Ana Maria Souza" → { first_name: "Ana", last_name: "Maria Souza" }. */
export function splitName(name: string): { first_name: string; last_name?: string } {
  const [first = name, ...rest] = name.trim().split(/\s+/);
  return rest.length ? { first_name: first, last_name: rest.join(' ') } : { first_name: first };
}

/**
 * Checks a webhook's `x-signature` ("ts=…,v1=…"): HMAC-SHA256 of
 * `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` with the webhook secret. A missing
 * value leaves its pair out of the manifest, as Mercado Pago does.
 */
export function validSignature(input: {
  xSignature: string | undefined;
  xRequestId: string | undefined;
  dataId: string | undefined;
  secret: string;
}): boolean {
  if (!input.xSignature) return false;
  let ts: string | undefined;
  let v1: string | undefined;
  for (const part of input.xSignature.split(',')) {
    const [key, value] = part.split('=').map((s) => s?.trim());
    if (key === 'ts') ts = value;
    else if (key === 'v1') v1 = value;
  }
  if (!ts || !v1) return false;
  let manifest = '';
  if (input.dataId) manifest += `id:${input.dataId.toLowerCase()};`;
  if (input.xRequestId) manifest += `request-id:${input.xRequestId};`;
  manifest += `ts:${ts};`;
  const expected = createHmac('sha256', input.secret).update(manifest).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(v1.toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Mercado Pago Orders API (online Pix only). */
@Injectable()
export class MercadoPagoClient {
  constructor(@Inject(ENV) private readonly env: Env) {}

  get enabled(): boolean {
    return Boolean(this.env.MERCADOPAGO_ACCESS_TOKEN);
  }

  /**
   * Creates an order with one Pix payment. In test mode, a payer whose first name is
   * "APRO" gets the Pix approved automatically (and the webhook fires).
   */
  createPix(input: CreatePixInput, now = new Date()): Promise<ProviderOrder> {
    const amount = centsToAmount(input.amountCents).toFixed(2);
    return this.request('POST', '/v1/orders', input.chargeId, {
      type: 'online',
      processing_mode: 'automatic',
      external_reference: input.chargeId,
      description: input.description,
      total_amount: amount,
      payer: { email: input.payerEmail, ...splitName(input.payerName) },
      transactions: {
        payments: [
          {
            amount,
            payment_method: { id: 'pix', type: 'bank_transfer' },
            expiration_time: isoDuration(input.expiresAt.getTime() - now.getTime()),
          },
        ],
      },
    });
  }

  getOrder(id: string): Promise<ProviderOrder> {
    return this.request('GET', `/v1/orders/${encodeURIComponent(id)}`);
  }

  /** Only an order still waiting for the transfer can be cancelled. */
  cancelOrder(id: string): Promise<ProviderOrder> {
    return this.request('POST', `/v1/orders/${encodeURIComponent(id)}/cancel`, `cancel-${id}`);
  }

  private async request(
    method: string,
    path: string,
    idempotencyKey?: string,
    body?: unknown,
  ): Promise<ProviderOrder> {
    if (!this.enabled) throw new Error('Mercado Pago is not configured');
    const res = await fetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.env.MERCADOPAGO_ACCESS_TOKEN}`,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    const json: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const errors = obj(json)?.errors;
      const first = obj(Array.isArray(errors) ? errors[0] : null);
      const message = str(first?.code) ?? str(obj(json)?.message) ?? '';
      throw new Error(`Mercado Pago ${method} ${path} failed: HTTP ${res.status} ${message}`);
    }
    return parseOrder(json);
  }
}
