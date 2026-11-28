import { describe, expect, it } from 'vitest';
import { findScheduleConflicts, type ScheduledMatch } from './schedule.js';

const at = (hhmm: string) => new Date(`2027-02-13T${hhmm}:00-03:00`);

const match = (
  id: string,
  courtId: string | null,
  start: string | null,
  teamIds: (string | null)[],
  durationMinutes = 40,
): ScheduledMatch => ({
  id,
  courtId,
  startsAt: start ? at(start) : null,
  durationMinutes,
  teamIds,
});

describe('findScheduleConflicts', () => {
  it('detects overlap on the same court', () => {
    const conflicts = findScheduleConflicts([
      match('m1', 'c1', '08:00', ['A', 'B']),
      match('m2', 'c1', '08:30', ['C', 'D']),
    ]);
    expect(conflicts).toEqual([{ type: 'COURT', courtId: 'c1', matchIds: ['m1', 'm2'] }]);
  });

  it('allows back-to-back matches on the same court', () => {
    expect(
      findScheduleConflicts([
        match('m1', 'c1', '08:00', ['A', 'B']),
        match('m2', 'c1', '08:40', ['C', 'D']),
      ]),
    ).toEqual([]);
  });

  it('allows simultaneous matches on different courts', () => {
    expect(
      findScheduleConflicts([
        match('m1', 'c1', '08:00', ['A', 'B']),
        match('m2', 'c2', '08:00', ['C', 'D']),
      ]),
    ).toEqual([]);
  });

  it('detects a team playing two matches at once', () => {
    const conflicts = findScheduleConflicts([
      match('m1', 'c1', '08:00', ['A', 'B']),
      match('m2', 'c2', '08:20', ['B', 'C']),
    ]);
    expect(conflicts).toEqual([{ type: 'TEAM', teamId: 'B', matchIds: ['m1', 'm2'] }]);
  });

  it('reports court and team conflicts together', () => {
    const conflicts = findScheduleConflicts([
      match('m1', 'c1', '08:00', ['A', 'B']),
      match('m2', 'c1', '08:00', ['A', 'C']),
    ]);
    expect(conflicts.map((c) => c.type).sort()).toEqual(['COURT', 'TEAM']);
  });

  it('ignores unscheduled matches, missing courts and undefined knockout slots', () => {
    expect(
      findScheduleConflicts([
        match('m1', null, '08:00', [null, null]),
        match('m2', null, '08:00', [null, 'X']),
        match('m3', 'c1', null, ['A', 'B']),
        match('m4', 'c1', '08:00', ['A', 'C']),
      ]),
    ).toEqual([]);
  });

  it('respects per-match duration', () => {
    const conflicts = findScheduleConflicts([
      match('m1', 'c1', '08:00', ['A', 'B'], 60),
      match('m2', 'c1', '08:45', ['C', 'D']),
    ]);
    expect(conflicts).toHaveLength(1);
  });
});
