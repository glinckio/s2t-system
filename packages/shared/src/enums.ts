import { z } from 'zod';

export const TournamentStatus = z.enum([
  'DRAFT',
  'REGISTRATION_OPEN',
  'REGISTRATION_CLOSED',
  'IN_PROGRESS',
  'FINISHED',
]);
export type TournamentStatus = z.infer<typeof TournamentStatus>;

export const Modality = z.enum(['DUO', 'QUARTET']);
export type Modality = z.infer<typeof Modality>;

export const Category = z.enum(['FEMALE', 'MALE', 'MIXED']);
export type Category = z.infer<typeof Category>;

export const Gender = z.enum(['FEMALE', 'MALE']);
export type Gender = z.infer<typeof Gender>;

export const TeamRegistrationStatus = z.enum(['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED']);
export type TeamRegistrationStatus = z.infer<typeof TeamRegistrationStatus>;

export const MatchStatus = z.enum(['SCHEDULED', 'IN_PROGRESS', 'FINISHED', 'WALKOVER']);
export type MatchStatus = z.infer<typeof MatchStatus>;

export const UserRole = z.enum(['ADMIN', 'SCOREKEEPER']);
export type UserRole = z.infer<typeof UserRole>;

/** KNOCKOUT = single-elimination bracket or the winners bracket of a double elimination. */
export const MatchStage = z.enum(['GROUP', 'KNOCKOUT', 'LOSERS', 'GRAND_FINAL']);
export type MatchStage = z.infer<typeof MatchStage>;

export const RegistrationSource = z.enum(['PUBLIC_FORM', 'ADMIN']);
export type RegistrationSource = z.infer<typeof RegistrationSource>;
