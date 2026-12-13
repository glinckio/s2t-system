import type { LiveMatch, PublicTournament } from '@s2t/shared';
import { describe, expect, it } from 'vitest';
import { applyMatchUpdated, applyStandingsUpdated } from './apply-event';

const match = (id: string, version: number, a = 0): LiveMatch => ({
  id,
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
  status: 'IN_PROGRESS',
  sets: [{ a, b: 0 }],
  winnerId: null,
  startedAt: null,
  finishedAt: null,
  version,
});

const snapshot = (): PublicTournament => ({
  id: 't1',
  slug: 'x',
  name: 'X',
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
  courts: [],
  divisions: [
    {
      id: 'd1',
      modality: 'DUO',
      category: 'MALE',
      rules: {
        maxReserves: 0,
        format: 'ROUND_ROBIN',
        maxTeams: 16,
        groupMatchRules: { bestOf: 1, setPoints: 21, tieBreakPoints: 21 },
        estimatedMatchMinutes: 40,
      },
      bannerUrl: null,
      entryFeeCents: null,
      sortOrder: 0,
      teams: [],
      groups: [],
      matches: [match('m1', 3, 5)],
    },
    {
      id: 'd2',
      modality: 'DUO',
      category: 'FEMALE',
      rules: {
        maxReserves: 0,
        format: 'ROUND_ROBIN',
        maxTeams: 16,
        groupMatchRules: { bestOf: 1, setPoints: 21, tieBreakPoints: 21 },
        estimatedMatchMinutes: 40,
      },
      bannerUrl: null,
      entryFeeCents: null,
      sortOrder: 1,
      teams: [],
      groups: [],
      matches: [],
    },
  ],
});

describe('applyMatchUpdated', () => {
  it('replaces the match when the event is newer', () => {
    const before = snapshot();
    const after = applyMatchUpdated(before, {
      tournamentId: 't1',
      divisionId: 'd1',
      match: match('m1', 4, 6),
    });
    expect(after.divisions[0]!.matches[0]!.sets).toEqual([{ a: 6, b: 0 }]);
    // untouched division keeps identity (no re-render)
    expect(after.divisions[1]).toBe(before.divisions[1]);
  });

  it('ignores stale or duplicate events (same object back)', () => {
    const before = snapshot();
    for (const version of [2, 3]) {
      expect(
        applyMatchUpdated(before, {
          tournamentId: 't1',
          divisionId: 'd1',
          match: match('m1', version, 99),
        }),
      ).toBe(before);
    }
  });

  it('applies the latest state even if intermediate events were missed', () => {
    const after = applyMatchUpdated(snapshot(), {
      tournamentId: 't1',
      divisionId: 'd1',
      match: match('m1', 10, 15),
    });
    expect(after.divisions[0]!.matches[0]).toMatchObject({ version: 10, sets: [{ a: 15, b: 0 }] });
  });

  it('adds unknown matches and ignores other tournaments/divisions', () => {
    const before = snapshot();
    const added = applyMatchUpdated(before, {
      tournamentId: 't1',
      divisionId: 'd1',
      match: match('m2', 1),
    });
    expect(added.divisions[0]!.matches).toHaveLength(2);
    expect(
      applyMatchUpdated(before, { tournamentId: 'other', divisionId: 'd1', match: match('m1', 9) }),
    ).toBe(before);
    expect(
      applyMatchUpdated(before, { tournamentId: 't1', divisionId: 'nope', match: match('m1', 9) }),
    ).toBe(before);
  });
});

describe('applyStandingsUpdated', () => {
  it('replaces groups of the division', () => {
    const groups = [{ groupId: 'g1', name: 'A', sortOrder: 0, teamIds: ['tA'], rows: [] }];
    const after = applyStandingsUpdated(snapshot(), {
      tournamentId: 't1',
      divisionId: 'd1',
      groups,
    });
    expect(after.divisions[0]!.groups).toBe(groups);
  });

  it('ignores other tournaments', () => {
    const before = snapshot();
    expect(applyStandingsUpdated(before, { tournamentId: 'x', divisionId: 'd1', groups: [] })).toBe(
      before,
    );
  });
});
