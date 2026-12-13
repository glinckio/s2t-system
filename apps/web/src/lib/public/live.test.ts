import type { LiveMatch, PublicDivision, PublicTournament } from '@s2t/shared';
import { describe, expect, it } from 'vitest';
import { buildSlides, podiumFor } from './live';

let seq = 0;
const match = (over: Partial<LiveMatch>): LiveMatch => ({
  id: `m${++seq}`,
  divisionId: 'd1',
  stage: 'GROUP',
  groupId: 'g1',
  round: 1,
  position: 0,
  teamAId: 'tA',
  teamBId: 'tB',
  teamASourceLabel: null,
  teamBSourceLabel: null,
  courtId: null,
  scheduledAt: null,
  status: 'SCHEDULED',
  sets: [],
  winnerId: null,
  startedAt: null,
  finishedAt: null,
  version: 1,
  ...over,
});

const division = (
  id: string,
  sortOrder: number,
  matches: LiveMatch[],
  over: Partial<PublicDivision> = {},
): PublicDivision => ({
  id,
  modality: 'DUO',
  category: 'MIXED',
  rules: {
    maxReserves: 0,
    format: 'ROUND_ROBIN',
    maxTeams: 16,
    groupMatchRules: { bestOf: 1, setPoints: 21, tieBreakPoints: 21 },
    estimatedMatchMinutes: 40,
  },
  bannerUrl: null,
  entryFeeCents: null,
  sortOrder,
  teams: [],
  groups: [],
  matches,
  ...over,
});

const tournament = (divisions: PublicDivision[]): PublicTournament => ({
  id: 't',
  slug: 't',
  name: 'T',
  description: null,
  location: null,
  postalCode: null,
  addressStreet: null,
  addressNumber: null,
  addressDistrict: null,
  addressCity: null,
  addressState: null,
  date: null,
  registrationDeadline: null,
  paymentDeadline: null,
  rulebookUrl: null,
  status: 'IN_PROGRESS',
  version: 1,
  courts: [
    { id: 'c2', name: 'Quadra 2', sortOrder: 2 },
    { id: 'c1', name: 'Quadra 1', sortOrder: 1 },
  ],
  divisions,
});

describe('buildSlides', () => {
  it('groups by court with the live match and the next ones', () => {
    const slides = buildSlides(
      tournament([
        division('d1', 0, [
          match({ courtId: 'c2', status: 'IN_PROGRESS' }),
          match({ courtId: 'c2', scheduledAt: '2027-02-13T11:00:00Z' }),
          match({ courtId: 'c2', scheduledAt: '2027-02-13T10:00:00Z' }),
          match({ courtId: 'c2', scheduledAt: '2027-02-13T12:00:00Z' }),
          match({ courtId: 'c1', scheduledAt: '2027-02-13T09:00:00Z' }),
          match({ courtId: null }),
          match({ status: 'FINISHED' }),
        ]),
      ]),
    );
    expect(slides).toHaveLength(1);
    const lanes = slides[0]!.lanes;
    expect(lanes.map((l) => l.courtName)).toEqual(['Quadra 1', 'Quadra 2', null]);
    expect(lanes[0]!.current).toBeNull();
    expect(lanes[1]!.current?.status).toBe('IN_PROGRESS');
    // next on court 2: ordered by time, at most 2
    expect(lanes[1]!.next.map((m) => m.scheduledAt)).toEqual([
      '2027-02-13T10:00:00Z',
      '2027-02-13T11:00:00Z',
    ]);
    expect(slides[0]!.liveCount).toBe(1);
  });

  it('puts live divisions first and divisions with nothing left last, without lanes', () => {
    const slides = buildSlides(
      tournament([
        division('done', 0, [match({ status: 'FINISHED' })]),
        division('waiting', 1, [match({})]),
        division('live', 2, [match({ status: 'IN_PROGRESS' })]),
        division('not-drawn', 3, []),
      ]),
    );
    expect(slides.map((s) => s.division.id)).toEqual(['live', 'waiting', 'done']);
    expect(slides[2]!.lanes).toEqual([]);
    expect(slides[0]!.podium).toBeNull();
  });

  it('carries the podium of a decided division', () => {
    const decided = division(
      'd',
      0,
      [
        match({
          stage: 'KNOCKOUT',
          round: 4,
          teamAId: 'a',
          teamBId: 'c',
          status: 'FINISHED',
          winnerId: 'a',
        }),
        match({
          stage: 'KNOCKOUT',
          round: 4,
          teamAId: 'b',
          teamBId: 'd',
          status: 'FINISHED',
          winnerId: 'b',
        }),
        match({
          stage: 'KNOCKOUT',
          round: 2,
          teamAId: 'a',
          teamBId: 'b',
          status: 'FINISHED',
          winnerId: 'b',
        }),
      ],
      {
        rules: {
          maxReserves: 0,
          format: 'GROUPS_KNOCKOUT',
          maxTeams: 16,
          groupStage: { groupCount: 1, qualifiers: 4 },
          groupMatchRules: { bestOf: 1, setPoints: 21, tieBreakPoints: 21 },
          knockoutMatchRules: { bestOf: 1, setPoints: 21, tieBreakPoints: 21 },
          estimatedMatchMinutes: 40,
        },
      },
    );
    const [slide] = buildSlides(tournament([decided]));
    expect(slide!.lanes).toEqual([]);
    expect(slide!.podium).toEqual({ champion: 'b', runnerUp: 'a', third: ['c', 'd'] });
  });

  it('ignores courts that do not belong to the tournament', () => {
    const slides = buildSlides(tournament([division('d', 0, [match({ courtId: 'ghost' })])]));
    expect(slides[0]!.lanes[0]!.courtName).toBeNull();
  });
});

