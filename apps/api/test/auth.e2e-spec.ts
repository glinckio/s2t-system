import request from 'supertest';
import {
  TEST_PASSWORD,
  createTestApp,
  createUser,
  loginAgent,
  resetDatabase,
  type TestContext,
} from './utils.js';

const cookieValue = (setCookie: string[] | string | undefined, name: string) => {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const raw = list.find((c) => c.startsWith(`${name}=`));
  return raw?.split(';')[0]?.slice(name.length + 1);
};

describe('Auth (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(() => resetDatabase(ctx.prisma));
  afterAll(() => ctx.app.close());

  it('GET /health is public', async () => {
    const res = await ctx.http().get('/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('GET /health/ready checks the database', async () => {
    const res = await ctx.http().get('/health/ready').expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('rejects wrong credentials with the same error for unknown email', async () => {
    const user = await createUser(ctx.prisma);
    const wrong = await ctx
      .http()
      .post('/api/auth/login')
      .send({ email: user.email, password: 'nope' })
      .expect(401);
    const unknown = await ctx
      .http()
      .post('/api/auth/login')
      .send({ email: 'ghost@test.local', password: 'nope' })
      .expect(401);
    expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
    expect(unknown.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects inactive users', async () => {
    const user = await createUser(ctx.prisma);
    await ctx.prisma.user.update({ where: { id: user.id }, data: { active: false } });
    await ctx
      .http()
      .post('/api/auth/login')
      .send({ email: user.email, password: TEST_PASSWORD })
      .expect(401);
  });

  it('logs in with httpOnly cookies and reads /me', async () => {
    const user = await createUser(ctx.prisma);
    const res = await ctx
      .http()
      .post('/api/auth/login')
      .send({ email: user.email.toUpperCase(), password: TEST_PASSWORD })
      .expect(200);
    expect(res.body).toEqual({ id: user.id, email: user.email, name: 'ADMIN', role: 'ADMIN' });
    const cookies = res.headers['set-cookie'] as unknown as string[];
    const access = cookies.find((c) => c.startsWith('s2t_access='))!;
    const refresh = cookies.find((c) => c.startsWith('s2t_refresh='))!;
    expect(access).toMatch(/HttpOnly/);
    expect(access).toMatch(/SameSite=Strict/);
    expect(refresh).toMatch(/Path=\/api\/auth/);
    expect(cookies.some((c) => c.startsWith('s2t_session=1'))).toBe(true);

    const token = cookieValue(cookies, 's2t_access')!;
    await ctx.http().get('/api/auth/me').set('Authorization', `Bearer ${token}`).expect(200);
  });

  it('requires auth on admin routes and blocks other roles', async () => {
    const anonymous = await ctx.http().get('/api/tournaments').expect(401);
    expect(anonymous.body.code).toBe('UNAUTHORIZED');

    const { agent } = await loginAgent(ctx, 'SCOREKEEPER');
    const forbidden = await agent.get('/api/tournaments').expect(403);
    expect(forbidden.body.code).toBe('FORBIDDEN');
    await agent.get('/api/auth/me').expect(200);
  });

  it('rejects tampered tokens', async () => {
    await ctx.http().get('/api/auth/me').set('Authorization', 'Bearer abc.def.ghi').expect(401);
  });

  it('rotates refresh tokens and revokes all sessions on reuse', async () => {
    const user = await createUser(ctx.prisma);
    const login = await ctx
      .http()
      .post('/api/auth/login')
      .send({ email: user.email, password: TEST_PASSWORD })
      .expect(200);
    const first = cookieValue(login.headers['set-cookie'], 's2t_refresh')!;

    const refreshed = await ctx
      .http()
      .post('/api/auth/refresh')
      .set('Cookie', `s2t_refresh=${first}`)
      .expect(200);
    const second = cookieValue(refreshed.headers['set-cookie'], 's2t_refresh')!;
    expect(second).not.toBe(first);

    // Reusing the old token (stolen?) revokes the whole family, including `second`.
    const reuse = await ctx
      .http()
      .post('/api/auth/refresh')
      .set('Cookie', `s2t_refresh=${first}`)
      .expect(401);
    expect(reuse.body.code).toBe('INVALID_REFRESH_TOKEN');
    await ctx.http().post('/api/auth/refresh').set('Cookie', `s2t_refresh=${second}`).expect(401);
  });

  it('refresh without cookie fails', async () => {
    await ctx.http().post('/api/auth/refresh').expect(401);
  });

  it('logout revokes the refresh token', async () => {
    const user = await createUser(ctx.prisma);
    const agent = request.agent(ctx.app.getHttpServer());
    const login = await agent
      .post('/api/auth/login')
      .send({ email: user.email, password: TEST_PASSWORD })
      .expect(200);
    const refresh = cookieValue(login.headers['set-cookie'], 's2t_refresh')!;
    await agent.post('/api/auth/logout').set('Cookie', `s2t_refresh=${refresh}`).expect(204);
    await ctx.http().post('/api/auth/refresh').set('Cookie', `s2t_refresh=${refresh}`).expect(401);
  });

  it('validates login payload', async () => {
    const res = await ctx.http().post('/api/auth/login').send({ email: 'x' }).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(Array.isArray(res.body.details)).toBe(true);
  });
});
