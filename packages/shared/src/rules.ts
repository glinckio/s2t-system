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

export const GroupStageConfig = z
  .object({
    groupCount: z.number().int().min(1).max(32),
    /** How many teams per group advance to the knockout phase (0 = no knockout). */
    qualifiersPerGroup: z.number().int().min(0).max(16),
  })
  .strict();
export type GroupStageConfig = z.infer<typeof GroupStageConfig>;

export const DivisionRules = z
  .object({
    /** Max reserve players on a quartet roster. Ignored for duos. */
    maxReserves: z.number().int().min(0).max(10).default(0),
    groupStage: GroupStageConfig,
    groupMatchRules: MatchRules,
    /** Rules for knockout matches; required when qualifiersPerGroup > 0. */
    knockoutMatchRules: MatchRules.optional(),
    /** Expected match duration, used to detect schedule conflicts. */
    estimatedMatchMinutes: z.number().int().min(5).max(240).default(40),
  })
  .strict()
  .refine((r) => r.groupStage.qualifiersPerGroup === 0 || r.knockoutMatchRules !== undefined, {
    message: 'knockoutMatchRules is required when there is a knockout phase',
    path: ['knockoutMatchRules'],
  });
export type DivisionRules = z.infer<typeof DivisionRules>;
