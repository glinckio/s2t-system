import type TestAgent from 'supertest/lib/agent.js';
import {
  contact,
  createTestApp,
  loginAgent,
  resetDatabase,
  type TestContext,
  BANNER_URL,
} from './utils.js';

interface MatchView {
  id: string;
  divisionId: string;
  courtId: string | null;
  scheduledAt: string | null;
}

const roundRobin = {
  format: 'ROUND_ROBIN',
  maxTeams: 8,
  groupMatchRules: { bestOf: 1, tieBreakPoints: 21 },
  estimatedMatchMinutes: 30,
};

describe('Automatic court queues (e2e)', () => {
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

  it('each court plays its divisions in its own order', async () => {
    const t = await admin
      .post('/api/tournaments')
      .send({
        name: 'Verão',
        slug: 'verao',
        postalCode: '88302000',
        date: '2027-02-13',
        firstMatchTime: '09:00',
      })
      .expect(201);
    const tournamentId: string = t.body.id;
    const court = async (name: string) =>
      (await admin.post(`/api/tournaments/${tournamentId}/courts`).send({ name }).expect(201)).body
        .id as string;
    const c1 = await court('Quadra 1');
    const c2 = await court('Quadra 2');

    // Mixed duo on court 1; male duo on courts 1 and 2 → court 1 plays mixed first.
    const division = async (category: string, courtIds: string[]) =>
      (
        await admin
          .post(`/api/tournaments/${tournamentId}/divisions`)
          .send({ bannerUrl: BANNER_URL, modality: 'DUO', category, rules: roundRobin, courtIds })
          .expect(201)
      ).body.id as string;
    const mixed = await division('MIXED', [c1]);
    const male = await division('MALE', [c1, c2]);

    const courts = await admin.get(`/api/tournaments/${tournamentId}/courts`).expect(200);
    const order = (id: string) =>
      courts.body
        .find((c: { id: string }) => c.id === id)
        .divisions.map((d: { divisionId: string }) => d.divisionId);
    expect(order(c1)).toEqual([mixed, male]);
    expect(order(c2)).toEqual([male]);

    for (const [divisionId, genders] of [
      [mixed, ['MALE', 'FEMALE']],
      [male, ['MALE', 'MALE']],
    ] as const) {
      for (let i = 0; i < 3; i++) {
        await admin
          .post(`/api/divisions/${divisionId}/teams`)
          .send({
            contact,
            confirmed: true,
            players: genders.map((gender, j) => ({
              name: `${divisionId.slice(-4)} ${i}${j}`,
              gender,
            })),
          })
          .expect(201);
      }
    }
    for (const status of ['REGISTRATION_OPEN', 'REGISTRATION_CLOSED']) {
      const current = await admin.get(`/api/tournaments/${tournamentId}`).expect(200);
      await admin
        .post(`/api/tournaments/${tournamentId}/status`)
        .send({ version: current.body.version, status })
        .expect(200);
    }
    await admin.post(`/api/divisions/${mixed}/draw`).expect(204);
    await admin.post(`/api/divisions/${male}/draw`).expect(204);

    const matches = async (): Promise<MatchView[]> =>
      (await admin.get(`/api/tournaments/${tournamentId}/matches`).expect(200)).body;
    const first = (list: MatchView[], courtId: string) =>
      list
        .filter((m) => m.courtId === courtId)
        .sort((a, b) => a.scheduledAt!.localeCompare(b.scheduledAt!))[0]!;

    let all = await matches();
    expect(all.every((m) => m.courtId && m.scheduledAt)).toBe(true);
    expect(first(all, c1).divisionId).toBe(mixed);
    expect(first(all, c2).divisionId).toBe(male);
    expect(new Date(first(all, c1).scheduledAt!).toISOString()).toBe('2027-02-13T12:00:00.000Z');
    // Mixed only ever plays on court 1.
    expect(all.filter((m) => m.divisionId === mixed).every((m) => m.courtId === c1)).toBe(true);

    // Swap court 1's order: the male duo now opens court 1 too.
    await admin
      .put(`/api/courts/${c1}/divisions`)
      .send({ divisionIds: [male, mixed] })
      .expect(204);
    all = await matches();
    expect(first(all, c1).divisionId).toBe(male);

    const wrong = await admin.put(`/api/courts/${c1}/divisions`).send({ divisionIds: [male] });
    expect(wrong.status).toBe(422);
    expect(wrong.body.code).toBe('COURT_DIVISIONS_MISMATCH');
  });
});
