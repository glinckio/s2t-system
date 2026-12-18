import type { INestApplication } from '@nestjs/common';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent.js';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { ENV, loadEnv, type Env } from '../src/config/env.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { setupApp } from '../src/setup-app.js';
import { createUser, resetDatabase, TEST_PASSWORD, type TestContext } from './utils.js';

const EVOLUTION = 'http://evolution.test';

/** Evolution stand-in: one instance that may not exist, be waiting for the QR, or be open. */
const evo = {
  state: 'missing' as 'missing' | 'connecting' | 'open' | 'close',
  calls: [] as { method: string; path: string; body: unknown }[],
  down: false,
};

describe('Messaging settings: WhatsApp and e-mail (e2e)', () => {
  let ctx: TestContext;
  let admin: TestAgent;
  let mailbox: InMemoryMailTransport;
  const realFetch = globalThis.fetch;

  beforeAll(async () => {
    const env: Env = {
      ...loadEnv(),
      WEB_ORIGIN: 'https://s2t.example.com',
      EVOLUTION_API_URL: EVOLUTION,
      EVOLUTION_API_KEY: 'evo-key',
      EVOLUTION_INSTANCE: 'aulas',
      EVOLUTION_WEBHOOK_TOKEN: 'webhook-token-webhook-token-123',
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
      if (!target.startsWith(EVOLUTION)) return realFetch(url, init);
      expect(init!.headers as Record<string, string>).toMatchObject({ apikey: 'evo-key' });
      if (evo.down) return new Response('bad gateway', { status: 502 });
      const path = target.slice(EVOLUTION.length);
      const method = init!.method ?? 'GET';
      evo.calls.push({ method, path, body: init!.body ? JSON.parse(init!.body as string) : null });
      const missing = () =>
        Response.json(
          { status: 404, error: 'Not Found', response: { message: ['nope'] } },
          {
            status: 404,
          },
        );

      if (path === '/instance/create') {
        evo.state = 'close';
        return Response.json({ instance: { instanceName: 'aulas' } }, { status: 201 });
      }
      if (evo.state === 'missing') return missing();
      if (path.startsWith('/instance/connectionState/aulas')) {
        return Response.json({ instance: { instanceName: 'aulas', state: evo.state } });
      }
      if (path.startsWith('/instance/connect/aulas')) {
        evo.state = 'connecting';
        return Response.json({
          pairingCode: 'WZYEH1YY',
          code: '2@abc',
          base64: 'data:image/png;base64,QR==',
        });
      }
      if (path.startsWith('/instance/fetchInstances')) {
        return Response.json([
          {
            name: 'aulas',
            connectionStatus: 'open',
            ownerJid: '5548999990000@s.whatsapp.net',
            profileName: 'S2T',
          },
        ]);
      }
      if (path === '/instance/logout/aulas') {
        evo.state = 'close';
        return Response.json({ status: 'SUCCESS' });
      }
      if (path.startsWith('/webhook/set/aulas') || path.startsWith('/message/sendText/aulas')) {
        return Response.json({}, { status: 201 });
      }
      throw new Error(`unexpected Evolution call ${method} ${path}`);
    });
  });
  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    evo.state = 'missing';
    evo.calls = [];
    evo.down = false;
    mailbox.clear();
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

  it('is admin only', async () => {
    await ctx.http().get('/api/settings/whatsapp').expect(401);
    await ctx.http().get('/api/settings/mail').expect(401);
  });

  it('creates the instance with the receipts webhook and links the phone by QR code', async () => {
    expect((await admin.get('/api/settings/whatsapp').expect(200)).body).toMatchObject({
      configured: true,
      instance: 'aulas',
      state: 'missing',
    });

    const res = await admin.post('/api/settings/whatsapp/connect').send({}).expect(200);
    expect(res.body).toEqual({
      state: 'connecting',
      qrCode: 'data:image/png;base64,QR==',
      pairingCode: 'WZYEH1YY',
    });
    const create = evo.calls.find((c) => c.path === '/instance/create')!;
    expect(create.body).toMatchObject({
      instanceName: 'aulas',
      integration: 'WHATSAPP-BAILEYS',
      webhook: {
        url: 'https://s2t.example.com/api/webhooks/evolution?token=webhook-token-webhook-token-123',
        events: ['MESSAGES_UPSERT'],
      },
    });

    // The phone read the QR code.
    evo.state = 'open';
    expect((await admin.get('/api/settings/whatsapp').expect(200)).body).toMatchObject({
      state: 'open',
      number: '5548999990000',
      profileName: 'S2T',
    });
    // Connecting again while open does not ask for a new QR code.
    expect((await admin.post('/api/settings/whatsapp/connect').send({}).expect(200)).body).toEqual({
      state: 'open',
      qrCode: null,
      pairingCode: null,
    });

    await admin.post('/api/settings/whatsapp/test').send({ phone: '(48) 98888-7777' }).expect(204);
    expect(evo.calls.at(-1)).toMatchObject({
      path: '/message/sendText/aulas',
      body: { number: '5548988887777' },
    });

    await admin.post('/api/settings/whatsapp/logout').expect(204);
    expect((await admin.get('/api/settings/whatsapp').expect(200)).body.state).toBe('close');
  });

  it('asks for a pairing code with the number and explains when Evolution is down', async () => {
    evo.state = 'close';
    await admin
      .post('/api/settings/whatsapp/connect')
      .send({ number: '(48) 99999-0000' })
      .expect(200);
    expect(evo.calls.some((c) => c.path === '/instance/connect/aulas?number=5548999990000')).toBe(
      true,
    );

    evo.down = true;
    expect((await admin.get('/api/settings/whatsapp').expect(200)).body.state).toBe('unreachable');
    const res = await admin.post('/api/settings/whatsapp/connect').send({}).expect(502);
    expect(res.body.code).toBe('WHATSAPP_UNAVAILABLE');
  });

  it('saves the e-mail sender with the password sealed and write-only', async () => {
    expect((await admin.get('/api/settings/mail').expect(200)).body).toMatchObject({
      enabled: false,
      ready: false,
    });
    const missing = await admin.post('/api/settings/mail/test').send({ to: 'eu@s2t.test' });
    expect(missing.status).toBe(503);
    expect(missing.body.code).toBe('MAIL_NOT_CONFIGURED');

    const settings = {
      enabled: true,
      provider: 'SMTP',
      fromName: 'S2T Vôlei',
      fromEmail: 'Pix@S2T.test',
      replyTo: 'contato@s2t.test',
      smtpHost: 'smtp.gmail.com',
      smtpPort: 587,
      smtpUser: 'pix@s2t.test',
      smtpPassword: 'app-password-123',
    };
    const saved = await admin.put('/api/settings/mail').send(settings).expect(200);
    expect(saved.body).toMatchObject({
      fromEmail: 'pix@s2t.test',
      hasSmtpPassword: true,
      ready: true,
    });
    expect(JSON.stringify(saved.body)).not.toContain('app-password-123');
    const row = await ctx.prisma.systemSetting.findUniqueOrThrow({ where: { key: 'mail' } });
    expect(JSON.stringify(row.value)).not.toContain('app-password-123');

    // Saving without the password keeps it.
    const { smtpPassword: _, ...withoutPassword } = settings;
    const again = await admin
      .put('/api/settings/mail')
      .send({ ...withoutPassword, fromName: 'S2T' })
      .expect(200);
    expect(again.body).toMatchObject({ fromName: 'S2T', hasSmtpPassword: true, ready: true });

    await admin.post('/api/settings/mail/test').send({ to: 'eu@s2t.test' }).expect(204);
    const mail = mailbox.assertSent({ to: 'eu@s2t.test' });
    expect(mail.message.from).toMatchObject({ name: 'S2T', address: 'pix@s2t.test' });
  });

  it('validates the provider fields', async () => {
    const res = await admin
      .put('/api/settings/mail')
      .send({ enabled: true, provider: 'SMTP', fromName: 'S2T', fromEmail: 'pix@s2t.test' })
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');

    const resend = await admin
      .put('/api/settings/mail')
      .send({
        enabled: true,
        provider: 'RESEND',
        fromName: 'S2T',
        fromEmail: 'pix@s2t.test',
        resendApiKey: 're_123',
      })
      .expect(200);
    expect(resend.body).toMatchObject({ hasResendApiKey: true, ready: true });
  });
});
