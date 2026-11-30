import { z } from 'zod';
import { Category, Modality, TournamentStatus } from '../enums.js';
import { DivisionRules } from '../rules.js';
import { TrimmedName, VersionField } from './common.js';

export const Slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'use lowercase letters, numbers and dashes');

const TournamentFields = z.object({
  name: z.string().trim().min(3).max(120),
  slug: Slug,
  description: z.string().trim().max(5000).nullish(),
  location: z.string().trim().max(200).nullish(),
  /** Day of the tournament, "YYYY-MM-DD" (stored as a calendar date, no time zone). */
  date: z.iso
    .date()
    .transform((day) => new Date(`${day}T00:00:00.000Z`))
    .nullish(),
  bannerUrl: z.url().nullish(),
  registrationInstructions: z.string().trim().max(2000).nullish(),
});

export const CreateTournamentRequest = TournamentFields;
export type CreateTournamentRequest = z.infer<typeof CreateTournamentRequest>;

export const UpdateTournamentRequest = TournamentFields.partial().extend(VersionField.shape);
export type UpdateTournamentRequest = z.infer<typeof UpdateTournamentRequest>;

export const ChangeTournamentStatusRequest = VersionField.extend({ status: TournamentStatus });
export type ChangeTournamentStatusRequest = z.infer<typeof ChangeTournamentStatusRequest>;

export const CreateDivisionRequest = z.object({
  modality: Modality,
  category: Category,
  rules: DivisionRules,
  sortOrder: z.number().int().min(0).default(0),
});
export type CreateDivisionRequest = z.infer<typeof CreateDivisionRequest>;

export const UpdateDivisionRequest = VersionField.extend({
  rules: DivisionRules.optional(),
  sortOrder: z.number().int().min(0).optional(),
  drawOrder: z.array(z.uuid()).optional(),
});
export type UpdateDivisionRequest = z.infer<typeof UpdateDivisionRequest>;

export const CourtRequest = z.object({
  name: TrimmedName,
  sortOrder: z.number().int().min(0).default(0),
  scorekeeperId: z.uuid().nullish(),
});
export type CourtRequest = z.infer<typeof CourtRequest>;

export const SetFeaturedTournamentRequest = z.object({ tournamentId: z.uuid().nullable() });
export type SetFeaturedTournamentRequest = z.infer<typeof SetFeaturedTournamentRequest>;
