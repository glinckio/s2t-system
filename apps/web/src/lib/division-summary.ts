import { bracketSizeFor } from '@s2t/domain';
import type { CompetitionFormat, DivisionRules } from '@s2t/shared';
import { messages } from '@/messages/pt-BR';
import { roundLabel } from './format';

const d = messages.admin.divisions;
const t = d.summaryLive;

export interface FormatInput {
  format: CompetitionFormat;
  groupCount: number;
  /** Total teams that reach the bracket (groups + elimination only). */
  qualifiers: number;
  /** Confirmed teams, when known (editing). Otherwise an example is shown. */
  teams?: number;
}

const roundRobinMatches = (n: number) => (n * (n - 1)) / 2;

/** Group sizes when `teams` are split as evenly as possible into `groups`. */
function groupSizes(teams: number, groups: number): number[] {
  const base = Math.floor(teams / groups);
  const extra = teams % groups;
  return Array.from({ length: groups }, (_, i) => base + (i < extra ? 1 : 0));
}

/**
 * Plain-language description of a division format for the organizer, recalculated as the
 * form changes. Lines starting with "Atenção" are warnings.
 */
export function describeFormat({ format, groupCount, qualifiers, teams }: FormatInput): string[] {
  const known = teams !== undefined && teams > 1;
  const lines: string[] = [];
  const prefix = (line: string) => (known ? line : `${t.example}: ${line}`);

  if (format === 'DOUBLE_ELIMINATION') {
    const n = known ? teams : 8;
    const size = bracketSizeFor(n);
    lines.push(prefix(t.doubleElimination(n, size, roundLabel(size))));
    if (size > n) lines.push(t.byes(size - n, roundLabel(size)));
    lines.push(t.grandFinalNote);
    lines.push(t.totalMatches(2 * n - 2));
    return lines;
  }

  if (format === 'ROUND_ROBIN') {
    const n = known ? teams : 5;
    lines.push(prefix(t.roundRobin(n)));
    lines.push(t.totalMatches(roundRobinMatches(n)));
    return lines;
  }

  if (format === 'SINGLE_ELIMINATION') {
    const n = known ? teams : 8;
    const size = bracketSizeFor(n);
    lines.push(prefix(t.singleElimination(n, size, roundLabel(size))));
    if (size > n) lines.push(t.byes(size - n, roundLabel(size)));
    lines.push(t.totalMatches(n - 1));
    return lines;
  }

  // GROUPS_KNOCKOUT
  if (!Number.isInteger(groupCount) || groupCount < 1) return [];
  const n = known ? teams : Math.max(groupCount * 4, qualifiers);
  const sizes = groupSizes(n, groupCount);
  lines.push(prefix(t.groups(n, groupCount, Math.min(...sizes), Math.max(...sizes))));

  if (!Number.isInteger(qualifiers) || qualifiers < 2) return lines;
  if (qualifiers > n) {
    lines.push(t.tooManyQualifiers(n));
    return lines;
  }

  const perGroup = Math.floor(qualifiers / groupCount);
  const extra = qualifiers - perGroup * groupCount;
  lines.push(
    extra === 0
      ? t.qualifiersEven(qualifiers, perGroup)
      : t.qualifiersExtra(qualifiers, perGroup, extra, perGroup + 1),
  );
  const size = bracketSizeFor(qualifiers);
  lines.push(t.bracketStart(roundLabel(size), size));
  if (size > qualifiers) lines.push(t.byes(size - qualifiers, roundLabel(size)));

  const groupMatches = sizes.reduce((sum, k) => sum + roundRobinMatches(k), 0);
  lines.push(t.totalMatches(groupMatches + qualifiers - 1));

  if (qualifiers >= n) lines.push(t.everyoneAdvances);
  else if (qualifiers < groupCount) lines.push(t.notEveryWinner(groupCount));
  return lines;
}

/** Short description of saved rules, e.g. ["Fase de grupos + eliminatória · 3 grupos · passam 8", "Grupos: 1 set · Eliminatória: Melhor de 3 sets"]. */
export function rulesSummary(rules: DivisionRules): string[] {
  const head = [d.formats[rules.format]];
  if (rules.format === 'GROUPS_KNOCKOUT' && rules.groupStage) {
    head.push(
      d.rulesSummary.groups(rules.groupStage.groupCount),
      d.rulesSummary.qualifiers(rules.groupStage.qualifiers),
    );
  }
  const phases: string[] = [];
  if (rules.format === 'GROUPS_KNOCKOUT' || rules.format === 'ROUND_ROBIN') {
    phases.push(`${messages.competition.groupStage}: ${d.bestOf[rules.groupMatchRules.bestOf]}`);
  }
  if (rules.format !== 'ROUND_ROBIN' && rules.knockoutMatchRules) {
    phases.push(`${messages.competition.knockout}: ${d.bestOf[rules.knockoutMatchRules.bestOf]}`);
  }
  return [head.join(' · '), phases.join(' · ')].filter(Boolean);
}
