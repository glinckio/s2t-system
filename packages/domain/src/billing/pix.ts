/**
 * Pix charges (Mercado Pago). Money is in cents everywhere in the app; the provider
 * takes reais with two decimals.
 */

export type ChargeStatus = 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'REFUNDED';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Mercado Pago accepts a Pix expiration between 30 minutes and 30 days after creation. */
export const PIX_MIN_EXPIRATION_MS = 30 * MINUTE;
export const PIX_MAX_EXPIRATION_MS = 30 * DAY;

/** A registration Pix without a payment deadline stays open for 3 days. */
export const REGISTRATION_PIX_DEFAULT_MS = 3 * DAY;

/** 12345 cents → 123.45 (the provider's `transaction_amount`). */
export function centsToAmount(cents: number): number {
  if (!Number.isInteger(cents) || cents <= 0) throw new RangeError(`invalid amount ${cents}`);
  return cents / 100;
}

/** 123.45 → 12345, rounding away float noise (0.1 + 0.2). */
export function amountToCents(amount: number): number {
  return Math.round(amount * 100);
}

/** Keeps an expiration inside what the provider accepts (one extra minute of margin). */
export function clampPixExpiration(now: Date, wanted: Date): Date {
  const min = now.getTime() + PIX_MIN_EXPIRATION_MS + MINUTE;
  const max = now.getTime() + PIX_MAX_EXPIRATION_MS - MINUTE;
  return new Date(Math.min(max, Math.max(min, wanted.getTime())));
}

/**
 * When a registration Pix expires: at the tournament's payment deadline when there is one
 * (still in the future), else after {@link REGISTRATION_PIX_DEFAULT_MS}. Always inside the
 * provider's limits.
 */
export function registrationPixExpiration(now: Date, paymentDeadline: Date | null): Date {
  const wanted =
    paymentDeadline && paymentDeadline.getTime() > now.getTime()
      ? paymentDeadline
      : new Date(now.getTime() + REGISTRATION_PIX_DEFAULT_MS);
  return clampPixExpiration(now, wanted);
}

/**
 * Our status for a Mercado Pago order status (Orders API). A Pix that expired comes back
 * as `canceled` or `failed` with the detail `expired`; a partial refund keeps the charge
 * paid. Unknown statuses return null (keep ours).
 */
export function chargeStatusFromProvider(
  status: string,
  statusDetail?: string | null,
): ChargeStatus | null {
  switch (status) {
    case 'created':
    case 'processing':
    case 'action_required':
      return 'PENDING';
    case 'processed':
      return 'PAID';
    case 'refunded':
    case 'charged_back':
      return 'REFUNDED';
    case 'expired':
      return 'EXPIRED';
    case 'canceled':
    case 'failed':
      return statusDetail === 'expired' ? 'EXPIRED' : 'CANCELLED';
    default:
      return null;
  }
}

/**
 * A charge moves forward only: a webhook that arrives late (pending after paid) never
 * undoes a payment. A paid charge can still be refunded.
 */
export function canMoveCharge(from: ChargeStatus, to: ChargeStatus): boolean {
  if (from === to) return false;
  switch (from) {
    case 'PENDING':
      return true;
    case 'PAID':
      return to === 'REFUNDED';
    case 'EXPIRED':
    case 'CANCELLED':
      // The provider is the source of truth: a Pix paid in its last second still counts.
      return to === 'PAID';
    case 'REFUNDED':
      return false;
  }
}
