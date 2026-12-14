import type TestAgent from 'supertest/lib/agent.js';
import { createTestApp, loginAgent, resetDatabase, type TestContext } from './utils.js';

describe('Training classes & bookkeeping (e2e)', () => {
  let ctx: TestContext;
  let admin: TestAgent;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    ({ agent: admin } = await loginAgent(ctx));
  });
  afterAll(() => ctx.app.close());

  const newClass = (name: string) =>
    admin
      .post('/api/training-classes')
      .send({ name, weekdays: [4, 2, 2], startTime: '19:00', endTime: '20:30' })
      .expect(201)
      .then((r) => r.body as { id: string; weekdays: number[] });

  const newStudent = (name: string, monthlyFeeCents: number, classIds: string[]) =>
    admin
      .post('/api/students')
      .send({ name, phone: '(51) 99999-0000', monthlyFeeCents, classIds })
      .expect(201)
      .then((r) => r.body as { id: string; classIds: string[] });

  it('puts a student in several classes and closes the month', async () => {
    const beginners = await newClass('Iniciante');
    const advanced = await newClass('Avançado');
    expect(beginners.weekdays).toEqual([2, 4]);

    const ana = await newStudent('Ana Souza', 150_00, [beginners.id, advanced.id]);
    const bia = await newStudent('Bia Lima', 200_00, [advanced.id]);
    expect(ana.classIds.sort()).toEqual([beginners.id, advanced.id].sort());

    const classes = await admin.get('/api/training-classes').expect(200);
    expect(classes.body.find((c: { id: string }) => c.id === advanced.id).studentCount).toBe(2);

    const claude = await admin
      .post('/api/expenses')
      .send({ name: 'Claude Code', category: 'SUBSCRIPTION', amountCents: 100_00 })
      .expect(201);
    const old = await admin
      .post('/api/expenses')
      .send({ name: 'Antigo', category: 'OTHER', amountCents: 999_00, active: false })
      .expect(201);
    await admin
      .put('/api/finance/settings')
      .send({
        venueName: 'Arena Parceira',
        courtFeePerClassCents: 350_00,
        monthlyReserveCents: 50_00,
        bankBalanceCents: 1000_00,
      })
      .expect(200);

    await admin
      .put(`/api/students/${ana.id}/payments/2026-12`)
      .send({ amountCents: 150_00 })
      .expect(200);
    // Paying twice corrects the same payment.
    await admin
      .put(`/api/students/${ana.id}/payments/2026-12`)
      .send({ amountCents: 140_00 })
      .expect(200);

    const payments = await admin.get('/api/student-payments?month=2026-12').expect(200);
    expect(payments.body).toHaveLength(1);
    expect(payments.body[0]).toMatchObject({ studentId: ana.id, amountCents: 140_00 });

    const summary = await admin.get('/api/finance/summary?month=2026-12').expect(200);
    expect(summary.body).toMatchObject({
      month: '2026-12',
      settings: { venueName: 'Arena Parceira', bankBalanceCents: 1000_00 },
      expectedRevenueCents: 350_00,
      receivedCents: 140_00,
      pendingCents: 200_00,
      paidCount: 1,
      pendingCount: 1,
      courtCostsCents: 700_00,
      otherExpensesCents: 100_00,
      reserveCents: 50_00,
      expectedNetCents: -500_00,
    });

    // Next month nobody has paid yet.
    const next = await admin.get('/api/finance/summary?month=2027-01').expect(200);
    expect(next.body.pendingCount).toBe(2);

    // Bills: nothing paid yet, then the subscription (charged higher) and one court rent.
    expect(summary.body).toMatchObject({ paidBillsCount: 0, unpaidBillsCount: 3 });
    await admin
      .put(`/api/expenses/${claude.body.id}/payments/2026-12`)
      .send({ amountCents: 120_00 })
      .expect(200);
    await admin
      .put(`/api/training-classes/${beginners.id}/court-payments/2026-12`)
      .send({ amountCents: 400_00, paidAt: '2026-12-05T15:00:00.000Z' })
      .expect(200);
    // An inactive expense paid this month still counts for this month.
    await admin
      .put(`/api/expenses/${old.body.id}/payments/2026-12`)
      .send({ amountCents: 10_00 })
      .expect(200);
    const paid = await admin.get('/api/finance/summary?month=2026-12').expect(200);
    expect(paid.body).toMatchObject({
      // Beginners court was paid 400 (fee is 350): the paid amount counts.
      courtCostsCents: 750_00,
      otherExpensesCents: 130_00,
      paidExpensesCents: 530_00,
      unpaidExpensesCents: 350_00,
      paidBillsCount: 3,
      unpaidBillsCount: 1,
      cashNowCents: 140_00 - 530_00,
      availableNowCents: 140_00 - 530_00 - 350_00 - 50_00,
    });
    const court = paid.body.bills.find((b: { id: string }) => b.id === beginners.id);
    expect(court).toMatchObject({
      kind: 'COURT',
      payment: { amountCents: 400_00, paidAt: '2026-12-05T15:00:00.000Z' },
    });
    // Paying a bill in December leaves January untouched.
    const jan = await admin.get('/api/finance/summary?month=2027-01').expect(200);
    expect(jan.body).toMatchObject({ paidBillsCount: 0, unpaidBillsCount: 3 });
    await admin.delete(`/api/expenses/${claude.body.id}/payments/2026-12`).expect(204);
    const undone = await admin.get('/api/finance/summary?month=2026-12').expect(200);
    expect(undone.body.paidBillsCount).toBe(2);

    await admin.delete(`/api/students/${ana.id}/payments/2026-12`).expect(204);
    const after = await admin.get('/api/finance/summary?month=2026-12').expect(200);
    expect(after.body.paidCount).toBe(0);

    // Leaving a class keeps the student; deleting a class keeps students too.
    await admin
      .put(`/api/students/${bia.id}`)
      .send({ name: 'Bia Lima', monthlyFeeCents: 200_00, classIds: [beginners.id] })
      .expect(200)
      .expect((r) => expect(r.body.classIds).toEqual([beginners.id]));
    await admin.delete(`/api/training-classes/${beginners.id}`).expect(204);
    const students = await admin.get('/api/students').expect(200);
    expect(students.body).toHaveLength(2);
  });

  it('validates input', async () => {
    await admin
      .post('/api/students')
      .send({ name: 'X', monthlyFeeCents: 1, classIds: ['0196f4a0-0000-7000-8000-000000000000'] })
      .expect(404);
    await admin
      .post('/api/training-classes')
      .send({ name: 'X', weekdays: [], startTime: '25:00' })
      .expect(400);
    await admin.get('/api/finance/summary?month=2026-13').expect(400);
    await admin
      .put('/api/students/0196f4a0-0000-7000-8000-000000000000/payments/2026-12')
      .send({ amountCents: 1 })
      .expect(404);
    await admin
      .put('/api/expenses/0196f4a0-0000-7000-8000-000000000000/payments/2026-12')
      .send({ amountCents: 1 })
      .expect(404);
  });

  it('is admin only', async () => {
    const { agent } = await loginAgent(ctx, 'SCOREKEEPER');
    await agent.get('/api/students').expect(403);
    await agent.get('/api/finance/summary?month=2026-12').expect(403);
  });
});
