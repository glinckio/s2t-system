import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent.js';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { ENV, loadEnv, type Env } from '../src/config/env.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import type { ReceiptReading } from '../src/receipts/receipt-reader.service.js';
import { ReceiptReaderService } from '../src/receipts/receipt-reader.service.js';
import { setupApp } from '../src/setup-app.js';
import { StorageService } from '../src/storage/storage.service.js';
import { createUser, resetDatabase, TEST_PASSWORD, type TestContext } from './utils.js';

const TOKEN = 'webhook-token-webhook-token-123';
const EVOLUTION = 'http://evolution.test';

/** Claude stand-in: returns whatever the test queued for the next file. */
const reader = {
  enabled: true,
  next: null as ReceiptReading | Error | null,
  read: vi.fn(async () => {
    const value = reader.next;
    if (value instanceof Error) throw value;
    return value!;
  }),
};

/** In-memory bucket. */
const files = new Map<string, Buffer>();
const storage = {
  putFile: vi.fn(async (prefix: string, body: Buffer) => {
    const key = `${prefix}/${files.size}.bin`;
    files.set(key, body);
    return key;
  }),
  getFile: vi.fn(async (key: string) => files.get(key)!),
};

const reading = (over: Partial<ReceiptReading> = {}): ReceiptReading => ({
  is_pix_receipt: true,
  amount_cents: 150_00,
  paid_at: '2026-12-05T10:00:00-03:00',
  payer_name: 'ANA P SOUZA',
  receiver_name: 'Gabriel Linck',
  receiver_key: null,
  transaction_id: 'E00000000202612051000abcdefghijk',
  ...over,
});

let messageSeq = 0;
const webhook = (phone: string, caption?: string) => ({
  event: 'messages.upsert',
  instance: 'aulas',
  data: {
    key: { remoteJid: `${phone}@s.whatsapp.net`, fromMe: false, id: `MSG${++messageSeq}` },
    pushName: 'Aluno',
    messageTimestamp: 1_765_000_000,
    message: { imageMessage: { mimetype: 'image/jpeg', caption } },
  },
});

