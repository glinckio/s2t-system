import request from 'supertest';
import type TestAgent from 'supertest/lib/agent.js';
import { createTestApp, loginAgent, resetDatabase, type TestContext } from './utils.js';

describe('Users & display settings (e2e)', () => {
  let ctx: TestContext;
  let admin: TestAgent;
  let adminId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    const login = await loginAgent(ctx);
    admin = login.agent;
    adminId = login.user.id;
  });
  afterAll(() => ctx.app.close());

  it('admin creates a scorekeeper who can log in', async () => {
    const created = await admin
      .post('/api/users')
      .send({
        email: 'Mesa1@Test.local',
        name: 'Mesa 1',
        role: 'SCOREKEEPER',
        password: 'senha-forte-1',
      })
      .expect(201);
    expect(created.body).toMatchObject({
      email: 'mesa1@test.local',
      role: 'SCOREKEEPER',
      active: true,
    });
    expect(created.body.passwordHash).toBeUndefined();

    const dup = await admin
      .post('/api/users')
      .send({
        email: 'mesa1@test.local',
        name: 'Outro',
        role: 'SCOREKEEPER',
        password: 'senha-forte-1',
      })
      .expect(409);
    expect(dup.body.code).toBe('EMAIL_TAKEN');

    await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'mesa1@test.local', password: 'senha-forte-1' })
      .expect(200);
    expect((await admin.get('/api/users').expect(200)).body).toHaveLength(2);
  });

  it('deactivating or resetting the password ends sessions', async () => {
    const { body: user } = await admin
      .post('/api/users')
      .send({
        email: 'mesa@test.local',
        name: 'Mesa',
        role: 'SCOREKEEPER',
        password: 'senha-forte-1',
      })
      .expect(201);
    const login = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'mesa@test.local', password: 'senha-forte-1' })
      .expect(200);
    const refresh = (login.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith('s2t_refresh='))!
      .split(';')[0]!;

    await admin.patch(`/api/users/${user.id}`).send({ active: false }).expect(200);
    await request(ctx.app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', refresh)
      .expect(401);
    await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'mesa@test.local', password: 'senha-forte-1' })
      .expect(401);
  });

  it('admin cannot deactivate or demote themself', async () => {
    const res = await admin.patch(`/api/users/${adminId}`).send({ active: false }).expect(422);
    expect(res.body.code).toBe('CANNOT_MODIFY_SELF');
    await admin.patch(`/api/users/${adminId}`).send({ role: 'SCOREKEEPER' }).expect(422);
    await admin.patch(`/api/users/${adminId}`).send({ name: 'Novo Nome' }).expect(200);
  });

  it('scorekeepers cannot manage users', async () => {
    const { agent } = await loginAgent(ctx, 'SCOREKEEPER');
    await agent.get('/api/users').expect(403);
  });

  it('display settings default to 15s and appear in the public snapshot', async () => {
    expect((await admin.get('/api/settings/display').expect(200)).body).toEqual({
      carouselSeconds: 15,
    });
    expect((await ctx.http().get('/api/public/featured').expect(200)).body).toEqual({
      tournament: null,
      display: { carouselSeconds: 15 },
    });
    await admin.put('/api/settings/display').send({ carouselSeconds: 3 }).expect(400);
    await admin.put('/api/settings/display').send({ carouselSeconds: 20 }).expect(200);
    expect((await ctx.http().get('/api/public/featured')).body.display).toEqual({
      carouselSeconds: 20,
    });
  });
});
