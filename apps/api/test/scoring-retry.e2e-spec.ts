import { randomUUID } from 'node:crypto';
import type TestAgent from 'supertest/lib/agent.js';
import {
  contact,
  createTestApp,
  loginAgent,
  resetDatabase,
  type TestContext,
  BANNER_URL,
} from './utils.js';

const rules = {
  format: 'ROUND_ROBIN',
  maxTeams: 16,
  groupMatchRules: { bestOf: 1, tieBreakPoints: 21 },
};

interface MatchState {
  id: string;
  version: number;
  sets: { a: number; b: number }[];
  status: string;
  rallyCount: number;
}

/** Offline-queue guarantees: a resent point/undo is never applied twice. */
describe('Scoring retries (e2e)', () => {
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

  async function liveMatch(): Promise<MatchState> {
    const t = await admin
      .post('/api/tournaments')
      .send({ name: 'Retry', slug: 'retry', postalCode: '88302000' })
      .expect(201);
    const d = await admin
      .post(`/api/tournaments/${t.body.id}/divisions`)
      .send({ bannerUrl: BANNER_URL, modality: 'DUO', category: 'MALE', rules })
      .expect(201);
    for (const name of ['A', 'B']) {
      await admin
        .post(`/api/divisions/${d.body.id}/teams`)
        .send({
          name,
          contact,
          confirmed: true,
          players: [
            { name: `${name}1`, gender: 'MALE' },
            { name: `${name}2`, gender: 'MALE' },
          ],
        })
        .expect(201);
    }
    for (const [version, status] of [
      [1, 'REGISTRATION_OPEN'],
      [2, 'REGISTRATION_CLOSED'],
    ] as const) {
      await admin
        .post(`/api/tournaments/${t.body.id}/status`)
        .send({ version, status })
        .expect(200);
    }
    await admin.post(`/api/divisions/${d.body.id}/draw`).expect(204);
    await admin
      .post(`/api/tournaments/${t.body.id}/status`)
      .send({ version: 3, status: 'IN_PROGRESS' })
      .expect(200);
    const comp = await admin.get(`/api/divisions/${d.body.id}/competition`).expect(200);
    const m = comp.body.matches[0];
    const started = await admin
      .post(`/api/matches/${m.id}/start`)
      .send({ version: m.version })
      .expect(200);
    return started.body as MatchState;
  }

  it('returns rallyCount and the scorekeeper view', async () => {
    const match = await liveMatch();
    expect(match.rallyCount).toBe(0);
    const view = await admin.get(`/api/scorekeeper/matches/${match.id}`).expect(200);
    expect(view.body).toMatchObject({ id: match.id, rallyCount: 0 });
    expect(view.body.teamA.players).toHaveLength(2);
    expect(view.body.division.rules.groupMatchRules.bestOf).toBe(1);
    expect(view.body.division.tournament.status).toBe('IN_PROGRESS');
  });

  it('a resent point (same clientActionId, old version) is counted once', async () => {
    const match = await liveMatch();
    const clientActionId = randomUUID();
    const first = await admin
      .post(`/api/matches/${match.id}/points`)
      .send({ version: match.version, side: 'A', clientActionId })
      .expect(200);
    expect(first.body).toMatchObject({ sets: [{ a: 1, b: 0 }], rallyCount: 1 });

    // Response "lost": the device resends exactly the same request.
    const retry = await admin
      .post(`/api/matches/${match.id}/points`)
      .send({ version: match.version, side: 'A', clientActionId })
      .expect(200);
    expect(retry.body).toMatchObject({
      sets: [{ a: 1, b: 0 }],
      rallyCount: 1,
      version: first.body.version,
    });

    // A NEW point with the stale version is still a conflict (another device scored).
    const stale = await admin
      .post(`/api/matches/${match.id}/points`)
      .send({ version: match.version, side: 'B', clientActionId: randomUUID() })
      .expect(409);
    expect(stale.body.code).toBe('VERSION_CONFLICT');
  });

  it('a resent undo (same sequence) removes only one rally', async () => {
    let match = await liveMatch();
    for (const side of ['A', 'A', 'B'] as const) {
      match = (
        await admin
          .post(`/api/matches/${match.id}/points`)
          .send({ version: match.version, side, clientActionId: randomUUID() })
          .expect(200)
      ).body;
    }
    expect(match.rallyCount).toBe(3);

    const undo = await admin
      .post(`/api/matches/${match.id}/undo`)
      .send({ version: match.version, sequence: 3 })
      .expect(200);
    expect(undo.body).toMatchObject({ sets: [{ a: 2, b: 0 }], rallyCount: 2 });

    const retry = await admin
      .post(`/api/matches/${match.id}/undo`)
      .send({ version: match.version, sequence: 3 })
      .expect(200);
    expect(retry.body).toMatchObject({ sets: [{ a: 2, b: 0 }], rallyCount: 2 });

    // Asking to undo a rally that is not the last one is a conflict.
    const wrong = await admin
      .post(`/api/matches/${match.id}/undo`)
      .send({ version: undo.body.version, sequence: 1 })
      .expect(409);
    expect(wrong.body.code).toBe('VERSION_CONFLICT');
  });

  it('idempotency does not bypass court authorization', async () => {
    const match = await liveMatch();
    const { agent: keeper } = await loginAgent(ctx, 'SCOREKEEPER');
    const { user: other } = await loginAgent(ctx, 'SCOREKEEPER');
    const courtRes = await admin
      .post(
        `/api/tournaments/${(await ctx.prisma.match.findUniqueOrThrow({ where: { id: match.id }, include: { division: true } })).division.tournamentId}/courts`,
      )
      .send({ name: 'Quadra 1', scorekeeperId: other.id })
      .expect(201);
    await ctx.prisma.match.update({ where: { id: match.id }, data: { courtId: courtRes.body.id } });

    const clientActionId = randomUUID();
    await admin
      .post(`/api/matches/${match.id}/points`)
      .send({ version: match.version, side: 'A', clientActionId })
      .expect(200);
    await keeper
      .post(`/api/matches/${match.id}/points`)
      .send({ version: match.version, side: 'A', clientActionId })
      .expect(403);
  });
});
