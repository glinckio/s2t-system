import type { INestApplication } from '@nestjs/common';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import { Test } from '@nestjs/testing';
import { createHmac } from 'node:crypto';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent.js';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { ENV, loadEnv, type Env } from '../src/config/env.js';
import { type DomainEvent, DomainEventsService } from '../src/events/domain-events.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { setupApp } from '../src/setup-app.js';
import {
  BANNER_URL,
  contact,
  createUser,
  divisionRules,
  resetDatabase,
  TEST_PASSWORD,
  type TestContext,
} from './utils.js';

const SECRET = 'mp-webhook-secret-123';
const EVOLUTION = 'http://evolution.test';
const MP = 'https://api.mercadopago.com';

/** Mercado Pago stand-in (Orders API): orders by id, with the status the test sets. */
const mp = {
  seq: 1000,
  orders: new Map<string, { status: string; status_detail: string; body: Obj }>(),
  fail: false,
  /** Order reads (GET), to prove nothing polls Mercado Pago. */
  reads: 0,
};
type Obj = Record<string, unknown>;
const sentWhatsApp: { number: string; text: string }[] = [];

const orderJson = (id: string) => {
  const o = mp.orders.get(id)!;
  return {
    id,
    type: 'online',
    status: o.status,
    status_detail: o.status_detail,
    external_reference: o.body.external_reference,
    last_updated_date: o.status === 'processed' ? '2026-12-18T13:00:00.000Z' : null,
    transactions: {
      payments: [
        {
          id: id.replace('ORD', 'PAY'),
          status: o.status,
          payment_method: {
            id: 'pix',
            type: 'bank_transfer',
            qr_code: `PIX-CODE-${id}`,
            qr_code_base64: 'iVBORw0KGgo=',
            ticket_url: `https://www.mercadopago.com.br/payments/${id}/ticket`,
          },
        },
      ],
    },
  };
};
const pay = (id: string) => {
  mp.orders.get(id)!.status = 'processed';
  mp.orders.get(id)!.status_detail = 'accredited';
};

