import { DomainError } from '../errors/domain-error.js';
import { ErrorCode, type Category, type Gender, type Modality } from '@s2t/shared';

export interface RosterDivision {
  modality: Modality;
  category: Category;
  /** Extra players allowed beyond the players on court (quartet only). */
  maxReserves: number;
}

export interface RosterPlayer {
  gender: Gender;
}

/** Players on court per modality. */
export const PLAYERS_ON_COURT: Record<Modality, number> = { DUO: 2, QUARTET: 4 };

/** Allowed roster size: duo is always exactly 2; quartet is 4 up to 4 + maxReserves. */
export function rosterSizeLimits(division: RosterDivision): { min: number; max: number } {
  const min = PLAYERS_ON_COURT[division.modality];
  const reserves = division.modality === 'DUO' ? 0 : division.maxReserves;
  return { min, max: min + reserves };
}

/**
 * Validates a team roster for its division. Returns every violation (empty = valid),
 * so the registration form can show all problems at once.
 *
 * Mixed: duo needs 1 man + 1 woman; quartet needs at least 2 of each so 2+2 can be on court.
 */
export function validateRoster(
  division: RosterDivision,
  players: readonly RosterPlayer[],
): ErrorCode[] {
  const errors: ErrorCode[] = [];
  const { min, max } = rosterSizeLimits(division);

  if (players.length < min) errors.push(ErrorCode.ROSTER_TOO_FEW_PLAYERS);
  if (players.length > max) errors.push(ErrorCode.ROSTER_TOO_MANY_PLAYERS);

  const men = players.filter((p) => p.gender === 'MALE').length;
  const women = players.length - men;

  if (division.category === 'MALE' && women > 0) errors.push(ErrorCode.ROSTER_GENDER_MISMATCH);
  if (division.category === 'FEMALE' && men > 0) errors.push(ErrorCode.ROSTER_GENDER_MISMATCH);

  if (division.category === 'MIXED') {
    const perGender = PLAYERS_ON_COURT[division.modality] / 2;
    if (men < perGender || women < perGender) errors.push(ErrorCode.ROSTER_MIXED_COMPOSITION);
  }

  return errors;
}

/**
 * Name shown for a team. A duo has no team name: it is its two players
 * ("Bruno Alves / Carla Souza"). A quartet must have one.
 */
export function resolveTeamName(
  modality: RosterDivision['modality'],
  players: readonly { name: string }[],
  name: string | null | undefined,
): string {
  if (modality === 'DUO') return players.map((p) => p.name.trim()).join(' / ');
  const trimmed = name?.trim();
  if (!trimmed) throw new DomainError(ErrorCode.TEAM_NAME_REQUIRED);
  return trimmed;
}
