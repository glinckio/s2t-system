import { describe, expect, it } from 'vitest';
import { summarizeMonth } from './finance.js';
import { monthKeyOf, shiftMonth } from './month.js';
import {
  matchReceipt,
  namesMatch,
  paidToUs,
  receiptMonth,
  type ReceiptStudent,
} from './receipt-match.js';

describe('monthKeyOf', () => {
  it('uses Brazil time', () => {
    // 01:00 UTC on Jan 1st is still Dec 31st in São Paulo.
    expect(monthKeyOf(new Date('2027-01-01T01:00:00Z'))).toBe('2026-12');
    expect(monthKeyOf(new Date('2027-01-01T04:00:00Z'))).toBe('2027-01');
  });
});

describe('shiftMonth', () => {
  it('crosses year boundaries both ways', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftMonth('2026-05', -17)).toBe('2024-12');
    expect(shiftMonth('2026-05', 0)).toBe('2026-05');
  });

  it('rejects malformed months', () => {
    expect(() => shiftMonth('2026-13', 1)).toThrow(RangeError);
  });
});

describe('summarizeMonth', () => {
  it('adds fees, subtracts bills and the reserve, and splits paid from unpaid bills', () => {
    const summary = summarizeMonth({
      students: [
        { id: 'a', monthlyFeeCents: 150_00 },
        { id: 'b', monthlyFeeCents: 150_00 },
        { id: 'c', monthlyFeeCents: 200_00 },
      ],
      payments: [{ studentId: 'a', amountCents: 150_00 }],
      expenses: [
        // Credit card bill came higher than budgeted: the paid amount counts.
        { amountCents: 100_00, paidCents: 120_00 },
        { amountCents: 50_00, paidCents: null },
      ],
      courtCosts: [{ amountCents: 120_00, paidCents: 120_00 }],
      reserveCents: 30_00,
    });
    expect(summary).toEqual({
      expectedRevenueCents: 500_00,
      receivedCents: 150_00,
      pendingCents: 350_00,
      paidCount: 1,
      pendingCount: 2,
      courtCostsCents: 120_00,
      otherExpensesCents: 170_00,
      totalExpensesCents: 290_00,
      paidExpensesCents: 240_00,
      unpaidExpensesCents: 50_00,
      paidBillsCount: 2,
      unpaidBillsCount: 1,
      reserveCents: 30_00,
      expectedNetCents: 180_00,
      cashNowCents: -90_00,
      availableNowCents: -170_00,
    });
  });

  it('leaves money to withdraw once fees are in and bills are paid', () => {
    const summary = summarizeMonth({
      students: [{ id: 'a', monthlyFeeCents: 500_00 }],
      payments: [{ studentId: 'a', amountCents: 500_00 }],
      expenses: [{ amountCents: 100_00, paidCents: 100_00 }],
      courtCosts: [{ amountCents: 200_00, paidCents: null }],
      reserveCents: 50_00,
    });
    expect(summary.cashNowCents).toBe(400_00);
    // The court is still to pay, so it stays out of what can be withdrawn.
    expect(summary.availableNowCents).toBe(150_00);
    expect(summary.expectedNetCents).toBe(150_00);
  });

  it('closes at zero with nothing registered', () => {
    const summary = summarizeMonth({
      students: [],
      payments: [],
      expenses: [],
      courtCosts: [],
      reserveCents: 0,
    });
    expect(summary.expectedNetCents).toBe(0);
    expect(summary.pendingCount).toBe(0);
  });
});

describe('namesMatch', () => {
  it.each([
    ['JOAO P DA SILVA', 'João Pedro da Silva'],
    ['joao silva', 'João Pedro Silva'],
    ['João Pedro Silva', 'Joao Silva'],
    ['MARIA EDUARDA OLIVEI', 'Maria Eduarda Oliveira'],
    ['Ana', 'Ana'],
  ])('%s = %s', (receipt, registered) => {
    expect(namesMatch(receipt, registered)).toBe(true);
  });

  it.each([
    ['Joao', 'João Pedro Silva'],
    ['Joao Souza', 'João Pedro Silva'],
    ['Pedro Silva', 'João Pedro Silva'],
    ['Maria Ol', 'Maria Oliveira'],
    ['', 'Maria Oliveira'],
    ['Ana', 'Bia'],
  ])('%s ≠ %s', (receipt, registered) => {
    expect(namesMatch(receipt, registered)).toBe(false);
  });
});

