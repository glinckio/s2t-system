import { describe, expect, it } from 'vitest';
import { roundRobinRounds } from '../groups/groups.js';
import { planCourtQueues, type PlannedSlot, type QueueMatch } from './queue.js';

const START = new Date('2027-02-13T11:00:00Z'); // 08:00 in Brazil
const at = (minutes: number) => new Date(START.getTime() + minutes * 60_000);

let seq = 0;
const match = (over: Partial<QueueMatch>): QueueMatch => ({
  id: `m${++seq}`,
  divisionId: 'A',
  status: 'SCHEDULED',
  courtId: null,
  startedAt: null,
  finishedAt: null,
  teamIds: [],
  order: 1,
  position: 0,
  after: [],
  ...over,
});

/** Round-robin matches of one division (teams "<division>1", "<division>2"…). */
function roundRobin(divisionId: string, teams: number): QueueMatch[] {
  const ids = Array.from({ length: teams }, (_, i) => `${divisionId}${i + 1}`);
  return roundRobinRounds(ids).flatMap((round) =>
    round.pairs.map(([a, b], position) =>
      match({ divisionId, teamIds: [a, b], order: round.round, position }),
    ),
  );
}

const minutes = (entries: Record<string, number>) => new Map(Object.entries(entries));

/** No court runs two matches at once and no team plays two matches at once. */
function expectNoOverlap(slots: PlannedSlot[], matches: QueueMatch[], duration: number) {
  const byId = new Map(matches.map((m) => [m.id, m]));
  const intervals = slots.map((s) => ({
    ...s,
    end: s.startsAt.getTime() + duration * 60_000,
    teams: byId.get(s.matchId)!.teamIds.filter(Boolean),
  }));
  for (const a of intervals) {
    for (const b of intervals) {
      if (a === b) continue;
      const overlap = a.startsAt.getTime() < b.end && b.startsAt.getTime() < a.end;
      if (!overlap) continue;
      expect(a.courtId, `court overlap ${a.matchId}/${b.matchId}`).not.toBe(b.courtId);
      expect(
        a.teams.some((t) => b.teams.includes(t)),
        `team overlap`,
      ).toBe(false);
    }
  }
}

