import type TestAgent from 'supertest/lib/agent.js';
import {
  createTestApp,
  divisionRules,
  loginAgent,
  resetDatabase,
  type TestContext,
  BANNER_URL,
} from './utils.js';

describe('Tournaments (e2e)', () => {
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

  const createTournament = (slug = 'verao-2027') =>
    admin
      .post('/api/tournaments')
      .send({ name: 'Verão 2027', slug, postalCode: '88302000', date: '2027-02-13' })
      .expect(201);

  it('creates, lists and gets a tournament', async () => {
    const { body } = await createTournament();
    expect(body).toMatchObject({ slug: 'verao-2027', status: 'DRAFT', version: 1 });
    // Calendar day, not a timestamp: never shifted by time zones.
    expect(body.date).toBe('2027-02-13T00:00:00.000Z');
    const list = await admin.get('/api/tournaments').expect(200);
    expect(list.body).toHaveLength(1);
    await admin.get(`/api/tournaments/${body.id}`).expect(200);
  });

  it('rejects duplicate slug and invalid payloads', async () => {
    await createTournament();
    const dup = await admin
      .post('/api/tournaments')
      .send({ name: 'Outro', slug: 'verao-2027', postalCode: '88302000' });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('SLUG_TAKEN');

    const bad = await admin
      .post('/api/tournaments')
      .send({ name: 'X', slug: 'Has Spaces', postalCode: '88302000' })
      .expect(400);
    expect(bad.body.code).toBe('VALIDATION_FAILED');

    // The venue CEP is required (8 digits).
    const noCep = await admin.post('/api/tournaments').send({ name: 'Sem CEP', slug: 'sem-cep' });
    expect(noCep.status).toBe(400);
    await admin
      .post('/api/tournaments')
      .send({ name: 'CEP curto', slug: 'cep-curto', postalCode: '8830' })
      .expect(400);

    // A day only: times are rejected.
    await admin
      .post('/api/tournaments')
      .send({
        name: 'Outro',
        slug: 'outro-2027',
        postalCode: '88302000',
        date: '2027-02-13T08:00:00-03:00',
      })
      .expect(400);
  });

  it('returns 404 for unknown ids and 400 for malformed ids', async () => {
    const missing = await admin.get('/api/tournaments/0190f5c3-1234-7abc-8def-0123456789ab');
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe('NOT_FOUND');
    await admin.get('/api/tournaments/not-a-uuid').expect(400);
  });

  it('uses optimistic concurrency on update', async () => {
    const { body } = await createTournament();
    const ok = await admin
      .patch(`/api/tournaments/${body.id}`)
      .send({ version: 1, location: 'Praia Central' })
      .expect(200);
    expect(ok.body.version).toBe(2);

    const stale = await admin
      .patch(`/api/tournaments/${body.id}`)
      .send({ version: 1, location: 'Outra praia' })
      .expect(409);
    expect(stale.body).toMatchObject({ code: 'VERSION_CONFLICT', details: { currentVersion: 2 } });
  });

  it('requires a division banner inside our bucket', async () => {
    const { body: t } = await createTournament();
    const missing = await admin
      .post(`/api/tournaments/${t.id}/divisions`)
      .send({ modality: 'DUO', category: 'MIXED', rules: divisionRules })
      .expect(400);
    expect(missing.body.code).toBe('VALIDATION_FAILED');

    const foreign = await admin
      .post(`/api/tournaments/${t.id}/divisions`)
      .send({
        modality: 'DUO',
        category: 'MIXED',
        rules: divisionRules,
        bannerUrl: 'https://evil.example/a.jpg',
      })
      .expect(422);
    expect(foreign.body.code).toBe('IMAGE_URL_NOT_ALLOWED');

    const division = await admin
      .post(`/api/tournaments/${t.id}/divisions`)
      .send({ modality: 'DUO', category: 'MIXED', rules: divisionRules, bannerUrl: BANNER_URL })
      .expect(201);
    expect(division.body.bannerUrl).toBe(BANNER_URL);
    const swapped = await admin
      .patch(`/api/divisions/${division.body.id}`)
      .send({ version: 1, bannerUrl: 'https://evil.example/b.jpg' })
      .expect(422);
    expect(swapped.body.code).toBe('IMAGE_URL_NOT_ALLOWED');

    // Optional entry fee (cents): set, rejected when negative, cleared with null.
    expect(division.body.entryFeeCents).toBeNull();
    await admin
      .patch(`/api/divisions/${division.body.id}`)
      .send({ version: 1, entryFeeCents: -1 })
      .expect(400);
    const priced = await admin
      .patch(`/api/divisions/${division.body.id}`)
      .send({ version: 1, entryFeeCents: 15000 })
      .expect(200);
    expect(priced.body.entryFeeCents).toBe(15000);
    const cleared = await admin
      .patch(`/api/divisions/${division.body.id}`)
      .send({ version: 2, entryFeeCents: null })
      .expect(200);
    expect(cleared.body.entryFeeCents).toBeNull();
  });

  it('manages divisions and enforces uniqueness', async () => {
    const { body: t } = await createTournament();
    const division = await admin
      .post(`/api/tournaments/${t.id}/divisions`)
      .send({ bannerUrl: BANNER_URL, modality: 'DUO', category: 'MIXED', rules: divisionRules })
      .expect(201);
    expect(division.body.rules.estimatedMatchMinutes).toBe(40);

    const dup = await admin
      .post(`/api/tournaments/${t.id}/divisions`)
      .send({ bannerUrl: BANNER_URL, modality: 'DUO', category: 'MIXED', rules: divisionRules })
      .expect(409);
    expect(dup.body.code).toBe('DIVISION_ALREADY_EXISTS');

    const invalidRules = await admin
      .post(`/api/tournaments/${t.id}/divisions`)
      .send({
        bannerUrl: BANNER_URL,
        modality: 'DUO',
        category: 'MALE',
        // Groups + knockout without group settings and bracket rules is invalid.
        rules: { ...divisionRules, format: 'GROUPS_KNOCKOUT' },
      })
      .expect(400);
    expect(invalidRules.body.code).toBe('VALIDATION_FAILED');

    await admin
      .patch(`/api/divisions/${division.body.id}`)
      .send({ version: 1, sortOrder: 3 })
      .expect(200);
    const list = await admin.get(`/api/tournaments/${t.id}/divisions`).expect(200);
    expect(list.body[0]).toMatchObject({ sortOrder: 3, version: 2 });

    await admin.delete(`/api/divisions/${division.body.id}`).expect(204);
  });

  it('manages courts with unique names', async () => {
    const { body: t } = await createTournament();
    const court = await admin
      .post(`/api/tournaments/${t.id}/courts`)
      .send({ name: 'Quadra 1' })
      .expect(201);
    const dup = await admin.post(`/api/tournaments/${t.id}/courts`).send({ name: 'Quadra 1' });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('COURT_NAME_TAKEN');
    await admin.put(`/api/courts/${court.body.id}`).send({ name: 'Quadra Central' }).expect(200);
    await admin.delete(`/api/courts/${court.body.id}`).expect(204);
  });

  it('enforces status transitions through the domain rules', async () => {
    const { body: t } = await createTournament();
    const noDivisions = await admin
      .post(`/api/tournaments/${t.id}/status`)
      .send({ version: 1, status: 'REGISTRATION_OPEN' })
      .expect(422);
    expect(noDivisions.body.code).toBe('TOURNAMENT_NO_DIVISIONS');

    const skip = await admin
      .post(`/api/tournaments/${t.id}/status`)
      .send({ version: 1, status: 'IN_PROGRESS' })
      .expect(409);
    expect(skip.body.code).toBe('TOURNAMENT_INVALID_TRANSITION');

    await admin
      .post(`/api/tournaments/${t.id}/divisions`)
      .send({ bannerUrl: BANNER_URL, modality: 'DUO', category: 'MALE', rules: divisionRules })
      .expect(201);
    const open = await admin
      .post(`/api/tournaments/${t.id}/status`)
      .send({ version: 1, status: 'REGISTRATION_OPEN' })
      .expect(200);
    expect(open.body).toMatchObject({ status: 'REGISTRATION_OPEN', version: 2 });

    await admin
      .post(`/api/tournaments/${t.id}/status`)
      .send({ version: 2, status: 'REGISTRATION_CLOSED' })
      .expect(200);
    const noMatches = await admin
      .post(`/api/tournaments/${t.id}/status`)
      .send({ version: 3, status: 'IN_PROGRESS' })
      .expect(422);
    expect(noMatches.body.code).toBe('TOURNAMENT_MATCHES_NOT_GENERATED');
  });

  it('deletes only drafts', async () => {
    const { body: t } = await createTournament();
    await admin
      .post(`/api/tournaments/${t.id}/divisions`)
      .send({ bannerUrl: BANNER_URL, modality: 'DUO', category: 'MALE', rules: divisionRules })
      .expect(201);
    await admin
      .post(`/api/tournaments/${t.id}/status`)
      .send({ version: 1, status: 'REGISTRATION_OPEN' })
      .expect(200);
    const res = await admin.delete(`/api/tournaments/${t.id}`).expect(409);
    expect(res.body.code).toBe('TOURNAMENT_NOT_DELETABLE');

    const { body: draft } = await createTournament('rascunho');
    await admin.delete(`/api/tournaments/${draft.id}`).expect(204);
  });

  it('featured tournament drives the public home and hides drafts', async () => {
    const { body: t } = await createTournament();
    await admin.put('/api/settings/featured-tournament').send({ tournamentId: t.id }).expect(200);
    expect((await admin.get('/api/settings/featured-tournament')).body).toEqual({
      tournamentId: t.id,
    });

    const draftView = await ctx.http().get('/api/public/featured').expect(200);
    expect(draftView.body).toEqual({ tournament: null, display: { carouselSeconds: 8 } });

    await admin
      .post(`/api/tournaments/${t.id}/divisions`)
      .send({ bannerUrl: BANNER_URL, modality: 'DUO', category: 'MALE', rules: divisionRules })
      .expect(201);
    await admin
      .post(`/api/tournaments/${t.id}/status`)
      .send({ version: 1, status: 'REGISTRATION_OPEN' })
      .expect(200);

    const publicView = await ctx.http().get('/api/public/featured').expect(200);
    expect(publicView.body.tournament).toMatchObject({
      slug: 'verao-2027',
      status: 'REGISTRATION_OPEN',
    });
    await ctx.http().get('/api/public/tournaments/verao-2027').expect(200);

    await admin.put('/api/settings/featured-tournament').send({ tournamentId: null }).expect(200);
    expect((await ctx.http().get('/api/public/featured')).body.tournament).toBeNull();
  });
});
