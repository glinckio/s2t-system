import type TestAgent from 'supertest/lib/agent.js';
import {
  contact,
  createTestApp,
  divisionRules,
  loginAgent,
  resetDatabase,
  type TestContext,
  BANNER_URL,
} from './utils.js';

describe('Division spots (e2e)', () => {
  let ctx: TestContext;
  let admin: TestAgent;
  let tournamentId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    ({ agent: admin } = await loginAgent(ctx));
    const t = await admin
      .post('/api/tournaments')
      .send({
        name: 'Verão',
        slug: 'verao',
        postalCode: '88302000',
        registrationInstructions: 'Pague via Pix',
      })
      .expect(201);
    tournamentId = t.body.id;
  });
  afterAll(() => ctx.app.close());

  const openRegistration = () =>
    admin
      .post(`/api/tournaments/${tournamentId}/status`)
      .send({ version: 1, status: 'REGISTRATION_OPEN' })
      .expect(200);

  it('limits confirmed teams to the division spots (maxTeams)', async () => {
    const d = await admin
      .post(`/api/tournaments/${tournamentId}/divisions`)
      .send({
        bannerUrl: BANNER_URL,
        modality: 'DUO',
        category: 'MALE',
        rules: { ...divisionRules, maxTeams: 2 },
      })
      .expect(201);
    // A duo is identified by its players: every team needs different ones.
    const male = (tag: string) => [
      { name: `Caio ${tag}`, gender: 'MALE' },
      { name: `Davi ${tag}`, gender: 'MALE' },
    ];
    const pending = async (name: string) =>
      (
        await admin
          .post(`/api/divisions/${d.body.id}/teams`)
          .send({ contact, players: male(name) })
          .expect(201)
      ).body;
    const a = await pending('A');
    const b = await pending('B');
    const c = await pending('C'); // pending beyond the spots = waiting list

    // Two admins racing for the last spot: exactly one wins.
    await admin.post(`/api/teams/${a.id}/status`).send({ version: 1, status: 'CONFIRMED' });
    const race = await Promise.all(
      [b, c].map((t) =>
        admin.post(`/api/teams/${t.id}/status`).send({ version: 1, status: 'CONFIRMED' }),
      ),
    );
    expect(race.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 409]);
    expect(race.find((r) => r.status === 409)!.body.code).toBe('DIVISION_FULL');
    expect(
      await ctx.prisma.team.count({
        where: { divisionId: d.body.id, registrationStatus: 'CONFIRMED' },
      }),
    ).toBe(2);

    // Full: the public form and confirmed admin entries are refused.
    await openRegistration();
    const publicFull = await ctx
      .http()
      .post('/api/public/tournaments/verao/registrations')
      .send({
        divisionId: d.body.id,
        players: male('D'),
        contact,
        consent: true,
        termsAccepted: true,
      })
      .expect(409);
    expect(publicFull.body.code).toBe('DIVISION_FULL');
    await admin
      .post(`/api/divisions/${d.body.id}/teams`)
      .send({ contact, players: male('E'), confirmed: true })
      .expect(409);

    // Spots cannot go below the confirmed teams.
    const division = await admin.get(`/api/tournaments/${tournamentId}/divisions`).expect(200);
    const current = division.body.find((x: { id: string }) => x.id === d.body.id);
    const tooLow = await admin
      .patch(`/api/divisions/${d.body.id}`)
      .send({ version: current.version, rules: { ...divisionRules, maxTeams: 1 + 0 } })
      .expect(400); // schema: at least 2 spots
    expect(tooLow.body.code).toBe('VALIDATION_FAILED');
  });
});
