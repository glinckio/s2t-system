import { describe, expect, it } from 'vitest';
import {
  amountToCents,
  canMoveCharge,
  centsToAmount,
  chargeStatusFromProvider,
  clampPixExpiration,
  PIX_MAX_EXPIRATION_MS,
  PIX_MIN_EXPIRATION_MS,
  REGISTRATION_PIX_DEFAULT_MS,
  registrationPixExpiration,
} from './pix.js';

const now = new Date('2026-12-18T12:00:00Z');
const after = (ms: number) => new Date(now.getTime() + ms);

describe('money', () => {
  it('converts cents to reais and back', () => {
    expect(centsToAmount(12345)).toBe(123.45);
    expect(centsToAmount(100)).toBe(1);
    expect(amountToCents(0.1 + 0.2)).toBe(30);
    expect(amountToCents(150)).toBe(15000);
  });

  it('rejects zero, negative and fractional cents', () => {
    expect(() => centsToAmount(0)).toThrow(RangeError);
    expect(() => centsToAmount(-5)).toThrow(RangeError);
    expect(() => centsToAmount(1.5)).toThrow(RangeError);
  });
});

describe('clampPixExpiration', () => {
  it('keeps a valid expiration', () => {
    const wanted = after(24 * 3600_000);
    expect(clampPixExpiration(now, wanted)).toEqual(wanted);
  });

  it('pushes too-short expirations to the minimum', () => {
    const at = clampPixExpiration(now, after(60_000));
    expect(at.getTime() - now.getTime()).toBeGreaterThan(PIX_MIN_EXPIRATION_MS);
  });

  it('pulls too-long expirations to the maximum', () => {
    const at = clampPixExpiration(now, after(90 * 24 * 3600_000));
    expect(at.getTime() - now.getTime()).toBeLessThan(PIX_MAX_EXPIRATION_MS);
  });
});

describe('registrationPixExpiration', () => {
  it('uses the payment deadline', () => {
    const deadline = after(5 * 24 * 3600_000);
    expect(registrationPixExpiration(now, deadline)).toEqual(deadline);
  });

  it('falls back to the default window without a deadline or with a past one', () => {
    expect(registrationPixExpiration(now, null)).toEqual(after(REGISTRATION_PIX_DEFAULT_MS));
    expect(registrationPixExpiration(now, after(-3600_000))).toEqual(
      after(REGISTRATION_PIX_DEFAULT_MS),
    );
  });

  it('gives at least the minimum when the deadline is minutes away', () => {
    const at = registrationPixExpiration(now, after(5 * 60_000));
    expect(at.getTime() - now.getTime()).toBeGreaterThan(PIX_MIN_EXPIRATION_MS);
  });
});

describe('chargeStatusFromProvider', () => {
  it('maps Mercado Pago order statuses', () => {
    expect(chargeStatusFromProvider('created', 'created')).toBe('PENDING');
    expect(chargeStatusFromProvider('action_required', 'waiting_transfer')).toBe('PENDING');
    expect(chargeStatusFromProvider('processing', 'in_process')).toBe('PENDING');
    expect(chargeStatusFromProvider('processed', 'accredited')).toBe('PAID');
    expect(chargeStatusFromProvider('processed', 'partially_refunded')).toBe('PAID');
    expect(chargeStatusFromProvider('canceled', 'expired')).toBe('EXPIRED');
    expect(chargeStatusFromProvider('failed', 'expired')).toBe('EXPIRED');
    expect(chargeStatusFromProvider('expired')).toBe('EXPIRED');
    expect(chargeStatusFromProvider('canceled', 'canceled_transaction')).toBe('CANCELLED');
    expect(chargeStatusFromProvider('failed', 'failed')).toBe('CANCELLED');
    expect(chargeStatusFromProvider('refunded', 'refunded')).toBe('REFUNDED');
    expect(chargeStatusFromProvider('charged_back')).toBe('REFUNDED');
    expect(chargeStatusFromProvider('something_new')).toBeNull();
  });
});

describe('canMoveCharge', () => {
  it('never undoes a payment', () => {
    expect(canMoveCharge('PAID', 'PENDING')).toBe(false);
    expect(canMoveCharge('PAID', 'CANCELLED')).toBe(false);
    expect(canMoveCharge('PAID', 'REFUNDED')).toBe(true);
  });

  it('lets a pending charge go anywhere and a closed one only to paid', () => {
    expect(canMoveCharge('PENDING', 'PAID')).toBe(true);
    expect(canMoveCharge('PENDING', 'EXPIRED')).toBe(true);
    expect(canMoveCharge('EXPIRED', 'PAID')).toBe(true);
    expect(canMoveCharge('CANCELLED', 'PENDING')).toBe(false);
    expect(canMoveCharge('REFUNDED', 'PAID')).toBe(false);
    expect(canMoveCharge('PENDING', 'PENDING')).toBe(false);
  });
});
