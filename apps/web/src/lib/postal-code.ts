import { z } from 'zod';
import { messages } from '@/messages/pt-BR';

/** "88302000" / "88302-0" → "88302-000" while typing (max 8 digits). */
export function formatPostalCode(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

/** Address part of the tournament forms (CEP required: the venue must be exact). */
export const AddressSchema = z.object({
  postalCode: z
    .string()
    .refine(
      (v) => v.replace(/\D/g, '').length === 8,
      messages.admin.tournaments.fields.postalCodeInvalid,
    ),
  addressStreet: z.string().trim().max(200),
  addressNumber: z.string().trim().max(20),
  addressDistrict: z.string().trim().max(120),
  addressCity: z.string().trim().max(120),
  addressState: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || /^[a-z]{2}$/i.test(v),
      messages.admin.tournaments.fields.addressStateInvalid,
    ),
});

/** Form values → API body (empty optional fields become null). */
export function addressBody(v: z.infer<typeof AddressSchema>) {
  return {
    postalCode: v.postalCode.replace(/\D/g, ''),
    addressStreet: v.addressStreet || null,
    addressNumber: v.addressNumber || null,
    addressDistrict: v.addressDistrict || null,
    addressCity: v.addressCity || null,
    addressState: v.addressState ? v.addressState.toUpperCase() : null,
  };
}

/** API tournament → form values. */
export function addressValues(t: {
  postalCode: string | null;
  addressStreet: string | null;
  addressNumber: string | null;
  addressDistrict: string | null;
  addressCity: string | null;
  addressState: string | null;
}) {
  return {
    postalCode: t.postalCode ? formatPostalCode(t.postalCode) : '',
    addressStreet: t.addressStreet ?? '',
    addressNumber: t.addressNumber ?? '',
    addressDistrict: t.addressDistrict ?? '',
    addressCity: t.addressCity ?? '',
    addressState: t.addressState ?? '',
  };
}

interface Venue {
  location: string | null;
  postalCode?: string | null;
  addressStreet?: string | null;
  addressNumber?: string | null;
  addressDistrict?: string | null;
  addressCity?: string | null;
  addressState?: string | null;
}

/**
 * Venue address for the map search: "Rua X 10, Centro, Itajaí - SC, 88302-000". The
 * venue name stays out (Google Maps misreads it), except for older tournaments that only
 * have the free-text location.
 */
export function venueAddress(v: Venue): string | null {
  const street = [v.addressStreet, v.addressNumber].filter(Boolean).join(' ');
  const city = [v.addressCity, v.addressState].filter(Boolean).join(' - ');
  const parts = [
    street,
    v.addressDistrict,
    city,
    v.postalCode && formatPostalCode(v.postalCode),
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  return v.location || null;
}

/** Short place line for the public pages: venue name, else "Itajaí - SC". */
export function venueLabel(v: Venue): string | null {
  return v.location || [v.addressCity, v.addressState].filter(Boolean).join(' - ') || null;
}
