import {
  DivisionRules,
  type MatchRules,
  type MatchStage,
  type TournamentStatus,
} from '@s2t/shared';
import { notFound, unprocessable } from '../common/app-exception.js';
import type { Prisma } from '../generated/prisma/client.js';

export type Db = Prisma.TransactionClient;

export interface DivisionContext {
  id: string;
  tournamentId: string;
  tournamentStatus: TournamentStatus;
  rules: DivisionRules;
  drawOrder: string[];
}

export async function loadDivisionContext(db: Db, divisionId: string): Promise<DivisionContext> {
  const division = await db.division.findUnique({
    where: { id: divisionId },
    select: {
      id: true,
      tournamentId: true,
      rules: true,
      drawOrder: true,
      tournament: { select: { status: true } },
    },
  });
  if (!division) throw notFound('division');
  return {
    id: division.id,
    tournamentId: division.tournamentId,
    tournamentStatus: division.tournament.status,
    rules: DivisionRules.parse(division.rules),
    drawOrder: division.drawOrder,
  };
}

/** Scoring rules for a match stage. */
export function rulesForStage(rules: DivisionRules, stage: MatchStage): MatchRules {
  if (stage === 'GROUP') return rules.groupMatchRules;
  if (!rules.knockoutMatchRules) throw unprocessable('KNOCKOUT_NOT_CONFIGURED');
  return rules.knockoutMatchRules;
}
