import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type {
  ClientToServerEvents,
  MatchUpdatedPayload,
  ServerToClientEvents,
  StandingsUpdatedPayload,
  SubscribeAck,
} from '@s2t/shared';
import { io, type Socket } from 'socket.io-client';
import type TestAgent from 'supertest/lib/agent.js';
import {
  contact,
  createTestApp,
  loginAgent,
  resetDatabase,
  type TestContext,
  BANNER_URL,
} from './utils.js';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const rules = {
  format: 'ROUND_ROBIN',
  maxTeams: 16,
  groupMatchRules: { bestOf: 1, tieBreakPoints: 21 },
};

/** Resolves with the next payload of `event` (or rejects after `ms`). */
function next<E extends keyof ServerToClientEvents>(client: Client, event: E, ms = 3000) {
  return new Promise<Parameters<ServerToClientEvents[E]>[0]>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), ms);
    client.once(event, ((payload: Parameters<ServerToClientEvents[E]>[0]) => {
      clearTimeout(timer);
      resolve(payload);
    }) as never);
  });
}

describe('Realtime (e2e)', () => {
  let ctx: TestContext;
  let admin: TestAgent;
  let url: string;
  const clients: Client[] = [];

  const connect = async (): Promise<Client> => {
    const client: Client = io(`${url}/live`, { transports: ['websocket'], forceNew: true });
    clients.push(client);
    await new Promise<void>((resolve, reject) => {
      client.once('connect', () => resolve());
      client.once('connect_error', reject);
    });
    return client;
  };

  const subscribe = (client: Client, request: Parameters<ClientToServerEvents['subscribe']>[0]) =>
    new Promise<SubscribeAck>((resolve) => client.emit('subscribe', request, resolve));

  beforeAll(async () => {
    ctx = await createTestApp();
    await ctx.app.listen(0);
    const { port } = (ctx.app.getHttpServer() as unknown as Server).address() as AddressInfo;
    url = `http://localhost:${port}`;
  });
  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    ({ agent: admin } = await loginAgent(ctx));
  });
  afterEach(() => {
    for (const c of clients.splice(0)) c.disconnect();
  });
  afterAll(() => ctx.app.close());

  async function liveTournament() {
    const t = await admin
      .post('/api/tournaments')
      .send({ name: 'Ao vivo', slug: 'ao-vivo', postalCode: '88302000' })
      .expect(201);
    const d = await admin
      .post(`/api/tournaments/${t.body.id}/divisions`)
      .send({ bannerUrl: BANNER_URL, modality: 'DUO', category: 'MALE', rules })
      .expect(201);
    const teamIds: string[] = [];
    for (const name of ['A', 'B']) {
      const team = await admin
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
      teamIds.push(team.body.id);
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
    return {
      tournamentId: t.body.id as string,
      divisionId: d.body.id as string,
      match: comp.body.matches[0],
      teamIds,
    };
  }

  it('validates subscriptions and limits rooms per socket', async () => {
    const client = await connect();
    expect(await subscribe(client, { tournamentId: 'nope' } as never)).toEqual({
      ok: false,
      error: 'INVALID_ROOM',
    });
    expect(await subscribe(client, { home: true })).toEqual({ ok: true });
    for (let i = 0; i < 4; i++) {
      const id = `0190f5c3-1234-7abc-8def-00000000000${i}`;
      expect(await subscribe(client, { tournamentId: id })).toEqual({ ok: true });
    }
    expect(
      await subscribe(client, { tournamentId: '0190f5c3-1234-7abc-8def-000000000009' }),
    ).toEqual({
      ok: false,
      error: 'TOO_MANY_ROOMS',
    });
  });

  it('pushes full match state on every point and standings when a group match closes', async () => {
    const { tournamentId, divisionId, match } = await liveTournament();
    const client = await connect();
    const outsider = await connect();
    expect(await subscribe(client, { tournamentId })).toEqual({ ok: true });

    let outsiderGotEvent = false;
    outsider.on('match.updated', () => (outsiderGotEvent = true));

    let version = match.version;
    const started = next(client, 'match.updated');
    version = (await admin.post(`/api/matches/${match.id}/start`).send({ version }).expect(200))
      .body.version;
    expect(((await started) as MatchUpdatedPayload).match.status).toBe('IN_PROGRESS');

    const point = next(client, 'match.updated');
    version = (
      await admin.post(`/api/matches/${match.id}/points`).send({ version, side: 'A' }).expect(200)
    ).body.version;
    const payload = (await point) as MatchUpdatedPayload;
    expect(payload).toMatchObject({ tournamentId, divisionId });
    expect(payload.match).toMatchObject({ id: match.id, sets: [{ a: 1, b: 0 }], version });
    expect(typeof payload.match.startedAt).toBe('string');

    // Finish the match: 20 more points for A → standings recomputed and pushed.
    const updates: MatchUpdatedPayload[] = [];
    client.on('match.updated', (p) => updates.push(p));
    const standings = next(client, 'standings.updated', 10_000);
    for (let i = 0; i < 20; i++) {
      version = (
        await admin.post(`/api/matches/${match.id}/points`).send({ version, side: 'A' }).expect(200)
      ).body.version;
    }
    const table = (await standings) as StandingsUpdatedPayload;
    expect(table.groups[0]!.rows[0]).toMatchObject({ teamId: match.teamAId, wins: 1 });

    // Every point was delivered, in order, ending with the final state.
    await new Promise((r) => setTimeout(r, 200));
    expect(updates).toHaveLength(20);
    const versions = updates.map((u) => u.match.version);
    expect(versions).toEqual([...versions].sort((a, b) => a - b));
    expect(updates.at(-1)!.match).toMatchObject({
      status: 'FINISHED',
      winnerId: match.teamAId,
      sets: [{ a: 21, b: 0 }],
    });
    expect(outsiderGotEvent).toBe(false);
  });

  it('coalesces bulk changes into one invalidation and notifies featured changes', async () => {
    const t = await admin
      .post('/api/tournaments')
      .send({ name: 'Torneio X', slug: 'torneio-x', postalCode: '88302000' })
      .expect(201);
    const tournamentId: string = t.body.id;
    const tv = await connect();
    await subscribe(tv, { home: true });
    await subscribe(tv, { tournamentId });

    let invalidations = 0;
    tv.on('tournament.invalidated', () => invalidations++);

    const featured = next(tv, 'featured.changed');
    await admin.put('/api/settings/featured-tournament').send({ tournamentId }).expect(200);
    expect(await featured).toEqual({ tournamentId });

    // Three quick edits → a single debounced invalidation per room.
    for (let i = 0; i < 3; i++) {
      await admin
        .post(`/api/tournaments/${tournamentId}/courts`)
        .send({ name: `Quadra ${i}` })
        .expect(201);
    }
    await new Promise((r) => setTimeout(r, 600));
    // One for the tournament room + one for the home room (same socket in both).
    expect(invalidations).toBe(2);
  });

  it('broadcasts a prize draw to the tournament room with every athlete', async () => {
    const { tournamentId } = await liveTournament();
    const client = await connect();
    expect(await subscribe(client, { tournamentId })).toEqual({ ok: true });
    const prize = await admin
      .post(`/api/tournaments/${tournamentId}/prizes`)
      .send({ description: 'Bola oficial' })
      .expect(201);

    const received = next(client, 'prize.drawn');
    const drawn = await admin.post(`/api/prizes/${prize.body.id}/draw`).expect(200);
    const payload = await received;
    expect(payload).toMatchObject({
      tournamentId,
      prize: { id: prize.body.id, description: 'Bola oficial', imageUrl: null },
      prizeNumber: 1,
      prizeCount: 1,
      winnerName: drawn.body.winnerName,
    });
    expect([...payload.athleteNames].sort()).toEqual(['A1', 'A2', 'B1', 'B2']);

    const changed = next(client, 'prizes.changed');
    await admin.delete(`/api/prizes/${prize.body.id}/draw`).expect(200);
    expect(await changed).toEqual({ tournamentId });
  });
});
