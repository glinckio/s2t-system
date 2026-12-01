import { ErrorCode } from '@s2t/shared';
import { DomainError } from '../errors/domain-error.js';

/** A player of a confirmed team, as registered (one row per team they play in). */
export interface PoolPlayer {
  id: string;
  name: string;
}

/** One ticket in the prize draw: a person, no matter how many divisions they play. */
export interface PoolEntry {
  /** Normalized name: the identity used to merge registrations of the same person. */
  key: string;
  /** First registration found for this person (id + name as typed). */
  playerId: string;
  name: string;
}

/**
 * Identity of a person across registrations. Players are created per team and there is
 * no document number, so the same athlete in two divisions is matched by name, ignoring
 * case, accents and extra spaces ("José  Silva" = "jose silva").
 */
export function personKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds the prize pot: every distinct person once, in input order.
 * `excludeKeys` removes people who already won (one prize per person).
 */
export function buildPrizePool(
  players: readonly PoolPlayer[],
  excludeKeys: Iterable<string> = [],
): PoolEntry[] {
  const excluded = new Set(excludeKeys);
  const seen = new Set<string>();
  const pool: PoolEntry[] = [];
  for (const player of players) {
    const key = personKey(player.name);
    if (!key || seen.has(key) || excluded.has(key)) continue;
    seen.add(key);
    pool.push({ key, playerId: player.id, name: player.name.trim() });
  }
  return pool;
}

/**
 * Picks the winner. `randomIndex(n)` must return an integer in [0, n) — the API passes
 * a cryptographic source, tests pass a fixed one.
 */
export function drawPrizeWinner(
  pool: readonly PoolEntry[],
  randomIndex: (size: number) => number,
): PoolEntry {
  if (pool.length === 0) throw new DomainError(ErrorCode.PRIZE_POOL_EMPTY);
  const index = randomIndex(pool.length);
  const winner = Number.isInteger(index) ? pool[index] : undefined;
  if (!winner) throw new RangeError(`random index ${index} out of [0, ${pool.length})`);
  return winner;
}
