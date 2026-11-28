import { z } from 'zod';
import type { ErrorCode } from '../errors.js';

export const Uuid = z.uuid();

/** Optimistic concurrency token sent back on every update. */
export const VersionField = z.object({ version: z.number().int().positive() });

export const TrimmedName = z.string().trim().min(1).max(80);

/** Brazilian phone, loose: digits, spaces, parentheses, dash, plus. 10-11 digits. */
export const Phone = z
  .string()
  .trim()
  .regex(/^[\d\s()+-]+$/)
  .refine((v) => {
    const digits = v.replace(/\D/g, '').replace(/^55/, '');
    return digits.length >= 10 && digits.length <= 11;
  }, 'invalid phone');

/** Error body returned by the API for every non-2xx response. */
export interface ApiError {
  statusCode: number;
  code: ErrorCode;
  message: string;
  details?: unknown;
}
