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

describe('Teams & public registration (e2e)', () => {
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

  const openRegistration = () =>
    admin
      .post(`/api/tournaments/${tournamentId}/status`)
      .send({ version: 1, status: 'REGISTRATION_OPEN' })
      .expect(200);

  const players = [
    { name: 'João', gender: 'MALE', photoUrl: photo },
    { name: 'Ana', gender: 'FEMALE' },
  ];
  /** A different mixed duo (a duo is identified by its two players). */
  const duo = (man: string, woman: string) => [
    { name: man, gender: 'MALE' },
    { name: woman, gender: 'FEMALE' },
  ];

  it('admin creates a team and roster is validated by the domain', async () => {
    const invalid = await admin
      .post(`/api/divisions/${mixedDuoId}/teams`)
      .send({ name: 'Dupla', contact, players: [players[0], players[0]] })
      .expect(422);
    expect(invalid.body.code).toBe('ROSTER_MIXED_COMPOSITION');

    const created = await admin
      .post(`/api/divisions/${mixedDuoId}/teams`)
      .send({ name: 'Sol & Mar', contact, players, confirmed: true })
      .expect(201);
    expect(created.body).toMatchObject({
      registrationStatus: 'CONFIRMED',
      source: 'ADMIN',
      contactPhone: contact.phone,
    });
    expect(created.body.players).toHaveLength(2);
    expect(created.body.paymentConfirmedAt).not.toBeNull();

    const dup = await admin
      .post(`/api/divisions/${mixedDuoId}/teams`)
      .send({ name: 'Sol & Mar', contact, players })
      .expect(409);
    expect(dup.body.code).toBe('TEAM_NAME_TAKEN');
  });

  it('rejects photos outside our bucket', async () => {
    const res = await admin
      .post(`/api/divisions/${mixedDuoId}/teams`)
      .send({
        name: 'Hotlink',
        contact,
        players: [
          { name: 'X', gender: 'MALE', photoUrl: 'https://evil.example/x.jpg' },
          players[1],
        ],
      })
      .expect(422);
    expect(res.body.code).toBe('IMAGE_URL_NOT_ALLOWED');
  });

  it('confirms payment, cancels and blocks invalid status changes', async () => {
    const { body: team } = await admin
      .post(`/api/divisions/${mixedDuoId}/teams`)
      .send({ name: 'Pendente', contact, players })
      .expect(201);
    expect(team.registrationStatus).toBe('PENDING_PAYMENT');

    const confirmed = await admin
      .post(`/api/teams/${team.id}/status`)
      .send({ version: 1, status: 'CONFIRMED' })
      .expect(200);
    expect(confirmed.body.paymentConfirmedById).not.toBeNull();

    const cancelled = await admin
      .post(`/api/teams/${team.id}/status`)
      .send({ version: 2, status: 'CANCELLED' })
      .expect(200);
    expect(cancelled.body.paymentConfirmedAt).toBeNull();

    const invalid = await admin
      .post(`/api/teams/${team.id}/status`)
      .send({ version: 3, status: 'CONFIRMED' })
      .expect(409);
    expect(invalid.body.code).toBe('TEAM_INVALID_STATUS_CHANGE');

    const filtered = await admin
      .get(`/api/divisions/${mixedDuoId}/teams?status=CANCELLED`)
      .expect(200);
    expect(filtered.body).toHaveLength(1);
  });

  it('updates roster and removes orphan players', async () => {
    const { body: team } = await admin
      .post(`/api/divisions/${mixedDuoId}/teams`)
      .send({ name: 'Troca', contact, players })
      .expect(201);
    const updated = await admin
      .patch(`/api/teams/${team.id}`)
      .send({
        version: 1,
        name: 'Troca Nova',
        players: [
          { name: 'Pedro', gender: 'MALE' },
          { name: 'Bia', gender: 'FEMALE' },
        ],
      })
      .expect(200);
    // A duo has no team name: it follows its players, whatever name is sent.
    expect(updated.body.name).toBe('Pedro / Bia');
    expect(updated.body.players.map((p: { player: { name: string } }) => p.player.name)).toEqual([
      'Pedro',
      'Bia',
    ]);
    expect(await ctx.prisma.player.count()).toBe(2);

    await admin.delete(`/api/teams/${team.id}`).expect(204);
    expect(await ctx.prisma.player.count()).toBe(0);
  });

  it('public registration only while open, creates pending team', async () => {
    const payload = {
      divisionId: mixedDuoId,
      teamName: 'Inscrita Online',
      players,
      contact,
      consent: true,
      termsAccepted: true,
    };
    const closed = await ctx
      .http()
      .post('/api/public/tournaments/verao/registrations')
      .send(payload)
      .expect(409);
    expect(closed.body.code).toBe('REGISTRATION_CLOSED');

    await openRegistration();
    const res = await ctx
      .http()
      .post('/api/public/tournaments/verao/registrations')
      .send(payload)
      .expect(201);
    expect(res.body).toMatchObject({
      status: 'PENDING_PAYMENT',
      registrationInstructions: 'Pague via Pix',
    });
    const team = await ctx.prisma.team.findUniqueOrThrow({ where: { id: res.body.teamId } });
    expect(team.source).toBe('PUBLIC_FORM');
    expect(team.consentAt).not.toBeNull();
  });

  it('public registration requires consent and rejects bots (honeypot)', async () => {
    await openRegistration();
    const base = { divisionId: mixedDuoId, teamName: 'Bot', players, contact };
    await ctx.http().post('/api/public/tournaments/verao/registrations').send(base).expect(400);
    await ctx
      .http()
      .post('/api/public/tournaments/verao/registrations')
      .send({ ...base, consent: true, termsAccepted: true, website: 'http://spam' })
      .expect(400);
  });

  it('public registration rejects divisions from other tournaments', async () => {
    await openRegistration();
    const other = await admin
      .post('/api/tournaments')
      .send({ name: 'Outro', slug: 'outro', postalCode: '88302000' });
    const otherDivision = await admin
      .post(`/api/tournaments/${other.body.id}/divisions`)
      .send({ bannerUrl: BANNER_URL, modality: 'DUO', category: 'MIXED', rules: divisionRules })
      .expect(201);
    await ctx
      .http()
      .post('/api/public/tournaments/verao/registrations')
      .send({
        divisionId: otherDivision.body.id,
        teamName: 'X',
        players,
        contact,
        consent: true,
        termsAccepted: true,
      })
      .expect(404);
  });

  it('public view lists only confirmed teams without contact data', async () => {
    await openRegistration();
    await admin
      .post(`/api/divisions/${mixedDuoId}/teams`)
      .send({ name: 'Paga', contact, players, confirmed: true })
      .expect(201);
    await admin
      .post(`/api/divisions/${mixedDuoId}/teams`)
      .send({ contact, players: duo('Rui', 'Lia') })
      .expect(201);

    const res = await ctx.http().get('/api/public/tournaments/verao').expect(200);
    const teams = res.body.divisions[0].teams;
    expect(teams.map((t: { name: string }) => t.name)).toEqual(['João / Ana']);
    const json = JSON.stringify(res.body);
    expect(json).not.toContain(contact.phone);
    expect(json).not.toContain('contact');
    expect(json).not.toContain('registrationInstructions');
  });

  it('rate limits public registration', async () => {
    await openRegistration();
    // Fresh app = fresh in-memory throttle counters (other tests already used this IP's quota).
    const isolated = await createTestApp();
    try {
      const send = (i: number) =>
        isolated
          .http()
          .post('/api/public/tournaments/verao/registrations')
          .send({
            divisionId: mixedDuoId,
            players: duo(`Jogador ${i}`, `Jogadora ${i}`),
            contact,
            consent: true,
            termsAccepted: true,
          });
      for (let i = 0; i < 5; i++) await send(i).expect(201);
      const limited = await send(99).expect(429);
      expect(limited.body.code).toBe('RATE_LIMITED');
    } finally {
      await isolated.app.close();
    }
  });

  it('presigns uploads publicly', async () => {
    const res = await ctx
      .http()
      .post('/api/uploads/presign')
      .send({ kind: 'player-photo', contentType: 'image/jpeg' })
      .expect(201);
    expect(res.body.publicUrl).toMatch(/^http:\/\/localhost:9020\/s2t-test\/player-photo\//);
    await ctx
      .http()
      .post('/api/uploads/presign')
      .send({ kind: 'player-photo', contentType: 'application/pdf' })
      .expect(400);
  });
});
