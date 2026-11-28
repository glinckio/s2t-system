import { describe, expect, it } from 'vitest';
import type { MatchRules } from '@s2t/shared';
import { expectDomainError } from '../test-utils.js';
import {
  applyPoint,
  computeMatchState,
  replayRallies,
  setTarget,
  setWinner,
  setsToWin,
  undoLastRally,
  validateFinalScore,
  walkoverScore,
} from './scoring.js';
import type { Side } from './types.js';

const single: MatchRules = { bestOf: 1, setPoints: 21, tieBreakPoints: 21 };
const bo3: MatchRules = { bestOf: 3, setPoints: 21, tieBreakPoints: 15 };
const bo5: MatchRules = { bestOf: 5, setPoints: 21, tieBreakPoints: 15 };

const rallies = (side: Side, count: number): Side[] => Array.from({ length: count }, () => side);

describe('setsToWin / setTarget', () => {
  it('computes sets needed', () => {
    expect(setsToWin(single)).toBe(1);
    expect(setsToWin(bo3)).toBe(2);
    expect(setsToWin(bo5)).toBe(3);
  });

  it('uses tie-break points only on the deciding set', () => {
    expect(setTarget(bo3, 0)).toBe(21);
    expect(setTarget(bo3, 1)).toBe(21);
    expect(setTarget(bo3, 2)).toBe(15);
    expect(setTarget(bo5, 3)).toBe(21);
    expect(setTarget(bo5, 4)).toBe(15);
  });

  it('single set never uses tie-break points', () => {
    expect(setTarget({ ...single, tieBreakPoints: 15 }, 0)).toBe(21);
  });
});

describe('setWinner', () => {
  it('requires target and 2-point lead', () => {
    expect(setWinner({ a: 21, b: 19 }, 21)).toBe('A');
    expect(setWinner({ a: 21, b: 20 }, 21)).toBeNull();
    expect(setWinner({ a: 20, b: 18 }, 21)).toBeNull();
    expect(setWinner({ a: 28, b: 30 }, 21)).toBe('B');
  });
});

describe('applyPoint / replayRallies', () => {
  it('plays a straight single set', () => {
    const sets = replayRallies(rallies('A', 21), single);
    expect(sets).toEqual([{ a: 21, b: 0 }]);
    expect(computeMatchState(sets, single)).toMatchObject({ finished: true, winner: 'A' });
  });

  it('does not close the set at 21-20 (deuce)', () => {
    const sets = replayRallies([...rallies('A', 20), ...rallies('B', 20), 'A'], single);
    expect(sets).toEqual([{ a: 21, b: 20 }]);
    expect(computeMatchState(sets, single).finished).toBe(false);
  });

  it('handles long deuce until 2-point lead', () => {
    const deuce: Side[] = [...rallies('A', 20), ...rallies('B', 20)];
    for (let i = 0; i < 8; i++) deuce.push('A', 'B');
    deuce.push('B', 'B');
    const sets = replayRallies(deuce, single);
    expect(sets).toEqual([{ a: 28, b: 30 }]);
    expect(computeMatchState(sets, single).winner).toBe('B');
  });

  it('opens a new set automatically and uses tie-break target', () => {
    const log: Side[] = [...rallies('A', 21), ...rallies('B', 21), ...rallies('A', 14)];
    let sets = replayRallies(log, bo3);
    expect(sets).toEqual([
      { a: 21, b: 0 },
      { a: 0, b: 21 },
      { a: 14, b: 0 },
    ]);
    expect(computeMatchState(sets, bo3)).toMatchObject({ currentSetIndex: 2, finished: false });
    sets = applyPoint(sets, 'A', bo3);
    expect(computeMatchState(sets, bo3)).toMatchObject({
      finished: true,
      winner: 'A',
      setsWon: { a: 2, b: 1 },
    });
  });

  it('ends best of 3 in two sets', () => {
    const sets = replayRallies([...rallies('B', 21), ...rallies('B', 21)], bo3);
    expect(sets).toHaveLength(2);
    expect(computeMatchState(sets, bo3).winner).toBe('B');
  });

  it('rejects points after the match is over', () => {
    const sets = replayRallies(rallies('A', 21), single);
    expectDomainError(() => applyPoint(sets, 'B', single), 'MATCH_ALREADY_FINISHED');
  });

  it('does not mutate the input', () => {
    const sets = [{ a: 3, b: 2 }];
    applyPoint(sets, 'A', single);
    expect(sets).toEqual([{ a: 3, b: 2 }]);
  });

  it('empty score is a match not started', () => {
    expect(computeMatchState([], bo3)).toMatchObject({
      currentSetIndex: 0,
      finished: false,
      winner: null,
    });
  });
});

