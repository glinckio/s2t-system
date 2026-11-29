import { z } from 'zod';
import { VersionField } from './common.js';

export const SideSchema = z.enum(['A', 'B']);

export const SetScoreSchema = z.object({
  a: z.number().int().min(0).max(99),
  b: z.number().int().min(0).max(99),
});

/** Plain version token for state-changing actions (start, undo, reopen...). */
export const VersionRequest = VersionField;
export type VersionRequest = z.infer<typeof VersionRequest>;

export const ScheduleItem = VersionField.extend({
  matchId: z.uuid(),
  courtId: z.uuid().nullable(),
  scheduledAt: z.coerce.date().nullable(),
});

/** Bulk schedule change, validated and applied atomically (admin grid drag & drop). */
export const ScheduleRequest = z.object({
  items: z
    .array(ScheduleItem)
    .min(1)
    .max(500)
    .refine((items) => new Set(items.map((i) => i.matchId)).size === items.length, {
      message: 'duplicate matchId',
    }),
});
export type ScheduleRequest = z.infer<typeof ScheduleRequest>;

/**
 * `clientActionId` (uuid generated on the device) makes retries safe: the same id is
 * never counted twice.
 */
export const PointRequest = VersionField.extend({
  side: SideSchema,
  clientActionId: z.uuid().optional(),
});
export type PointRequest = z.infer<typeof PointRequest>;

/**
 * `sequence` = number of the rally to remove (the current last one). If it was already
 * removed (retry after a lost response), the request is a no-op.
 */
export const UndoRequest = VersionField.extend({
  sequence: z.number().int().positive().optional(),
});
export type UndoRequest = z.infer<typeof UndoRequest>;

export const WalkoverRequest = VersionField.extend({
  winner: SideSchema,
  reason: z.string().trim().max(500).optional(),
});
export type WalkoverRequest = z.infer<typeof WalkoverRequest>;

/** Admin types the final score (manual entry or correction). */
export const ManualScoreRequest = VersionField.extend({
  sets: z.array(SetScoreSchema).min(1).max(5),
  reason: z.string().trim().max(500).optional(),
});
export type ManualScoreRequest = z.infer<typeof ManualScoreRequest>;

export const ReopenRequest = VersionField.extend({
  reason: z.string().trim().max(500).optional(),
});
export type ReopenRequest = z.infer<typeof ReopenRequest>;
