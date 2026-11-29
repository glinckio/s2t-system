import type {
  Category,
  DivisionRules,
  LiveMatch,
  MatchRules,
  Modality,
  TournamentStatus,
} from '@s2t/shared';
import type { ServerMatch } from './queue';

export interface ScorekeeperTeam {
  id: string;
  name: string;
  crestUrl: string | null;
  players: { player: { id: string; name: string; photoUrl: string | null } }[];
}

/** GET /scorekeeper/matches/:id */
export interface ScorekeeperMatch extends LiveMatch {
  rallyCount: number;
  court: { id: string; name: string; scorekeeperId: string | null } | null;
  teamA: ScorekeeperTeam | null;
  teamB: ScorekeeperTeam | null;
  division: {
    modality: Modality;
    category: Category;
    rules: DivisionRules;
    tournament: { id: string; name: string; status: TournamentStatus };
  };
}

/** GET /scorekeeper/matches (list item) */
export interface ScorekeeperListItem extends LiveMatch {
  court: { id: string; name: string } | null;
  teamA: { id: string; name: string } | null;
  teamB: { id: string; name: string } | null;
  division: { modality: Modality; category: Category };
}

/** Response of point/undo/start/unstart. */
export interface MatchMutationResult extends LiveMatch {
  rallyCount: number;
}

export const toServerMatch = (m: {
  version: number;
  status: LiveMatch['status'];
  sets: LiveMatch['sets'];
  rallyCount: number;
}): ServerMatch => ({
  version: m.version,
  status: m.status,
  sets: m.sets,
  rallyCount: m.rallyCount,
});

export function rulesFor(match: Pick<ScorekeeperMatch, 'stage' | 'division'>): MatchRules {
  const rules = match.division.rules;
  return match.stage === 'KNOCKOUT' && rules.knockoutMatchRules
    ? rules.knockoutMatchRules
    : rules.groupMatchRules;
}
