import { z } from 'zod';

/** Points needed to win a regular set. Business rule: always 21 for now, kept configurable. */
export const DEFAULT_SET_POINTS = 21;
/** Minimum lead to close a set (beach volleyball rule). */
export const MIN_SET_LEAD = 2;

/**
 * Scoring rules for one match. Configured by the admin per division and phase.
 * `bestOf` 1 → single set; 3 → first to 2 sets; 5 → first to 3 sets.
 */
export const MatchRules = z
  .object({
    bestOf: z.union([z.literal(1), z.literal(3), z.literal(5)]),
    setPoints: z.number().int().min(1).max(99).default(DEFAULT_SET_POINTS),
    /** Points of the deciding set (only used when bestOf > 1). */
    tieBreakPoints: z.number().int().min(1).max(99),
  })
  .strict();
export type MatchRules = z.infer<typeof MatchRules>;

/**
 * How a division is played. The admin picks one; the system builds groups and brackets
 * from the confirmed teams when registration closes.
 * - GROUPS_KNOCKOUT: group stage (round robin inside each group), then an overall table
 *   picks the qualifiers (best 1st places, then 2nd, 3rd…) for a single-elimination bracket.
 * - ROUND_ROBIN: everybody plays everybody in one table; the leader is the champion.
 * - SINGLE_ELIMINATION: straight bracket from the start (seeds first, the rest drawn).
 * - DOUBLE_ELIMINATION: winners + losers brackets and a grand final; out after two losses.
 */
export const CompetitionFormat = z.enum([
  'GROUPS_KNOCKOUT',
  'ROUND_ROBIN',
  'SINGLE_ELIMINATION',
  'DOUBLE_ELIMINATION',
]);
export type CompetitionFormat = z.infer<typeof CompetitionFormat>;

/** Formats that can be drawn and played today. */
export const PLAYABLE_FORMATS: readonly CompetitionFormat[] = [
  'GROUPS_KNOCKOUT',
  'ROUND_ROBIN',
  'SINGLE_ELIMINATION',
  'DOUBLE_ELIMINATION',
];

export const GroupStageConfig = z
  .object({
    groupCount: z.number().int().min(1).max(32),
    /** Teams that advance to the bracket in total, taken from the overall table. */
    qualifiers: z.number().int().min(2).max(64),
  })
  .strict();
export type GroupStageConfig = z.infer<typeof GroupStageConfig>;

export const DivisionRules = z
  .object({
    format: CompetitionFormat,
    /** Spots in the division: confirmed (paid) teams can never exceed it. */
    maxTeams: z.number().int().min(2).max(128),
    /** Max reserve players on a quartet roster. Ignored for duos. */
    maxReserves: z.number().int().min(0).max(10).default(0),
    /** Only for GROUPS_KNOCKOUT. */
    groupStage: GroupStageConfig.optional(),
    /** Matches of the group stage / round-robin table. */
    groupMatchRules: MatchRules,
    /** Matches of the bracket (GROUPS_KNOCKOUT and elimination formats). */
    knockoutMatchRules: MatchRules.optional(),
    /** Expected match duration, used to detect schedule conflicts. */
    estimatedMatchMinutes: z.number().int().min(5).max(240).default(40),
  })
  .strict()
  .superRefine((r, ctx) => {
    if (r.groupStage && r.groupStage.qualifiers > r.maxTeams) {
      ctx.addIssue({
        code: 'custom',
        message: 'more qualifiers than spots',
        path: ['groupStage', 'qualifiers'],
      });
    }
    if (r.format === 'GROUPS_KNOCKOUT' && !r.groupStage) {
      ctx.addIssue({
        code: 'custom',
        message: 'groupStage is required for GROUPS_KNOCKOUT',
        path: ['groupStage'],
      });
    }
    if (r.format !== 'ROUND_ROBIN' && !r.knockoutMatchRules) {
      ctx.addIssue({
        code: 'custom',
        message: 'knockoutMatchRules is required when there is a bracket',
        path: ['knockoutMatchRules'],
      });
    }
  });
export type DivisionRules = z.infer<typeof DivisionRules>;

/** True when the format has a group/round-robin phase played with groupMatchRules. */
export const hasGroupStage = (format: CompetitionFormat) =>
  format === 'GROUPS_KNOCKOUT' || format === 'ROUND_ROBIN';

/** True when the format ends in a bracket played with knockoutMatchRules. */
export const hasBracket = (format: CompetitionFormat) => format !== 'ROUND_ROBIN';