describe('podiumFor', () => {
  it('uses final and semifinals when there is a knockout', () => {
    const d = division('d', 0, [
      match({
        stage: 'KNOCKOUT',
        round: 4,
        teamAId: 'a',
        teamBId: 'd',
        status: 'FINISHED',
        winnerId: 'a',
      }),
      match({
        stage: 'KNOCKOUT',
        round: 4,
        teamAId: 'b',
        teamBId: 'c',
        status: 'WALKOVER',
        winnerId: 'c',
      }),
      match({
        stage: 'KNOCKOUT',
        round: 2,
        teamAId: 'a',
        teamBId: 'c',
        status: 'FINISHED',
        winnerId: 'c',
      }),
    ]);
    expect(podiumFor(d)).toEqual({ champion: 'c', runnerUp: 'a', third: ['d', 'b'] });
  });

  it('is null while the final is not closed', () => {
    const d = division('d', 0, [match({ stage: 'KNOCKOUT', round: 2, status: 'IN_PROGRESS' })]);
    expect(podiumFor(d)).toBeNull();
  });

  it('uses the single group standings when there is no knockout', () => {
    const rows = ['x', 'y', 'z'].map((teamId, i) => ({
      teamId,
      rank: i + 1,
      played: 2,
      wins: 2 - i,
      losses: i,
      setsWon: 0,
      setsLost: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      tiedByDraw: false,
    }));
    const groups = [{ groupId: 'g', name: 'A', sortOrder: 0, teamIds: ['x', 'y', 'z'], rows }];
    const finished = division('d', 0, [match({ status: 'FINISHED', winnerId: 'tA' })], { groups });
    expect(podiumFor(finished)).toEqual({ champion: 'x', runnerUp: 'y', third: ['z'] });

    const pending = division('d', 0, [match({ status: 'SCHEDULED' })], { groups });
    expect(podiumFor(pending)).toBeNull();
  });

  it('double elimination: grand final for 1st/2nd, losers-bracket final for 3rd', () => {
    const d = division('d', 0, [
      match({
        stage: 'LOSERS',
        round: 1,
        teamAId: 'd',
        teamBId: 'c',
        status: 'FINISHED',
        winnerId: 'c',
      }),
      match({
        stage: 'LOSERS',
        round: 2,
        teamAId: 'c',
        teamBId: 'b',
        status: 'FINISHED',
        winnerId: 'b',
      }),
      match({
        stage: 'GRAND_FINAL',
        round: 1,
        teamAId: 'a',
        teamBId: 'b',
        status: 'FINISHED',
        winnerId: 'b',
      }),
    ]);
    expect(podiumFor(d)).toEqual({ champion: 'b', runnerUp: 'a', third: ['c'] });

    const pending = division('d', 0, [
      match({ stage: 'GRAND_FINAL', round: 1, teamAId: 'a', teamBId: 'b', status: 'SCHEDULED' }),
    ]);
    expect(podiumFor(pending)).toBeNull();
  });
});