describe('WhatsApp receipts (e2e)', () => {
  let ctx: TestContext;
  let admin: TestAgent;
  const realFetch = globalThis.fetch;

  beforeAll(async () => {
    const env: Env = {
      ...loadEnv(),
      EVOLUTION_API_URL: EVOLUTION,
      EVOLUTION_API_KEY: 'evo-key',
      EVOLUTION_INSTANCE: 'aulas',
      EVOLUTION_WEBHOOK_TOKEN: TOKEN,
      PIX_RECEIVER_NAMES: ['Gabriel Linck'],
      PIX_RECEIVER_KEYS: [],
    };
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(env)
      .overrideProvider(ReceiptReaderService)
      .useValue(reader)
      .overrideProvider(StorageService)
      .useValue(storage)
      .compile();
    const app = moduleRef.createNestApplication<INestApplication<App>>();
    await setupApp(app, env);
    await app.init();
    ctx = { app, prisma: app.get(PrismaService), http: () => request(app.getHttpServer()) };

    // Evolution media download.
    vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
      if (!String(url).startsWith(EVOLUTION)) return realFetch(url, init);
      expect(String(url)).toBe(`${EVOLUTION}/chat/getBase64FromMediaMessage/aulas`);
      expect(init!.headers as Record<string, string>).toMatchObject({ apikey: 'evo-key' });
      return Response.json({ base64: Buffer.from('jpeg-bytes').toString('base64') });
    });
  });
  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    reader.next = reading();
    reader.read.mockClear();
    const user = await createUser(ctx.prisma);
    admin = request.agent(ctx.app.getHttpServer());
    await admin
      .post('/api/auth/login')
      .send({ email: user.email, password: TEST_PASSWORD })
      .expect(200);
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    await ctx.app.close();
  });

  const student = (
    name: string,
    phone: string,
    monthlyFeeCents = 150_00,
    payerNames: string[] = [],
  ) =>
    admin
      .post('/api/students')
      .send({ name, phone, monthlyFeeCents, payerNames })
      .expect(201)
      .then((r) => r.body as { id: string; payerNames: string[] });

  const send = (payload: object, token = TOKEN) =>
    ctx.http().post(`/api/webhooks/evolution?token=${token}`).send(payload);

  /** Reading runs in the background: wait until the receipt leaves PENDING. */
  async function settled() {
    for (let i = 0; i < 50; i++) {
      const rows = await ctx.prisma.paymentReceipt.findMany();
      if (rows.length > 0 && rows.every((r) => r.status !== 'PENDING')) return rows;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('receipt still pending');
  }

  it('rejects a wrong token and ignores strangers for free', async () => {
    await student('Ana Paula Souza', '(51) 99999-8888');
    await send(webhook('5551999998888'), 'wrong-token-wrong-token-wrong').expect(401);
    await send(webhook('5551999998888'), '').expect(401);

    const stranger = await send(webhook('5511912345678')).expect(200);
    expect(stranger.body).toEqual({ received: true, stored: 0 });
    expect(reader.read).not.toHaveBeenCalled();
  });

  it('marks the fee paid from a matching receipt, unverified until checked', async () => {
    const ana = await student('Ana Paula Souza', '(51) 99999-8888');
    const message = webhook('5551999998888', 'mensalidade');
    await send(message).expect(200, { received: true, stored: 1 });
    await send(message).expect(200, { received: true, stored: 0 }); // Evolution retry

    const [receipt] = await settled();
    expect(receipt).toMatchObject({ status: 'CONFIRMED', studentId: ana.id, month: '2026-12' });
    expect(reader.read).toHaveBeenCalledWith(Buffer.from('jpeg-bytes'), 'image/jpeg');

    const payments = await admin.get('/api/student-payments?month=2026-12').expect(200);
    expect(payments.body).toEqual([
      expect.objectContaining({ studentId: ana.id, receiptId: receipt!.id, verifiedAt: null }),
    ]);

    await admin.post(`/api/students/${ana.id}/payments/2026-12/verify`).expect(201);
    const checked = await admin.get('/api/student-payments?month=2026-12').expect(200);
    expect(checked.body[0].verifiedAt).toEqual(expect.any(String));

    const file = await admin.get(`/api/receipts/${receipt!.id}/file`).expect(200);
    expect(file.headers['content-type']).toBe('image/jpeg');

    // Nothing waits for the organizer; undoing the payment sends the receipt back.
    expect((await admin.get('/api/receipts').expect(200)).body).toEqual([]);
    await admin.delete(`/api/students/${ana.id}/payments/2026-12`).expect(204);
    const back = await admin.get('/api/receipts').expect(200);
    expect(back.body).toEqual([expect.objectContaining({ status: 'REVIEW', reason: 'UNDONE' })]);
  });

  it('sends doubtful receipts to review and lets the organizer settle them', async () => {
    const ana = await student('Ana Paula Souza', '(51) 99999-8888');
    reader.next = reading({ amount_cents: 120_00 });
    await send(webhook('5551999998888')).expect(200);
    const [receipt] = await settled();
    expect(receipt).toMatchObject({
      status: 'REVIEW',
      reason: 'AMOUNT_MISMATCH',
      studentId: ana.id,
    });

    await admin
      .put(`/api/receipts/${receipt!.id}/assign`)
      .send({ studentId: ana.id, month: '2026-11', amountCents: 120_00 })
      .expect(200);
    const payments = await admin.get('/api/student-payments?month=2026-11').expect(200);
    expect(payments.body[0]).toMatchObject({ amountCents: 120_00, receiptId: receipt!.id });
    expect(payments.body[0].verifiedAt).not.toBeNull();

    await admin
      .put(`/api/receipts/${receipt!.id}/assign`)
      .send({ studentId: ana.id, month: '2026-10', amountCents: 1 })
      .expect(409);
    await admin.delete(`/api/receipts/${receipt!.id}`).expect(409);
  });

  it('flags other receivers, non-receipts, duplicates and failures', async () => {
    await student('Ana Paula Souza', '(51) 99999-8888');

    reader.next = reading({ receiver_name: 'Maria Souza' });
    await send(webhook('5551999998888')).expect(200);
    expect((await settled())[0]).toMatchObject({ status: 'REVIEW', reason: 'WRONG_RECEIVER' });

    await resetReceipts();
    reader.next = reading({ is_pix_receipt: false });
    await send(webhook('5551999998888')).expect(200);
    expect((await settled())[0]).toMatchObject({ status: 'IGNORED', reason: 'NOT_A_RECEIPT' });

    await resetReceipts();
    reader.next = new Error('overloaded');
    await send(webhook('5551999998888')).expect(200);
    const [failed] = await settled();
    expect(failed).toMatchObject({ status: 'FAILED', reason: 'ANALYSIS_FAILED' });
    reader.next = reading();
    await admin.post(`/api/receipts/${failed!.id}/retry`).expect(204);
    expect((await settled())[0]).toMatchObject({ status: 'CONFIRMED' });

    // Same Pix sent again as another message.
    await send(webhook('5551999998888')).expect(200);
    const rows = await settled();
    expect(rows.find((r) => r.id !== failed!.id)).toMatchObject({
      status: 'REVIEW',
      reason: 'DUPLICATE',
    });
  });

  it('matches by payer name, picks the oldest open month and dismisses junk', async () => {
    const kid = await student('Lucas Mendes', '(51) 98888-7777', 150_00, ['Carla Mendes']);
    expect(kid.payerNames).toEqual(['Carla Mendes']);
    await ctx.prisma.student.update({
      where: { id: kid.id },
      data: { createdAt: new Date('2026-10-01T12:00:00Z') },
    });
    await admin
      .put(`/api/students/${kid.id}/payments/2026-10`)
      .send({ amountCents: 150_00 })
      .expect(200);

    reader.next = reading({ payer_name: 'CARLA MENDES' });
    await send(webhook('5551988887777')).expect(200);
    expect((await settled())[0]).toMatchObject({ status: 'CONFIRMED', month: '2026-11' });

    await resetReceipts();
    reader.next = reading({ amount_cents: null, transaction_id: null });
    await send(webhook('5551988887777')).expect(200);
    const [unreadable] = await settled();
    expect(unreadable).toMatchObject({ status: 'REVIEW', reason: 'UNREADABLE' });
    await admin.delete(`/api/receipts/${unreadable!.id}`).expect(204);
    expect((await admin.get('/api/receipts').expect(200)).body).toEqual([]);
    expect((await admin.get('/api/receipts?all=true').expect(200)).body).toHaveLength(1);
  });

  async function resetReceipts() {
    await ctx.prisma.studentPayment.deleteMany({ where: { receiptId: { not: null } } });
    await ctx.prisma.paymentReceipt.deleteMany();
  }
});
