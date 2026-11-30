import { messages } from '@/messages/pt-BR';
import { roundLabel } from './format';

const t = messages.admin.divisions.summaryLive;

export interface FormatInput {
  groupCount: number;
  qualifiersPerGroup: number;
  /** Confirmed teams, when known (editing). Otherwise an example is shown. */
  teams?: number;
}

/** Smallest power of two ≥ n (bracket size). */
function bracketSize(n: number): number {
  let size = 2;
  while (size < n) size *= 2;
  return size;
}

/**
 * Plain-language description of a division format for the organizer, e.g.
 * ["8 times → 2 grupos de 4", "Os 2 melhores de cada grupo avançam: 4 times na Semifinal"].
 */
export function describeFormat({ groupCount, qualifiersPerGroup, teams }: FormatInput): string[] {
  if (!Number.isInteger(groupCount) || groupCount < 1) return [];
  const lines: string[] = [];

  const sampleTeams = teams && teams > 0 ? teams : groupCount * 4;
  const min = Math.floor(sampleTeams / groupCount);
  const max = Math.ceil(sampleTeams / groupCount);
  lines.push(
    teams && teams > 0
      ? t.groupsWithTeams(sampleTeams, groupCount, min, max)
      : t.groupsExample(sampleTeams, groupCount, min),
  );

  if (!qualifiersPerGroup) {
    lines.push(groupCount === 1 ? t.noKnockoutSingle : t.noKnockoutMany(groupCount));
    return lines;
  }

  const total = groupCount * qualifiersPerGroup;
  if (total < 2) {
    lines.push(t.tooFew);
    return lines;
  }
  const size = bracketSize(total);
  const byes = size - total;
  lines.push(t.knockout(qualifiersPerGroup, total, roundLabel(size)));
  if (byes > 0) lines.push(t.byes(byes, roundLabel(size)));
  if (qualifiersPerGroup >= min) lines.push(t.everyoneAdvances);
  return lines;
}
