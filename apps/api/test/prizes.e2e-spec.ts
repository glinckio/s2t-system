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

const image = 'http://localhost:9020/s2t-test/prize-image/2027/0b1c2d3e-bbbb.webp';

describe('Prizes (e2e)', () => {
  let ctx: TestContext;
  let admin: TestAgent;
  let tournamentId: string;
  let maleDuoId: string;
  let mixedDuoId: string;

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
    const male = await admin
      .post(`/api/tournaments/${tournamentId}/divisions`)
      .send({ bannerUrl: BANNER_URL, modality: 'DUO', category: 'MALE', rules: divisionRules })
      .expect(201);
    maleDuoId = male.body.id;
    const mixed = await admin
      .post(`/api/tournaments/${tournamentId}/divisions`)
      .send({ bannerUrl: BANNER_URL, modality: 'DUO', category: 'MIXED', rules: divisionRules })
      .expect(201);
    mixedDuoId = mixed.body.id;
  });
  afterAll(() => ctx.app.close());

  const team = (divisionId: string, players: [string, 'MALE' | 'FEMALE'][], confirmed = true) =>
    admin
      .post(`/api/divisions/${divisionId}/teams`)
      .send({ contact, confirmed, players: players.map(([name, gender]) => ({ name, gender })) })
      .expect(201);

  it('counts each confirmed athlete once and gives one prize per person', async () => {
    await team(maleDuoId, [
      ['João Silva', 'MALE'],
      ['Pedro', 'MALE'],
    ]);
    // João plays a second division: still one ticket.
    await team(mixedDuoId, [
      ['joão  silva', 'MALE'],
      ['Ana', 'FEMALE'],
    ]);
    // Not confirmed (pending payment): out of the pot.
    await team(
      mixedDuoId,
      [
        ['Bruno', 'MALE'],
        ['Carla', 'FEMALE'],
      ],
      false,
    );

    const pool = await admin.get(`/api/tournaments/${tournamentId}/prizes/pool`).expect(200);
    expect(pool.body).toEqual({
      athletes: 3,
      eligible: 3,
      eligibleNames: ['João Silva', 'Pedro', 'Ana'],
    });

    const prizeIds: string[] = [];
    for (const [sortOrder, description] of ['Voucher', 'Bola', 'Camiseta', 'Boné'].entries()) {
      const created = await admin
        .post(`/api/tournaments/${tournamentId}/prizes`)
        .send({ description, imageUrl: sortOrder === 0 ? image : null, sortOrder })
        .expect(201);
      prizeIds.push(created.body.id);
    }

    const winners: string[] = [];
    for (const id of prizeIds.slice(0, 3)) {
      const drawn = await admin.post(`/api/prizes/${id}/draw`).expect(200);
      expect(drawn.body.drawnAt).toBeTruthy();
      winners.push(drawn.body.winnerName);
    }
    expect(new Set(winners)).toEqual(new Set(['João Silva', 'Pedro', 'Ana']));

    const again = await admin.post(`/api/prizes/${prizeIds[0]}/draw`).expect(409);
    expect(again.body.code).toBe('PRIZE_ALREADY_DRAWN');
    const empty = await admin.post(`/api/prizes/${prizeIds[3]}/draw`).expect(422);
    expect(empty.body.code).toBe('PRIZE_POOL_EMPTY');

    // Undoing a draw puts that person back in the pot.
    await admin.delete(`/api/prizes/${prizeIds[0]}/draw`).expect(200);
    const back = await admin.post(`/api/prizes/${prizeIds[3]}/draw`).expect(200);
    expect(back.body.winnerName).toBe(winners[0]);
  });

  it('edits and deletes prizes and rejects foreign image URLs', async () => {
    const created = await admin
      .post(`/api/tournaments/${tournamentId}/prizes`)
      .send({ description: 'Voucher' })
      .expect(201);
    await admin
      .put(`/api/prizes/${created.body.id}`)
      .send({ description: 'Voucher R$ 100', imageUrl: image })
      .expect(200);
    const bad = await admin
      .put(`/api/prizes/${created.body.id}`)
      .send({ description: 'x', imageUrl: 'https://evil.example/a.jpg' })
      .expect(422);
    expect(bad.body.code).toBe('IMAGE_URL_NOT_ALLOWED');

    const list = await admin.get(`/api/tournaments/${tournamentId}/prizes`).expect(200);
    expect(list.body).toMatchObject([{ description: 'Voucher R$ 100', imageUrl: image }]);

    await admin.delete(`/api/prizes/${created.body.id}`).expect(204);
    await admin.delete(`/api/prizes/${created.body.id}`).expect(404);
  });
});