describe('Billing: Pix on Mercado Pago (e2e)', () => {
  let ctx: TestContext;
  let admin: TestAgent;
  let mailbox: InMemoryMailTransport;
  let divisionId: string;
  const realFetch = globalThis.fetch;

  beforeAll(async () => {
    const env: Env = {
      ...loadEnv(),
      MERCADOPAGO_ACCESS_TOKEN: 'TEST-access-token',
      MERCADOPAGO_WEBHOOK_SECRET: SECRET,
      MERCADOPAGO_PAYER_EMAIL: 'pix@s2t.test',
      EVOLUTION_API_URL: EVOLUTION,
      EVOLUTION_API_KEY: 'evo-key',
      EVOLUTION_INSTANCE: 'aulas',
    };
    mailbox = new InMemoryMailTransport();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(env)
      .overrideProvider(MailTransport)
      .useValue(mailbox)
      .compile();
    const app = moduleRef.createNestApplication<INestApplication<App>>();
    await setupApp(app, env);
    await app.init();
    ctx = { app, prisma: app.get(PrismaService), http: () => request(app.getHttpServer()) };

    vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
      const target = String(url);
      if (target.startsWith(EVOLUTION)) {
        expect(target).toBe(`${EVOLUTION}/message/sendText/aulas`);
        sentWhatsApp.push(JSON.parse(init!.body as string) as { number: string; text: string });
        return Response.json({ key: { id: 'X' } }, { status: 201 });
      }
      if (!target.startsWith(MP)) return realFetch(url, init);
      const headers = init!.headers as Record<string, string>;
      expect(headers.Authorization).toBe('Bearer TEST-access-token');
      if (mp.fail) {
        return Response.json({ errors: [{ code: 'internal_error' }] }, { status: 500 });
      }
      const path = target.slice(MP.length);
      if (path === '/v1/orders' && init!.method === 'POST') {
        expect(headers['X-Idempotency-Key']).toBeTruthy();
        const body = JSON.parse(init!.body as string) as Obj;
        const id = `ORD01JQ4S4KY8HWQ6NA5PX${++mp.seq}`;
        mp.orders.set(id, { status: 'action_required', status_detail: 'waiting_transfer', body });
        // Test mode: a payer named APRO is approved at once.
        if ((body.payer as Obj).first_name === 'APRO') pay(id);
        return Response.json(orderJson(id), { status: 201 });
      }
      const [, , , id, action] = path.split('/');
      if (!id || !mp.orders.has(id)) return Response.json({}, { status: 404 });
      if (init!.method === 'GET') mp.reads++;
      if (init!.method === 'POST' && action === 'cancel') {
        expect(headers['X-Idempotency-Key']).toBeTruthy();
        const o = mp.orders.get(id)!;
        if (o.status !== 'action_required') {
          return Response.json({ errors: [{ code: 'order_already_processed' }] }, { status: 409 });
        }
        o.status = 'canceled';
        o.status_detail = 'canceled_transaction';
      }
      return Response.json(orderJson(id));
    });
  });
  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    mp.orders.clear();
    mp.fail = false;
    mailbox.clear();
    sentWhatsApp.length = 0;
    const user = await createUser(ctx.prisma);
    admin = request.agent(ctx.app.getHttpServer());
    await admin
      .post('/api/auth/login')
      .send({ email: user.email, password: TEST_PASSWORD })
      .expect(200);
    await admin
      .put('/api/settings/mail')
      .send({
        enabled: true,
        provider: 'SMTP',
        fromName: 'S2T Vôlei',
        fromEmail: 'pix@s2t.test',
        smtpHost: 'smtp.s2t.test',
        smtpPort: 587,
        smtpUser: 'pix@s2t.test',
        smtpPassword: 'smtp-password',
      })
      .expect(200);
    const t = await admin
      .post('/api/tournaments')
      .send({ name: 'Verão', slug: 'verao', postalCode: '88302000' })
      .expect(201);
    const d = await admin
      .post(`/api/tournaments/${t.body.id}/divisions`)
      .send({
        bannerUrl: BANNER_URL,
        modality: 'DUO',
        category: 'MIXED',
        rules: divisionRules,
        entryFeeCents: 120_00,
      })
      .expect(201);
    divisionId = d.body.id;
    await admin
      .post(`/api/tournaments/${t.body.id}/status`)
      .send({ version: 1, status: 'REGISTRATION_OPEN' })
      .expect(200);
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    await ctx.app.close();
  });

  const register = (email?: string) =>
    ctx
      .http()
      .post('/api/public/tournaments/verao/registrations')
      .send({
        divisionId,
        players: [
          { name: 'João', gender: 'MALE' },
          { name: 'Ana', gender: 'FEMALE' },
        ],
        contact: { ...contact, email },
        consent: true,
        termsAccepted: true,
      })
      .expect(201);

  /** Sending runs in the background after the registration answers. */
  async function delivered(chargeId: string) {
    for (let i = 0; i < 50; i++) {
      const row = await ctx.prisma.charge.findUniqueOrThrow({ where: { id: chargeId } });
      if (row.whatsappSentAt) return row;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('Pix not sent');
  }

  /** Signed like Mercado Pago: the manifest carries the id in lowercase. */
  const signedWebhook = (orderId: string, secret = SECRET) => {
    const ts = '1704908010';
    const v1 = createHmac('sha256', secret)
      .update(`id:${orderId.toLowerCase()};request-id:req-1;ts:${ts};`)
      .digest('hex');
    return ctx
      .http()
      .post(`/api/webhooks/mercadopago?data.id=${orderId}&type=order`)
      .set('x-signature', `ts=${ts},v1=${v1}`)
      .set('x-request-id', 'req-1')
      .send({ action: 'order.processed', type: 'order', data: { id: orderId } });
  };

  it('answers a registration with the entry fee Pix and sends it on WhatsApp and e-mail', async () => {
    const res = await register('ana@example.com');
    const charge = res.body.charge;
    expect(charge).toMatchObject({
      status: 'PENDING',
      amountCents: 120_00,
      pixCode: expect.stringMatching(/^PIX-CODE-/),
      pixQrBase64: 'iVBORw0KGgo=',
    });

    // Mercado Pago got an online order in reais, our id and the contact as payer.
    const [order] = [...mp.orders.values()];
    expect(order!.body).toMatchObject({
      type: 'online',
      processing_mode: 'automatic',
      total_amount: '120.00',
      external_reference: charge.id,
      payer: { email: 'ana@example.com', first_name: 'Responsável' },
      transactions: {
        payments: [
          {
            amount: '120.00',
            payment_method: { id: 'pix', type: 'bank_transfer' },
            expiration_time: expect.stringMatching(/^P(\d+D)?(T(\d+H)?(\d+M)?)?$/),
          },
        ],
      },
    });

    await delivered(charge.id);
    // Details, then the code alone (no QR image on WhatsApp).
    expect(sentWhatsApp).toHaveLength(2);
    expect(sentWhatsApp[0]!.number).toBe('5548999990000');
    expect(sentWhatsApp[0]!.text).toContain('R$ 120,00');
    expect(sentWhatsApp[1]!.text).toBe(charge.pixCode);
    const mail = mailbox.assertSent({ to: 'ana@example.com' });
    expect(mail.text).toContain(charge.pixCode);
    expect(mail.message.from).toMatchObject({ name: 'S2T Vôlei', address: 'pix@s2t.test' });
  });

  it('uses the fallback payer e-mail and keeps the registration when Mercado Pago fails', async () => {
    const res = await register();
    expect(res.body.charge).not.toBeNull();
    expect([...mp.orders.values()][0]!.body).toMatchObject({
      payer: { email: 'pix@s2t.test' },
    });
    await delivered(res.body.charge.id);
    mailbox.assertNotSent();

    mp.fail = true;
    const down = await ctx
      .http()
      .post('/api/public/tournaments/verao/registrations')
      .send({
        divisionId,
        players: [
          { name: 'Caio', gender: 'MALE' },
          { name: 'Lia', gender: 'FEMALE' },
        ],
        contact,
        consent: true,
        termsAccepted: true,
      })
      .expect(201);
    expect(down.body.charge).toBeNull();
    expect(await ctx.prisma.charge.count()).toBe(1);
  });

  it('confirms the team when the webhook reports the order processed', async () => {
    const res = await register();
    const chargeId: string = res.body.charge.id;
    const orderId = (await ctx.prisma.charge.findUniqueOrThrow({ where: { id: chargeId } }))
      .providerPaymentId!;
    expect(orderId).toMatch(/^ORD/);

    // Unsigned or wrongly signed notifications are refused.
    await ctx
      .http()
      .post(`/api/webhooks/mercadopago?data.id=${orderId}&type=order`)
      .send({})
      .expect(401);
    await signedWebhook(orderId, 'another-secret-000').expect(401);

    // Other topics are acknowledged and ignored.
    pay(orderId);
    mp.reads = 0;
    const ts = '1704908010';
    const v1 = createHmac('sha256', SECRET).update(`id:123;ts:${ts};`).digest('hex');
    await ctx
      .http()
      .post('/api/webhooks/mercadopago?data.id=123&type=payment')
      .set('x-signature', `ts=${ts},v1=${v1}`)
      .send({ type: 'payment', data: { id: '123' } })
      .expect(200);
    expect(mp.reads).toBe(0);

    // The id may come in lowercase.
    await signedWebhook(orderId.toLowerCase()).expect(200);

    const team = await ctx.prisma.team.findUniqueOrThrow({ where: { id: res.body.teamId } });
    expect(team.registrationStatus).toBe('CONFIRMED');
    expect(team.paymentConfirmedAt).not.toBeNull();

    const view = await ctx.http().get(`/api/public/charges/${chargeId}`).expect(200);
    expect(view.body).toMatchObject({ status: 'PAID', paidAt: '2026-12-18T13:00:00.000Z' });

    // A late "pending" delivery never undoes the payment.
    mp.orders.get(orderId)!.status = 'action_required';
    await signedWebhook(orderId).expect(200);
    expect((await ctx.prisma.charge.findUniqueOrThrow({ where: { id: chargeId } })).status).toBe(
      'PAID',
    );
  });

  it('settles only through the webhook and tells the payer screen', async () => {
    const events: DomainEvent[] = [];
    const sub = ctx.app.get(DomainEventsService).events$.subscribe((e) => events.push(e));
    const res = await register();
    const chargeId: string = res.body.charge.id;
    const row = await ctx.prisma.charge.findUniqueOrThrow({ where: { id: chargeId } });
    pay(row.providerPaymentId!);

    // The payer's screen reads our database only: no call to Mercado Pago, still pending.
    mp.reads = 0;
    expect((await ctx.http().get(`/api/public/charges/${chargeId}`)).body.status).toBe('PENDING');
    expect(mp.reads).toBe(0);

    await signedWebhook(row.providerPaymentId!).expect(200);
    expect((await ctx.http().get(`/api/public/charges/${chargeId}`)).body.status).toBe('PAID');
    expect(events).toContainEqual({
      type: 'charge.updated',
      payload: { chargeId, status: 'PAID', paidAt: '2026-12-18T13:00:00.000Z' },
    });
    sub.unsubscribe();
  });

  it('lets the admin create, list, resend and cancel a manual Pix', async () => {
    await ctx.http().get('/api/charges').expect(401);

    const created = await admin
      .post('/api/charges')
      .send({
        description: 'Camiseta do torneio',
        amountCents: 59_90,
        payerName: 'Bruno Lima',
        payerPhone: '(48) 98888-7777',
        expiresInMinutes: 60,
      })
      .expect(201);
    expect(created.body).toMatchObject({
      kind: 'MANUAL',
      status: 'PENDING',
      pixCode: expect.stringMatching(/^PIX-CODE-/),
    });
    expect(created.body.whatsappSentAt).not.toBeNull();
    expect(sentWhatsApp.map((m) => m.number)).toEqual(['5548988887777', '5548988887777']);

    const list = await admin.get('/api/charges').expect(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].pixQrBase64).toBeNull();
    expect((await admin.get('/api/charges?status=PAID').expect(200)).body).toHaveLength(0);

    const resent = await admin.post(`/api/charges/${created.body.id}/notify`).expect(200);
    expect(resent.body).toEqual({ whatsapp: true, email: false });

    const cancelled = await admin.post(`/api/charges/${created.body.id}/cancel`).expect(200);
    expect(cancelled.body.status).toBe('CANCELLED');
    const again = await admin.post(`/api/charges/${created.body.id}/cancel`).expect(409);
    expect(again.body.code).toBe('CHARGE_NOT_PENDING');
  });

  it('settles a test order whose payer is APRO as soon as it is created', async () => {
    const res = await admin
      .post('/api/charges')
      .send({ description: 'Teste', amountCents: 10_00, payerName: 'APRO Silva', notify: false })
      .expect(201);
    expect(res.body).toMatchObject({ status: 'PAID', paidAt: '2026-12-18T13:00:00.000Z' });
    expect([...mp.orders.values()][0]!.body).toMatchObject({
      payer: { first_name: 'APRO', last_name: 'Silva' },
    });
  });

  it('keeps the payment when the admin cancels an order paid meanwhile', async () => {
    const created = await admin
      .post('/api/charges')
      .send({ description: 'Aula avulsa', amountCents: 40_00, payerName: 'Bruno' })
      .expect(201);
    const row = await ctx.prisma.charge.findUniqueOrThrow({ where: { id: created.body.id } });
    pay(row.providerPaymentId!);
    const res = await admin.post(`/api/charges/${created.body.id}/cancel`).expect(200);
    expect(res.body.status).toBe('PAID');
  });

  it('refuses to resend a Pix to a payer without contact', async () => {
    const created = await admin
      .post('/api/charges')
      .send({ description: 'Aula avulsa', amountCents: 40_00, payerName: 'Sem Contato' })
      .expect(201);
    const res = await admin.post(`/api/charges/${created.body.id}/notify`).expect(409);
    expect(res.body.code).toBe('CHARGE_NO_CONTACT');
  });
});