describe('matchReceipt', () => {
  const student = (
    over: Partial<ReceiptStudent> & { id: string; name: string },
  ): ReceiptStudent => ({
    payerNames: [],
    phone: null,
    monthlyFeeCents: 150_00,
    ...over,
  });
  const students = [
    student({ id: 'joao', name: 'João Pedro Silva', phone: '(51) 99999-1111' }),
    student({ id: 'pedro', name: 'Pedro Lima', payerNames: ['Carla Lima'] }),
    student({ id: 'joao2', name: 'João Paulo Silva', phone: '51 98888-2222' }),
    student({ id: 'bia', name: 'Beatriz Costa', monthlyFeeCents: 200_00 }),
  ];

  it('confirms by payer name when the amount equals the fee', () => {
    expect(matchReceipt({ payerName: 'BEATRIZ COSTA', amountCents: 200_00 }, students)).toEqual({
      status: 'MATCHED',
      studentId: 'bia',
      matchedBy: 'PAYER_NAME',
      candidateIds: ['bia'],
    });
  });

  it('accepts a registered payer name (a parent paying)', () => {
    const match = matchReceipt({ payerName: 'Carla Lima', amountCents: 150_00 }, students);
    expect(match).toMatchObject({ status: 'MATCHED', studentId: 'pedro' });
  });

  it('flags a different amount for manual review', () => {
    const match = matchReceipt({ payerName: 'Pedro Lima', amountCents: 100_00 }, students);
    expect(match).toMatchObject({ status: 'AMOUNT_MISMATCH', studentId: 'pedro' });
  });

  it('falls back to the message text', () => {
    const match = matchReceipt(
      {
        payerName: 'Fulano de Tal',
        message: 'Oi! Mensalidade da Beatriz Costa',
        amountCents: 200_00,
      },
      students,
    );
    expect(match).toMatchObject({ status: 'MATCHED', studentId: 'bia', matchedBy: 'MESSAGE' });
  });

  it('falls back to the sender phone, ignoring +55 and the extra 9', () => {
    const match = matchReceipt(
      { payerName: 'Empresa XYZ Ltda', senderPhone: '555199991111', amountCents: 150_00 },
      students,
    );
    expect(match).toMatchObject({ status: 'MATCHED', studentId: 'joao', matchedBy: 'PHONE' });
  });

  it('breaks a name tie with the sender phone', () => {
    const match = matchReceipt(
      { payerName: 'JOAO P SILVA', senderPhone: '+55 51 98888-2222', amountCents: 150_00 },
      students,
    );
    expect(match).toMatchObject({ status: 'MATCHED', studentId: 'joao2', matchedBy: 'PAYER_NAME' });
  });

  it('reports a tie it cannot break', () => {
    const match = matchReceipt({ payerName: 'Joao Silva', amountCents: 150_00 }, students);
    expect(match).toEqual({
      status: 'AMBIGUOUS',
      studentId: null,
      matchedBy: null,
      candidateIds: ['joao', 'joao2'],
    });
  });

  it('reports nobody found', () => {
    const match = matchReceipt(
      { payerName: 'Alguém', message: 'segue', senderPhone: '123', amountCents: 150_00 },
      students,
    );
    expect(match.status).toBe('UNMATCHED');
    expect(matchReceipt({ amountCents: 1 }, students).status).toBe('UNMATCHED');
  });
});

describe('receiptMonth', () => {
  it('settles the oldest unpaid month in the window', () => {
    expect(
      receiptMonth({ paymentMonth: '2026-12', joinedMonth: '2026-01', paidMonths: ['2026-10'] }),
    ).toBe('2026-11');
  });

  it('never goes back before the student joined', () => {
    expect(receiptMonth({ paymentMonth: '2026-12', joinedMonth: '2026-12', paidMonths: [] })).toBe(
      '2026-12',
    );
  });

  it('pays the current month when a student joins after paying', () => {
    expect(receiptMonth({ paymentMonth: '2026-12', joinedMonth: '2027-01', paidMonths: [] })).toBe(
      '2026-12',
    );
  });

  it('prepays the next month when everything is paid', () => {
    expect(
      receiptMonth({
        paymentMonth: '2026-12',
        joinedMonth: '2026-01',
        paidMonths: ['2026-10', '2026-11', '2026-12'],
      }),
    ).toBe('2027-01');
  });

  it('returns null when the whole window is paid', () => {
    const paidMonths = ['2026-10', '2026-11', '2026-12', '2027-01', '2027-02'];
    expect(receiptMonth({ paymentMonth: '2026-12', joinedMonth: '2026-01', paidMonths })).toBe(
      null,
    );
  });
});

describe('paidToUs', () => {
  const accepted = { names: ['Gabriel Linck'], keys: ['123.456.789-00', 'Aulas@S2T.com'] };

  it('accepts the receiver name, even abbreviated', () => {
    expect(paidToUs({ receiverName: 'GABRIEL L' }, accepted)).toBe(true);
  });

  it('accepts the Pix key, ignoring formatting and case', () => {
    expect(paidToUs({ receiverName: 'Outro Nome', receiverKey: '12345678900' }, accepted)).toBe(
      true,
    );
    expect(paidToUs({ receiverKey: 'aulas@s2t.com' }, accepted)).toBe(true);
  });

  it('rejects other receivers and empty data', () => {
    expect(paidToUs({ receiverName: 'Maria Souza', receiverKey: '999' }, accepted)).toBe(false);
    expect(paidToUs({}, accepted)).toBe(false);
    expect(paidToUs({ receiverKey: '---' }, { names: [], keys: ['---'] })).toBe(false);
  });
});
