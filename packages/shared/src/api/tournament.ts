import { z } from 'zod';
import { Category, Modality, TournamentStatus } from '../enums.js';
import { DivisionRules } from '../rules.js';
import { TrimmedName, VersionField } from './common.js';
import { PostalCode } from './postal-code.js';

export const Slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'use lowercase letters, numbers and dashes');

/** A moment in time, "2027-01-10T23:59:00.000Z" (offsets accepted). */
const IsoInstant = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

const TournamentFields = z.object({
  name: z.string().trim().min(3).max(120),
  slug: Slug,
  description: z.string().trim().max(5000).nullish(),
  /** Venue name or reference ("Praia Brava, Posto 4"). */
  location: z.string().trim().max(200).nullish(),
  /** Required: the venue must be exact (map link, directions). */
  postalCode: PostalCode,
  addressStreet: z.string().trim().max(200).nullish(),
  addressNumber: z.string().trim().max(20).nullish(),
  addressDistrict: z.string().trim().max(120).nullish(),
  addressCity: z.string().trim().max(120).nullish(),
  addressState: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'use the two-letter state code')
    .nullish(),
  /** Day of the tournament, "YYYY-MM-DD" (stored as a calendar date, no time zone). */
  date: z.iso
    .date()
    .transform((day) => new Date(`${day}T00:00:00.000Z`))
    .nullish(),
  registrationInstructions: z.string().trim().max(2000).nullish(),
  /** Last moment to register through the public form (ISO instant). Null = no deadline. */
  registrationDeadline: IsoInstant.nullish(),
  /** Last moment to pay the entry fee (ISO instant). Informational. */
  paymentDeadline: IsoInstant.nullish(),
  /** Rulebook PDF uploaded through /uploads/presign-document. */
  rulebookUrl: z.url().nullish(),
  /** Local time of the first match ("08:00"): base for the projected schedule. */
  firstMatchTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'use HH:MM')
    .optional(),
});

export const CreateTournamentRequest = TournamentFields;
export type CreateTournamentRequest = z.infer<typeof CreateTournamentRequest>;

export const UpdateTournamentRequest = TournamentFields.partial().extend(VersionField.shape);
export type UpdateTournamentRequest = z.infer<typeof UpdateTournamentRequest>;

export const ChangeTournamentStatusRequest = VersionField.extend({ status: TournamentStatus });
export type ChangeTournamentStatusRequest = z.infer<typeof ChangeTournamentStatusRequest>;

/** Courts the division plays on (each court keeps its own order of divisions). */
const CourtIds = z.array(z.uuid()).max(64);

/** Registration fee per team (per pair in DUO), in cents. Null = not announced. */
const EntryFeeCents = z.number().int().min(0).max(10_000_000);

export const CreateDivisionRequest = z.object({
  modality: Modality,
  category: Category,
  rules: DivisionRules,
  /** Banner photo shown in the home carousel (required). */
  bannerUrl: z.url(),
  entryFeeCents: EntryFeeCents.nullish(),
  sortOrder: z.number().int().min(0).default(0),
  courtIds: CourtIds.default([]),
});
export type CreateDivisionRequest = z.infer<typeof CreateDivisionRequest>;

export const UpdateDivisionRequest = VersionField.extend({
  rules: DivisionRules.optional(),
  bannerUrl: z.url().optional(),
  entryFeeCents: EntryFeeCents.nullable().optional(),
  sortOrder: z.number().int().min(0).optional(),
  drawOrder: z.array(z.uuid()).optional(),
  courtIds: CourtIds.optional(),
});
export type UpdateDivisionRequest = z.infer<typeof UpdateDivisionRequest>;

export const CourtRequest = z.object({
  name: TrimmedName,
  sortOrder: z.number().int().min(0).default(0),
  scorekeeperId: z.uuid().nullish(),
});
export type CourtRequest = z.infer<typeof CourtRequest>;

/** Order in which a court plays its divisions (same set of divisions, new order). */
export const CourtDivisionsOrderRequest = z.object({
  divisionIds: z.array(z.uuid()).max(64),
});
export type CourtDivisionsOrderRequest = z.infer<typeof CourtDivisionsOrderRequest>;

export const SetFeaturedTournamentRequest = z.object({ tournamentId: z.uuid().nullable() });
export type SetFeaturedTournamentRequest = z.infer<typeof SetFeaturedTournamentRequest>;