describe('planCourtQueues', () => {
  it('spreads a division over its courts, back to back, without team clashes', () => {
    const matches = roundRobin('A', 4); // 6 matches, 3 rounds
    const slots = planCourtQueues({
      courts: [
        { id: 'c1', divisionIds: ['A'] },
        { id: 'c2', divisionIds: ['A'] },
      ],
      matches,
      minutesByDivision: minutes({ A: 30 }),
      start: START,
      now: START,
    });
    expect(slots).toHaveLength(6);
    expect(new Set(slots.map((s) => s.courtId))).toEqual(new Set(['c1', 'c2']));
    // 2 courts × 30 min: 3 waves.
    expect(slots.map((s) => s.startsAt.getTime()).sort((a, b) => a - b)).toEqual(
      [0, 0, 30, 30, 60, 60].map((m) => at(m).getTime()),
    );
    expectNoOverlap(slots, matches, 30);
  });

  it('plays the divisions of a court in its own order, others in parallel', () => {
    const a = roundRobin('A', 3); // 3 matches
    const b = roundRobin('B', 3);
    const slots = planCourtQueues({
      courts: [
        { id: 'c1', divisionIds: ['A', 'B'] }, // A first, then B
        { id: 'c2', divisionIds: ['B'] },
      ],
      matches: [...a, ...b],
      minutesByDivision: minutes({ A: 30, B: 30 }),
      start: START,
      now: START,
    });
    const on = (court: string) => slots.filter((s) => s.courtId === court);
    const lastA = Math.max(
      ...slots.filter((s) => a.some((m) => m.id === s.matchId)).map((s) => s.startsAt.getTime()),
    );
    // Court 1 only plays A until A is over; B starts right away on court 2.
    for (const s of on('c1')) {
      const isB = b.some((m) => m.id === s.matchId);
      if (isB) expect(s.startsAt.getTime()).toBeGreaterThan(lastA);
    }
    expect(on('c2')[0]!.startsAt).toEqual(START);
    expect(a.every((m) => on('c1').some((s) => s.matchId === m.id))).toBe(true);
  });

  it('fills a court with the next division while the current one has nothing ready', () => {
    // A: 3 group matches + a final that needs all of them, on courts 1 and 2.
    const groups = ['g1', 'g2', 'g3'].map((id, position) =>
      match({ id, position, teamIds: [`${id}a`, `${id}b`] }),
    );
    const final = match({ id: 'f', order: 1000, after: ['g1', 'g2', 'g3'] });
    const b = roundRobin('B', 3);
    const slots = planCourtQueues({
      courts: [
        { id: 'c1', divisionIds: ['A'] },
        { id: 'c2', divisionIds: ['A', 'B'] },
      ],
      matches: [...groups, final, ...b],
      minutesByDivision: minutes({ A: 30, B: 30 }),
      start: START,
      now: START,
    });
    const startOf = (id: string) => slots.find((s) => s.matchId === id)!.startsAt;
    // At 08:30 court 2 has no A match it can start (the final waits for g3 until 09:00):
    // B plays instead of leaving the court idle, and A's final still starts at 09:00.
    const firstB = slots.filter((s) => b.some((m) => m.id === s.matchId))[0]!;
    expect(firstB).toMatchObject({ courtId: 'c2', startsAt: at(30) });
    expect(startOf('f')).toEqual(at(60));
    expectNoOverlap(slots, [...groups, final, ...b], 30);
  });

  it('waits for the matches a bracket match depends on', () => {
    const semi1 = match({ id: 's1', order: 1000, teamIds: ['x', 'y'] });
    const semi2 = match({ id: 's2', order: 1000, position: 1, teamIds: ['z', 'w'] });
    const final = match({ id: 'f', order: 1001, after: ['s1', 's2'] });
    const slots = planCourtQueues({
      courts: [{ id: 'c1', divisionIds: ['A'] }],
      matches: [final, semi2, semi1],
      minutesByDivision: minutes({ A: 30 }),
      start: START,
      now: START,
    });
    expect(slots.map((s) => [s.matchId, s.startsAt])).toEqual([
      ['s1', at(0)],
      ['s2', at(30)],
      ['f', at(60)],
    ]);
  });

  it('starts from the running match and never in the past', () => {
    const now = at(50);
    const running = match({
      id: 'r',
      status: 'IN_PROGRESS',
      courtId: 'c1',
      startedAt: at(40),
      teamIds: ['x', 'y'],
    });
    const next = match({ id: 'n', teamIds: ['x', 'z'], order: 2 });
    const other = match({ id: 'o', teamIds: ['w', 'v'], order: 2, position: 1 });
    const slots = planCourtQueues({
      courts: [{ id: 'c1', divisionIds: ['A'] }],
      matches: [running, next, other],
      minutesByDivision: minutes({ A: 30 }),
      start: START,
      now,
    });
    // Court busy until 40 + 30 = 70; "x" just played, so the other match goes first.
    expect(slots.map((s) => [s.matchId, s.startsAt])).toEqual([
      ['o', at(70)],
      ['n', at(100)],
    ]);
  });

  it('leaves matches of divisions without courts unplanned', () => {
    const slots = planCourtQueues({
      courts: [{ id: 'c1', divisionIds: ['A'] }],
      matches: [...roundRobin('A', 2), ...roundRobin('B', 2)],
      minutesByDivision: minutes({ A: 30, B: 30 }),
      start: START,
      now: START,
    });
    expect(slots).toHaveLength(1);
  });

  it('keeps every court and team free of overlaps on a big day', () => {
    const matches = [...roundRobin('A', 6), ...roundRobin('B', 5), ...roundRobin('C', 4)];
    const slots = planCourtQueues({
      courts: [
        { id: 'c1', divisionIds: ['A', 'C'] },
        { id: 'c2', divisionIds: ['A', 'B'] },
        { id: 'c3', divisionIds: ['B', 'C'] },
      ],
      matches,
      minutesByDivision: minutes({ A: 30, B: 30, C: 30 }),
      start: START,
      now: START,
    });
    expect(slots).toHaveLength(matches.length);
    expectNoOverlap(slots, matches, 30);
  });

  it('keeps matches on the court where they were already queued', () => {
    const a = match({ id: 'a', teamIds: ['x', 'y'], courtId: 'c2' });
    const b = match({ id: 'b', teamIds: ['z', 'w'], courtId: 'c1', position: 1 });
    const slots = planCourtQueues({
      courts: [
        { id: 'c1', divisionIds: ['A'] },
        { id: 'c2', divisionIds: ['A'] },
      ],
      matches: [a, b],
      minutesByDivision: minutes({ A: 30 }),
      start: START,
      now: START,
    });
    expect(Object.fromEntries(slots.map((s) => [s.matchId, s.courtId]))).toEqual({
      a: 'c2',
      b: 'c1',
    });
  });
});
