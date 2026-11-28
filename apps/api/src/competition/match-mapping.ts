import type { SetScore, Side, StandingsMatch } from '@s2t/domain';
import { SetScoreSchema } from '@s2t/shared';
import { z } from 'zod';
import type { MatchStatus } from '../generated/prisma/client.js';

const SetsSchema = z.array(SetScoreSchema);

export function parseSets(value: unknown): SetScore[] {
  return SetsSchema.parse(value);
}

export interface MatchLike {
  status: MatchStatus;
  teamAId: string | null;
  teamBId: string | null;
  winnerId: string | null;
  sets: unknown;
}

export const isClosed = (status: MatchStatus) => status === 'FINISHED' || status === 'WALKOVER';

/** Converts a closed match with both teams into the domain standings input. */
export function toStandingsMatch(match: MatchLike): StandingsMatch | null {
  if (!isClosed(match.status) || !match.teamAId || !match.teamBId || !match.winnerId) return null;
  const winner: Side = match.winnerId === match.teamAId ? 'A' : 'B';
  return {
    teamAId: match.teamAId,
    teamBId: match.teamBId,
    sets: parseSets(match.sets),
    winner,
  };
}
