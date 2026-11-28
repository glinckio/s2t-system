/**
 * Realtime load test: N socket clients follow a tournament, the script scores points
 * through the REST API and measures how long each update takes to reach every client.
 *
 * Usage (API running, tournament IN_PROGRESS with a live match):
 *   node scripts/load-test-live.mjs --clients 500 --points 20 --match <matchId>
 * Env: API_URL (default http://localhost:3333), SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD
 */
import { parseArgs } from 'node:util';
import { io } from 'socket.io-client';

const { values } = parseArgs({
  options: {
    clients: { type: 'string', default: '500' },
    points: { type: 'string', default: '20' },
    match: { type: 'string' },
  },
});
const CLIENTS = Number(values.clients);
const POINTS = Number(values.points);
const API = process.env.API_URL ?? 'http://localhost:3333';
if (!values.match) throw new Error('--match <matchId> is required');

let cookie = '';
async function call(method, path, body) {
  const res = await fetch(`${API}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', cookie },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

await call('POST', '/auth/login', {
  email: process.env.SEED_ADMIN_EMAIL,
  password: process.env.SEED_ADMIN_PASSWORD,
});
let match = await call('GET', `/matches/${values.match}`);
const { tournamentId } = await call('GET', '/settings/featured-tournament');
if (!tournamentId) throw new Error('featured tournament not set');

// ── connect clients ──
const received = new Map(); // version -> count
const firstSeen = new Map(); // version -> [timestamps]
const sockets = [];
console.log(`Connecting ${CLIENTS} clients…`);
const t0 = Date.now();
await Promise.all(
  Array.from(
    { length: CLIENTS },
    () =>
      new Promise((resolve, reject) => {
        const s = io(`${API}/live`, {
          transports: ['websocket'],
          forceNew: true,
          reconnection: false,
        });
        sockets.push(s);
        s.on('connect_error', reject);
        s.on('connect', () =>
          s.emit('subscribe', { tournamentId }, (ack) => (ack.ok ? resolve() : reject(ack))),
        );
        s.on('match.updated', ({ match: m }) => {
          if (m.id !== values.match) return;
          received.set(m.version, (received.get(m.version) ?? 0) + 1);
          const list = firstSeen.get(m.version) ?? [];
          list.push(Date.now());
          firstSeen.set(m.version, list);
        });
      }),
  ),
);
console.log(`Connected in ${Date.now() - t0} ms`);

// ── score points, measure fan-out latency ──
const latencies = [];
const fullDelivery = [];
for (let i = 0; i < POINTS; i++) {
  const sentAt = Date.now();
  match = await call('POST', `/matches/${values.match}/points`, {
    version: match.version,
    side: i % 2 === 0 ? 'A' : 'B',
  });
  const v = match.version;
  const deadline = Date.now() + 5000;
  while ((received.get(v) ?? 0) < CLIENTS && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 5));
  }
  const times = firstSeen.get(v) ?? [];
  for (const t of times) latencies.push(t - sentAt);
  fullDelivery.push({
    version: v,
    delivered: received.get(v) ?? 0,
    lastMs: Math.max(...times) - sentAt,
  });
}

const sorted = latencies.sort((a, b) => a - b);
const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
const missing = fullDelivery.filter((d) => d.delivered < CLIENTS);
console.log(
  JSON.stringify(
    {
      clients: CLIENTS,
      points: POINTS,
      deliveries: sorted.length,
      expected: CLIENTS * POINTS,
      latencyMs: { p50: pct(50), p95: pct(95), p99: pct(99), max: sorted.at(-1) },
      incompleteUpdates: missing.length,
    },
    null,
    2,
  ),
);
for (const s of sockets) s.disconnect();
process.exit(missing.length === 0 && pct(95) < 500 ? 0 : 1);
