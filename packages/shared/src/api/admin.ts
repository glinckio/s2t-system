import { z } from 'zod';
import { UserRole } from '../enums.js';
import { TrimmedName } from './common.js';

/** Account password rule (admin forms and the create-admin CLI). */
export const Password = z.string().min(8).max(200);

export const CreateUserRequest = z.object({
  email: z.email().trim().toLowerCase(),
  name: TrimmedName,
  role: UserRole,
  password: Password,
});
export type CreateUserRequest = z.infer<typeof CreateUserRequest>;

export const UpdateUserRequest = z.object({
  name: TrimmedName.optional(),
  role: UserRole.optional(),
  active: z.boolean().optional(),
  password: Password.optional(),
});
export type UpdateUserRequest = z.infer<typeof UpdateUserRequest>;

export interface UserView {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
}

/** Public display options (home / TV). */
export const DisplaySettings = z.object({
  /** Seconds each division stays on the live carousel. */
  carouselSeconds: z.number().int().min(5).max(120).default(15),
});
export type DisplaySettings = z.infer<typeof DisplaySettings>;
