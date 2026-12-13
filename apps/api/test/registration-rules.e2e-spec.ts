import type TestAgent from 'supertest/lib/agent.js';
import {
  BANNER_URL,
  contact,
  createTestApp,
  divisionRules,
  loginAgent,
  resetDatabase,
  type TestContext,
} from './utils.js';

describe('Registration deadlines and terms (e2e)', () => {
  let ctx: TestContext;
  let admin: TestAgent;
  let tournamentId: string;
  let divisionId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    ({ agent: admin } = await loginAgent(ctx));
    const t = await admin
      .post('/api/tournaments')
      .send({ name: 'Verão', slug: 'verao', postalCode: '88302000' })
      .expect(201);
    tournamentId = t.body.id;
    const d = await admin
      .post(`/api/tournaments/${tournamentId}/divisions`)
      .send({ bannerUrl: BANNER_URL, modality: 'DUO', category: 'MIXED', rules: divisionRules })
      .expect(201);
    divisionId = d.body.id;
    await admin
      .post(`/api/tournaments/${tournamentId}/status`)
      .send({ version: 1, status: 'REGISTRATION_OPEN' })
      .expect(200);
  });
  afterAll(() => ctx.app.close());

  const duo = (man: string, woman: string) => [
    { name: man, gender: 'MALE' },
    { name: woman, gender: 'FEMALE' },
  ];
  const register = (players: ReturnType<typeof duo>) =>
    ctx
      .http()
      .post('/api/public/tournaments/verao/registrations')
      .send({ divisionId, players, contact, consent: true, termsAccepted: true });

  it('exposes deadlines and closes the form at the deadline', async () => {
    const paymentDeadline = '2099-01-10T23:59:00.000Z';
    await admin
      .patch(`/api/tournaments/${tournamentId}`)
      .send({
        version: 2,
        // Offsets are accepted and stored as the same instant.
        registrationDeadline: '2099-01-05T23:59:00-03:00',
        paymentDeadline,
      })
      .expect(200);

    const view = await ctx.http().get('/api/public/tournaments/verao').expect(200);
    expect(view.body).toMatchObject({
      registrationDeadline: '2099-01-06T02:59:00.000Z',
      paymentDeadline,
    });

    // The registration terms (parental consent for minors) must be accepted.
    await ctx
      .http()
      .post('/api/public/tournaments/verao/registrations')
      .send({ divisionId, players: duo('João', 'Ana'), contact, consent: true })
      .expect(400);

    const res = await register(duo('João', 'Ana')).expect(201);
    expect(res.body.paymentDeadline).toBe(paymentDeadline);
    const team = await ctx.prisma.team.findUniqueOrThrow({ where: { id: res.body.teamId } });
    expect(team.termsAcceptedAt).not.toBeNull();

    // Past the deadline the form refuses entries even though the status is still open.
    await admin
      .patch(`/api/tournaments/${tournamentId}`)
      .send({ version: 3, registrationDeadline: '2000-01-01T00:00:00.000Z' })
      .expect(200);
    const late = await register(duo('Caio', 'Lia')).expect(409);
    expect(late.body.code).toBe('REGISTRATION_CLOSED');

    // Clearing the deadline reopens it.
    await admin
      .patch(`/api/tournaments/${tournamentId}`)
      .send({ version: 4, registrationDeadline: null })
      .expect(200);
    await register(duo('Caio', 'Lia')).expect(201);
  });

  it('lets only admins upload the rulebook PDF and shows it publicly', async () => {
    await ctx
      .http()
      .post('/api/uploads/presign-document')
      .send({ kind: 'tournament-rulebook', contentType: 'application/pdf' })
      .expect(401);
    const presign = await admin
      .post('/api/uploads/presign-document')
      .send({ kind: 'tournament-rulebook', contentType: 'application/pdf' })
      .expect(201);
    // The public image presign never hands out PDFs.
    await ctx
      .http()
      .post('/api/uploads/presign')
      .send({ kind: 'player-photo', contentType: 'application/pdf' })
      .expect(400);

    const foreign = await admin
      .patch(`/api/tournaments/${tournamentId}`)
      .send({ version: 2, rulebookUrl: 'https://evil.example/rules.pdf' })
      .expect(422);
    expect(foreign.body.code).toBe('DOCUMENT_URL_NOT_ALLOWED');

    await admin
      .patch(`/api/tournaments/${tournamentId}`)
      .send({ version: 2, rulebookUrl: presign.body.publicUrl })
      .expect(200);
    const view = await ctx.http().get('/api/public/tournaments/verao').expect(200);
    expect(view.body.rulebookUrl).toBe(presign.body.publicUrl);
  });
});
