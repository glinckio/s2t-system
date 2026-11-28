import { ErrorCode, MIN_SET_LEAD, type MatchRules } from '@s2t/shared';
import { DomainError } from '../errors/domain-error.js';
import type { MatchScore, MatchState, SetScore, Side } from './types.js';

/** Sets a team must win to take the match (best of 3 → 2). */
export function setsToWin(rules: MatchRules): number {
  return (rules.bestOf + 1) / 2;
}

/** Points needed to win the set at `setIndex` (deciding set uses tieBreakPoints). */
export function setTarget(rules: MatchRules, setIndex: number): number {
  const isDecidingSet = rules.bestOf > 1 && setIndex === rules.bestOf - 1;
  return isDecidingSet ? rules.tieBreakPoints : rules.setPoints;
}

/** A set ends when a team reaches the target with a lead of at least 2. */
export function setWinner(set: SetScore, target: number): Side | null {
  const high = Math.max(set.a, set.b);
  const low = Math.min(set.a, set.b);
  if (high < target || high - low < MIN_SET_LEAD) return null;
  return set.a > set.b ? 'A' : 'B';
}

/** Derives sets won, current set and winner from a (possibly unfinished) score. */
export function computeMatchState(sets: MatchScore, rules: MatchRules): MatchState {
  const needed = setsToWin(rules);
  const setsWon = { a: 0, b: 0 };
  let winner: Side | null = null;

  sets.forEach((set, index) => {
    const result = setWinner(set, setTarget(rules, index));
    if (result === 'A') setsWon.a += 1;
    if (result === 'B') setsWon.b += 1;
    if (winner === null && setsWon.a === needed) winner = 'A';
    if (winner === null && setsWon.b === needed) winner = 'B';
  });

  return {
    sets,
    setsWon,
    currentSetIndex: Math.max(0, sets.length - 1),
    finished: winner !== null,
    winner,
  };
}

/** Adds one rally point. Opens the next set automatically when the current one is over. */
export function applyPoint(sets: MatchScore, side: Side, rules: MatchRules): SetScore[] {
  const state = computeMatchState(sets, rules);
  if (state.finished) throw new DomainError(ErrorCode.MATCH_ALREADY_FINISHED);

  const next = sets.map((s) => ({ ...s }));
  const lastIndex = next.length - 1;
  const last = next[lastIndex];
  const needsNewSet = last === undefined || setWinner(last, setTarget(rules, lastIndex)) !== null;
  if (needsNewSet) next.push({ a: 0, b: 0 });

  const current = next[next.length - 1]!;
  if (side === 'A') current.a += 1;
  else current.b += 1;
  return next;
}

/** Rebuilds the score from the ordered rally log (source of truth for live scoring and undo). */
export function replayRallies(rallies: readonly Side[], rules: MatchRules): SetScore[] {
  return rallies.reduce<SetScore[]>((sets, side) => applyPoint(sets, side, rules), []);
}

/** Removes the last rally. Score must then be rebuilt with `replayRallies`. */
export function undoLastRally(rallies: readonly Side[]): Side[] {
  if (rallies.length === 0) throw new DomainError(ErrorCode.MATCH_NOTHING_TO_UNDO);
  return rallies.slice(0, -1);
}

/**
 * Validates a complete final score typed by an admin (manual entry or correction).
 * Each set must end exactly when it is won: 21-19, 22-20, 21-5 are valid; 23-20, 22-19, 20-18 are not.
 */
export function validateFinalScore(sets: MatchScore, rules: MatchRules): MatchState {
  if (sets.length === 0) throw new DomainError(ErrorCode.SCORE_MATCH_NOT_DECIDED);
  if (sets.length > rules.bestOf) throw new DomainError(ErrorCode.SCORE_TOO_MANY_SETS);

  const needed = setsToWin(rules);
  const won = { a: 0, b: 0 };

  sets.forEach((set, setIndex) => {
    if (won.a === needed || won.b === needed) {
      throw new DomainError(ErrorCode.SCORE_SETS_AFTER_DECIDED, { setIndex });
    }
    if (!isExactlyFinishedSet(set, setTarget(rules, setIndex))) {
      throw new DomainError(ErrorCode.SCORE_INVALID_SET, { setIndex });
    }
    if (set.a > set.b) won.a += 1;
    else won.b += 1;
  });

  const state = computeMatchState(sets, rules);
  if (!state.finished) throw new DomainError(ErrorCode.SCORE_MATCH_NOT_DECIDED);
  return state;
}

/** Score recorded for a walkover: winner takes the minimum sets, each at target-0. */
export function walkoverScore(rules: MatchRules, winner: Side): SetScore[] {
  return Array.from({ length: setsToWin(rules) }, (_, index) => {
    const target = setTarget(rules, index);
    return winner === 'A' ? { a: target, b: 0 } : { a: 0, b: target };
  });
}

function isExactlyFinishedSet(set: SetScore, target: number): boolean {
  const { a, b } = set;
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return false;
  const high = Math.max(a, b);
  const low = Math.min(a, b);
  if (high === target) return high - low >= MIN_SET_LEAD;
  if (high > target) return high - low === MIN_SET_LEAD;
  return false;
}
