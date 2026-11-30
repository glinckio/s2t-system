import { describe, expect, it } from 'vitest';
import type { Gender } from '@s2t/shared';
import { expectDomainError } from '../test-utils.js';
import {
  resolveTeamName,
  rosterSizeLimits,
  validateRoster,
  type RosterDivision,
} from './roster.js';

const players = (...genders: Gender[]) => genders.map((gender) => ({ gender }));
const M = 'MALE' as const;
const F = 'FEMALE' as const;

describe('rosterSizeLimits', () => {
  it('duo ignores reserves', () => {
    expect(rosterSizeLimits({ modality: 'DUO', category: 'MALE', maxReserves: 3 })).toEqual({
      min: 2,
      max: 2,
    });
  });

  it('quartet allows reserves', () => {
    expect(rosterSizeLimits({ modality: 'QUARTET', category: 'MALE', maxReserves: 2 })).toEqual({
      min: 4,
      max: 6,
    });
  });
});

describe('validateRoster', () => {
  const duo = (category: RosterDivision['category']): RosterDivision => ({
    modality: 'DUO',
    category,
    maxReserves: 0,
  });
  const quartet = (category: RosterDivision['category'], maxReserves = 2): RosterDivision => ({
    modality: 'QUARTET',
    category,
    maxReserves,
  });

  it('accepts valid rosters', () => {
    expect(validateRoster(duo('MALE'), players(M, M))).toEqual([]);
    expect(validateRoster(duo('FEMALE'), players(F, F))).toEqual([]);
    expect(validateRoster(duo('MIXED'), players(M, F))).toEqual([]);
    expect(validateRoster(quartet('MALE'), players(M, M, M, M, M))).toEqual([]);
    expect(validateRoster(quartet('MIXED'), players(M, M, F, F, F, M))).toEqual([]);
  });

  it('checks roster size', () => {
    expect(validateRoster(duo('MALE'), players(M))).toEqual(['ROSTER_TOO_FEW_PLAYERS']);
    expect(validateRoster(duo('MALE'), players(M, M, M))).toEqual(['ROSTER_TOO_MANY_PLAYERS']);
    expect(validateRoster(quartet('MALE', 1), players(M, M, M, M, M, M))).toEqual([
      'ROSTER_TOO_MANY_PLAYERS',
    ]);
    expect(validateRoster(quartet('MALE', 0), players(M, M, M, M))).toEqual([]);
  });

  it('checks gender for single-gender categories', () => {
    expect(validateRoster(duo('MALE'), players(M, F))).toEqual(['ROSTER_GENDER_MISMATCH']);
    expect(validateRoster(quartet('FEMALE'), players(F, F, F, M))).toEqual([
      'ROSTER_GENDER_MISMATCH',
    ]);
  });

  it('requires half/half composition in mixed', () => {
    expect(validateRoster(duo('MIXED'), players(M, M))).toEqual(['ROSTER_MIXED_COMPOSITION']);
    expect(validateRoster(quartet('MIXED'), players(M, M, M, F))).toEqual([
      'ROSTER_MIXED_COMPOSITION',
    ]);
    // 3 women + 1 man on a 5-player roster still cannot put 2+2 on court
    expect(validateRoster(quartet('MIXED'), players(F, F, F, F, M))).toEqual([
      'ROSTER_MIXED_COMPOSITION',
    ]);
  });

  it('reports multiple problems at once', () => {
    expect(validateRoster(quartet('MIXED'), players(M))).toEqual([
      'ROSTER_TOO_FEW_PLAYERS',
      'ROSTER_MIXED_COMPOSITION',
    ]);
  });
});

describe('resolveTeamName', () => {
  const players = [{ name: ' Bruno Alves ' }, { name: 'Carla Souza' }];

  it('names a duo after its two players, ignoring any team name', () => {
    expect(resolveTeamName('DUO', players, 'Areia Fina')).toBe('Bruno Alves / Carla Souza');
    expect(resolveTeamName('DUO', players, null)).toBe('Bruno Alves / Carla Souza');
  });

  it('requires a name for a quartet', () => {
    expect(resolveTeamName('QUARTET', players, '  Furacão ')).toBe('Furacão');
    expectDomainError(() => resolveTeamName('QUARTET', players, ''), 'TEAM_NAME_REQUIRED');
    expectDomainError(() => resolveTeamName('QUARTET', players, undefined), 'TEAM_NAME_REQUIRED');
  });
});
