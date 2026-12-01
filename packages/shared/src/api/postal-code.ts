import { z } from 'zod';

/** Brazilian CEP: accepts "88302-000" or "88302000", always stored as 8 digits. */
export const PostalCode = z
  .string()
  .trim()
  .transform((value) => value.replace(/\D/g, ''))
  .pipe(z.string().regex(/^\d{8}$/, 'CEP must have 8 digits'));
export type PostalCode = z.infer<typeof PostalCode>;

/** Address found for a CEP (GET /api/postal-codes/:code). Empty strings when unknown. */
export interface PostalCodeLookupResponse {
  postalCode: string;
  street: string;
  district: string;
  city: string;
  /** Two-letter state code (UF). */
  state: string;
}
