/** Side of the net. A = first team listed in the match, B = second. */
export type Side = 'A' | 'B';

export interface SetScore {
  a: number;
  b: number;
}

/** Ordered list of sets; the last one may be in progress. */
export type MatchScore = readonly SetScore[];

export interface MatchState {
  sets: MatchScore;
  setsWon: { a: number; b: number };
  /** Index of the set being played, or of the last set when finished. */
  currentSetIndex: number;
  finished: boolean;
  winner: Side | null;
}
