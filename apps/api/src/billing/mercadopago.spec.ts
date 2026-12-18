import { createHmac } from 'node:crypto';
import { isoDuration, parseOrder, splitName, validSignature } from './mercadopago.js';

describe('parseOrder', () => {
  it('reads the Pix data of a created order', () => {
    const order = parseOrder({
      id: 'ORD01JQ4S4KY8HWQ6NA5PXB65B3D3',
      type: 'online',
      status: 'action_required',
      status_detail: 'waiting_transfer',
      external_reference: '019b-charge',
      last_updated_date: '2026-12-18T12:00:00.000Z',
      transactions: {
        payments: [
          {
            id: 'PAY01JQ4S4KY8HWQ6NA5PXB65B3D3',
            status: 'action_required',
            payment_method: {
              id: 'pix',
              type: 'bank_transfer',
              ticket_url: 'https://www.mercadopago.com.br/sandbox/payments/1/ticket',
              qr_code: '00020126600014br.gov.bcb.pix',
              qr_code_base64: 'iVBORw0KGgo=',
            },
          },
        ],
      },
    });
    expect(order).toEqual({
      id: 'ORD01JQ4S4KY8HWQ6NA5PXB65B3D3',
      status: 'action_required',
      statusDetail: 'waiting_transfer',
      externalReference: '019b-charge',
      pixCode: '00020126600014br.gov.bcb.pix',
      pixQrBase64: 'iVBORw0KGgo=',
      ticketUrl: 'https://www.mercadopago.com.br/sandbox/payments/1/ticket',
      updatedAt: new Date('2026-12-18T12:00:00Z'),
    });
  });

  it('tolerates an order without payments or with empty Pix fields', () => {
    const order = parseOrder({
      id: 'ORD1',
      status: 'processed',
      transactions: { payments: [{ payment_method: { qr_code: '', ticket_url: '' } }] },
    });
    expect(order.pixCode).toBeNull();
    expect(order.ticketUrl).toBeNull();
    expect(order.updatedAt).toBeNull();
    expect(parseOrder({ id: 'ORD2', status: 'created' }).pixCode).toBeNull();
  });

  it('rejects a body without an order', () => {
    expect(() => parseOrder({ errors: [{ code: 'bad' }] })).toThrow();
    expect(() => parseOrder(null)).toThrow();
  });
});

describe('isoDuration', () => {
  it('writes whole days, hours and minutes', () => {
    expect(isoDuration(24 * 3600_000)).toBe('P1D');
    expect(isoDuration(31 * 60_000)).toBe('PT31M');
    expect(isoDuration((24 * 60 + 61) * 60_000 + 59_000)).toBe('P1DT1H1M');
    expect(isoDuration(3 * 3600_000)).toBe('PT3H');
  });
});

describe('splitName', () => {
  it('splits first and last names', () => {
    expect(splitName(' Ana  Maria Souza ')).toEqual({
      first_name: 'Ana',
      last_name: 'Maria Souza',
    });
    expect(splitName('Ana')).toEqual({ first_name: 'Ana' });
  });
});

describe('validSignature', () => {
  const secret = 'webhook-secret-123';
  const sign = (manifest: string) => createHmac('sha256', secret).update(manifest).digest('hex');

  it('accepts a signature made with the secret', () => {
    const v1 = sign('id:123456;request-id:req-1;ts:1704908010;');
    expect(
      validSignature({
        xSignature: `ts=1704908010,v1=${v1}`,
        xRequestId: 'req-1',
        dataId: '123456',
        secret,
      }),
    ).toBe(true);
  });

  it('leaves missing values out of the manifest', () => {
    const v1 = sign('id:123456;ts:1704908010;');
    expect(
      validSignature({
        xSignature: `ts=1704908010, v1=${v1}`,
        xRequestId: undefined,
        dataId: '123456',
        secret,
      }),
    ).toBe(true);
  });

  it('rejects other ids, secrets and malformed headers', () => {
    const v1 = sign('id:123456;request-id:req-1;ts:1704908010;');
    const base = { xSignature: `ts=1704908010,v1=${v1}`, xRequestId: 'req-1', secret };
    expect(validSignature({ ...base, dataId: '999' })).toBe(false);
    expect(validSignature({ ...base, dataId: '123456', secret: 'other-secret-000' })).toBe(false);
    expect(validSignature({ ...base, dataId: '123456', xSignature: 'garbage' })).toBe(false);
    expect(validSignature({ ...base, dataId: '123456', xSignature: undefined })).toBe(false);
  });
});
