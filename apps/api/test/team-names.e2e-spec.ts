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

const photo = 'http://localhost:9020/s2t-test/player-photo/2027/0b1c2d3e-aaaa.jpg';

describe('Team names (e2e)', () => {
  let ctx: TestContext;
  let admin: TestAgent;
  let tournamentId: string;
  let mixedDuoId: string;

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
    const d = await admin
      .post(`/api/tournaments/${tournamentId}/divisions`)
      .send({ bannerUrl: BANNER_URL, modality: 'DUO', category: 'MIXED', rules: divisionRules })
      .expect(201);
    mixedDuoId = d.body.id;
  });
  afterAll(() => ctx.app.close());

  const players = [
    { name: 'João', gender: 'MALE', photoUrl: photo },
    { name: 'Ana', gender: 'FEMALE' },
  ];

  it('names a duo after its players and requires a name for a quartet', async () => {
    const duoTeam = await admin
      .post(`/api/divisions/${mixedDuoId}/teams`)
      .send({ name: 'Ignorado', contact, players })
      .expect(201);
    expect(duoTeam.body.name).toBe('João / Ana');

    const same = await admin
      .post(`/api/divisions/${mixedDuoId}/teams`)
      .send({ contact, players })
      .expect(409);
    expect(same.body.code).toBe('TEAM_NAME_TAKEN');

    const quartet = await admin
      .post(`/api/tournaments/${tournamentId}/divisions`)
      .send({ bannerUrl: BANNER_URL, modality: 'QUARTET', category: 'MALE', rules: divisionRules })
      .expect(201);
    const four = ['A', 'B', 'C', 'D'].map((n) => ({ name: `Jogador ${n}`, gender: 'MALE' }));
    const noName = await admin
      .post(`/api/divisions/${quartet.body.id}/teams`)
      .send({ contact, players: four })
      .expect(422);
    expect(noName.body.code).toBe('TEAM_NAME_REQUIRED');
    await admin
      .post(`/api/divisions/${quartet.body.id}/teams`)
      .send({ name: 'Furacão', contact, players: four })
      .expect(201);
  });
});
