import type { UseFormRegisterReturn } from 'react-hook-form';

/**
 * Brazilian phone mask while typing: "(48) 9999-0000" (landline, 10 digits) or
 * "(48) 99999-0000" (mobile, 11 digits). Drops a leading country code 55 and anything
 * past 11 digits. Partial input is formatted as far as it goes.
 */
export function formatPhone(value: string): string {
  let digits = value.replace(/\D/g, '');
  if (digits.length > 11 && digits.startsWith('55')) digits = digits.slice(2);
  digits = digits.slice(0, 11);

  const ddd = digits.slice(0, 2);
  const rest = digits.slice(2);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${ddd}`;
  if (rest.length <= 4) return `(${ddd}) ${rest}`;
  const split = rest.length === 9 ? 5 : 4;
  return `(${ddd}) ${rest.slice(0, split)}-${rest.slice(split)}`;
}

/** Wraps a react-hook-form `register()` result so the field is masked as the user types. */
export function withPhoneMask<T extends string>(
  field: UseFormRegisterReturn<T>,
): UseFormRegisterReturn<T> {
  return {
    ...field,
    onChange: (event) => {
      const input = event.target as HTMLInputElement;
      input.value = formatPhone(input.value);
      return field.onChange(event);
    },
  };
}
