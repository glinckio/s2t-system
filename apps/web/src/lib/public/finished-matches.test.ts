import type { LiveMatch, PublicTournament } from '@s2t/shared';
import { describe, expect, it } from 'vitest';
import { announcementsFor, newlyDecidedPodiums, newlyFinished } from './finished-matches';

const NOW = Date.parse('2026-12-01T15:00:00Z');

const match = (over: Partial<LiveMatch>): LiveMatch => ({
  id: 'm1',
  divisionId: 'd1',
  stage: 'GROUP',
  groupId: 'g1',
  round: 1,
  position: 0,
  teamAId: 'tA',
  teamBId: 'tB',
  teamASourceLabel: null,
  teamBSourceLabel: null,
  courtId: 'c1',
  scheduledAt: null,
  status: 'IN_PROGRESS',
  sets: [{ a: 10, b: 8 }],
  winnerId: null,
  startedAt: null,
  finishedAt: null,
  version: 1,
  ...over,
});

const finished = (over: Partial<LiveMatch> = {}): LiveMatch =>
  match({
    status: 'FINISHED',
    winnerId: 'tA',
    sets: [{ a: 21, b: 18 }],
    finishedAt: new Date(NOW - 10_000).toISOString(),
    version: 2,
    ...over,
  });

const tournament = (matches: LiveMatch[], id = 't'): PublicTournament =>
  ({
    id,
    courts: [{ id: 'c1', name: 'Quadra 1', sortOrder: 1 }],
    divisions: [{ id: 'd1', matches, groups: [], rules: { format: 'SINGLE_ELIMINATION' } }],
  }) as unknown as PublicTournament;

describe('newlyFinished', () => {
  it('announces a match that went from in progress to finished, with its court', () => {
    const [found, ...rest] = newlyFinished(tournament([match({})]), tournament([finished()]), NOW);
    expect(rest).toEqual([]);
    expect(found?.match.winnerId).toBe('tA');
    expect(found?.court?.name).toBe('Quadra 1');
    expect(found?.key).toBe('m1:2');
  });

  it('ignores the first snapshot, other tournaments and already finished matches', () => {
    expect(newlyFinished(null, tournament([finished()]), NOW)).toEqual([]);
    expect(newlyFinished(tournament([match({})], 'x'), tournament([finished()]), NOW)).toEqual([]);
    expect(
      newlyFinished(tournament([finished()]), tournament([finished({ version: 3 })]), NOW),
    ).toEqual([]);
  });

  it('ignores walkovers and stale finishes (screen back from a long outage)', () => {
    const wo = match({ status: 'WALKOVER', winnerId: 'tA', version: 2 });
    expect(newlyFinished(tournament([match({})]), tournament([wo]), NOW)).toEqual([]);
    const old = finished({ finishedAt: new Date(NOW - 10 * 60_000).toISOString() });
    expect(newlyFinished(tournament([match({})]), tournament([old]), NOW)).toEqual([]);
  });

  it('returns several finishes oldest first, without court when none is set', () => {
    const prev = tournament([match({ id: 'a' }), match({ id: 'b', courtId: null })]);
    const next = tournament([
      finished({ id: 'a', finishedAt: new Date(NOW - 1_000).toISOString() }),
      finished({ id: 'b', courtId: null, finishedAt: new Date(NOW - 5_000).toISOString() }),
    ]);
    const found = newlyFinished(prev, next, NOW);
    expect(found.map((f) => f.match.id)).toEqual(['b', 'a']);
    expect(found[0]?.court).toBeNull();
  });
});

describe('podium announcements', () => {
  // Single elimination with 4 teams: two semifinals (round 4), then the final (round 2).
  const semis = [
    finished({ id: 's1', stage: 'KNOCKOUT', round: 4, teamAId: 'A', teamBId: 'D', winnerId: 'A' }),
    finished({ id: 's2', stage: 'KNOCKOUT', round: 4, teamAId: 'B', teamBId: 'C', winnerId: 'B' }),
  ];
  const final = (over: Partial<LiveMatch>) =>
    match({ id: 'f', stage: 'KNOCKOUT', round: 2, teamAId: 'A', teamBId: 'B', ...over });

  it('announces the podium once the final ends, instead of the final itself', () => {
    const prev = tournament([...semis, final({})]);
    const next = tournament([
      ...semis,
      final({
        ...finished(),
        id: 'f',
        stage: 'KNOCKOUT',
        round: 2,
        teamAId: 'A',
        teamBId: 'B',
        winnerId: 'B',
      }),
    ]);
    const found = announcementsFor(prev, next, NOW);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      kind: 'podium',
      podium: { champion: 'B', runnerUp: 'A', third: ['D', 'C'] },
    });
  });

  it('does not announce a podium that was already decided or is stale', () => {
    const done = final({
      ...finished(),
      id: 'f',
      stage: 'KNOCKOUT',
      round: 2,
      teamAId: 'A',
      teamBId: 'B',
    });
    expect(
      newlyDecidedPodiums(
        tournament([...semis, done]),
        tournament([...semis, { ...done, version: 9 }]),
        NOW,
      ),
    ).toEqual([]);
    const old = { ...done, finishedAt: new Date(NOW - 10 * 60_000).toISOString() };
    const oldSemis = semis.map((m) => ({ ...m, finishedAt: old.finishedAt }));
    expect(
      newlyDecidedPodiums(
        tournament([...oldSemis, final({})]),
        tournament([...oldSemis, old]),
        NOW,
      ),
    ).toEqual([]);
  });

  it('announces a semifinal as an ordinary match (no podium yet)', () => {
    const live = semis.map((m) => match({ ...m, status: 'IN_PROGRESS', winnerId: null }));
    const prev = tournament([...live, final({})]);
    const next = tournament([semis[0]!, live[1]!, final({})]);
    const found = announcementsFor(prev, next, NOW);
    expect(found.map((f) => f.kind)).toEqual(['match']);
  });
});