describe('undoLastRally', () => {
  it('removes last rally and rebuilds across set boundary', () => {
    const log: Side[] = [...rallies('A', 21), 'B'];
    expect(replayRallies(undoLastRally(log), bo3)).toEqual([{ a: 21, b: 0 }]);
  });

  it('reopens a finished match', () => {
    const sets = replayRallies(undoLastRally(rallies('A', 21)), single);
    expect(computeMatchState(sets, single).finished).toBe(false);
  });

  it('fails on empty log', () => {
    expectDomainError(() => undoLastRally([]), 'MATCH_NOTHING_TO_UNDO');
  });
});

describe('validateFinalScore', () => {
  it('accepts valid scores', () => {
    expect(validateFinalScore([{ a: 21, b: 19 }], single).winner).toBe('A');
    expect(validateFinalScore([{ a: 22, b: 24 }], single).winner).toBe('B');
    const threeSets = [
      { a: 21, b: 15 },
      { a: 18, b: 21 },
      { a: 15, b: 13 },
    ];
    expect(validateFinalScore(threeSets, bo3).winner).toBe('A');
    const twoSets = [
      { a: 21, b: 15 },
      { a: 21, b: 18 },
    ];
    expect(validateFinalScore(twoSets, bo3).setsWon).toEqual({ a: 2, b: 0 });
  });

  it.each([
    [{ a: 21, b: 20 }, 'lead below 2'],
    [{ a: 23, b: 20 }, 'past target with lead above 2'],
    [{ a: 22, b: 19 }, 'past target without deuce'],
    [{ a: 20, b: 18 }, 'below target'],
    [{ a: -1, b: 21 }, 'negative'],
    [{ a: 21.5, b: 3 }, 'fraction'],
  ])('rejects invalid set %o (%s)', (set) => {
    const err = expectDomainError(() => validateFinalScore([set], single), 'SCORE_INVALID_SET');
    expect(err.details).toEqual({ setIndex: 0 });
  });

  it('validates tie-break target on deciding set', () => {
    const base = [
      { a: 21, b: 15 },
      { a: 18, b: 21 },
    ];
    expectDomainError(
      () => validateFinalScore([...base, { a: 21, b: 13 }], bo3),
      'SCORE_INVALID_SET',
    );
    expect(validateFinalScore([...base, { a: 16, b: 14 }], bo3).winner).toBe('A');
  });

  it('rejects sets after match was decided', () => {
    const sets = [
      { a: 21, b: 10 },
      { a: 21, b: 10 },
      { a: 15, b: 10 },
    ];
    expectDomainError(() => validateFinalScore(sets, bo3), 'SCORE_SETS_AFTER_DECIDED');
  });

  it('rejects undecided match', () => {
    expectDomainError(() => validateFinalScore([{ a: 21, b: 10 }], bo3), 'SCORE_MATCH_NOT_DECIDED');
    expectDomainError(() => validateFinalScore([], bo3), 'SCORE_MATCH_NOT_DECIDED');
  });

  it('rejects more sets than bestOf', () => {
    const sets = [
      { a: 21, b: 10 },
      { a: 21, b: 10 },
    ];
    expectDomainError(() => validateFinalScore(sets, single), 'SCORE_TOO_MANY_SETS');
  });
});

describe('walkoverScore', () => {
  it('awards minimum sets at target-0', () => {
    expect(walkoverScore(bo3, 'B')).toEqual([
      { a: 0, b: 21 },
      { a: 0, b: 21 },
    ]);
    expect(validateFinalScore(walkoverScore(bo5, 'A'), bo5).winner).toBe('A');
  });
});
