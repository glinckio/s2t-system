import { z } from 'zod';
import { Gender, TeamRegistrationStatus } from '../enums.js';
import { Phone, TrimmedName, VersionField } from './common.js';

export const PlayerInput = z.object({
  name: TrimmedName,
  gender: Gender,
  photoUrl: z.url().nullish(),
});
export type PlayerInput = z.infer<typeof PlayerInput>;

export const ContactInput = z.object({
  name: TrimmedName,
  phone: Phone,
  email: z.email().trim().toLowerCase().nullish(),
});
export type ContactInput = z.infer<typeof ContactInput>;

/** Roster size and composition are validated by the domain against the division. */
const Players = z.array(PlayerInput).min(1).max(20);

export const CreateTeamRequest = z.object({
  /** Quartet only: a duo is named after its two players. */
  name: TrimmedName.nullish(),
  crestUrl: z.url().nullish(),
  seed: z.number().int().min(1).nullish(),
  contact: ContactInput,
  players: Players,
  /** Admin-created teams may already be paid. */
  confirmed: z.boolean().default(false),
});
export type CreateTeamRequest = z.infer<typeof CreateTeamRequest>;

export const UpdateTeamRequest = VersionField.extend({
  /** Quartet only: a duo is named after its two players. */
  name: TrimmedName.nullish(),
  crestUrl: z.url().nullish(),
  seed: z.number().int().min(1).nullish(),
  contact: ContactInput.optional(),
  players: Players.optional(),
});
export type UpdateTeamRequest = z.infer<typeof UpdateTeamRequest>;

export const ChangeTeamStatusRequest = VersionField.extend({ status: TeamRegistrationStatus });
export type ChangeTeamStatusRequest = z.infer<typeof ChangeTeamStatusRequest>;

export const ListTeamsQuery = z.object({ status: TeamRegistrationStatus.optional() });
export type ListTeamsQuery = z.infer<typeof ListTeamsQuery>;

/** Public registration form payload. */
export const PublicRegistrationRequest = z.object({
  divisionId: z.uuid(),
  /** Quartet only: a duo is named after its two players. */
  teamName: TrimmedName.nullish(),
  crestUrl: z.url().nullish(),
  players: Players,
  contact: ContactInput,
  /** LGPD consent checkbox — must be true. */
  consent: z.literal(true),
  /** Registration terms (incl. parental consent for athletes under 18) — must be true. */
  termsAccepted: z.literal(true),
  /** Cloudflare Turnstile token (required when the server has a secret configured). */
  captchaToken: z.string().max(4096).optional(),
  /** Honeypot: hidden field that must stay empty. */
  website: z.string().max(0).optional(),
});
export type PublicRegistrationRequest = z.infer<typeof PublicRegistrationRequest>;
