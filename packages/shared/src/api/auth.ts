import { z } from 'zod';
import { UserRole } from '../enums.js';

export const LoginRequest = z.object({
  email: z.email().trim().toLowerCase(),
  password: z.string().min(1).max(200),
});
export type LoginRequest = z.infer<typeof LoginRequest>;

export const AuthUser = z.object({
  id: z.uuid(),
  email: z.email(),
  name: z.string(),
  role: UserRole,
});
export type AuthUser = z.infer<typeof AuthUser>;
