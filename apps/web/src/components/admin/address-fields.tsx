'use client';

import type { PostalCodeLookupResponse } from '@s2t/shared';
import { CheckIcon, Loader2Icon } from 'lucide-react';
import { useRef, useState } from 'react';
import type { FieldErrors, UseFormReturn } from 'react-hook-form';
import { Field } from '@/components/admin/field';
import { Input } from '@/components/ui/input';
import { api, ApiError } from '@/lib/api';
import { formatPostalCode } from '@/lib/postal-code';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.tournaments.fields;

/** Form values every tournament form shares for the venue address. */
export interface AddressValues {
  postalCode: string;
  addressStreet: string;
  addressNumber: string;
  addressDistrict: string;
  addressCity: string;
  addressState: string;
}

type Lookup = 'idle' | 'searching' | 'found' | 'notFound' | 'failed';

/**
 * CEP (required) + address. Typing the 8th digit looks the CEP up on the API and fills
 * street, district, city and state; every field stays editable (and the form still saves
 * when the lookup service is down).
 */
export function AddressFields<T extends AddressValues>({
  form,
  idPrefix,
}: {
  form: UseFormReturn<T>;
  idPrefix: string;
}) {
  // The generic form is narrowed to the address part (react-hook-form paths are typed per form).
  const f = form as unknown as UseFormReturn<AddressValues>;
  const errors = f.formState.errors as FieldErrors<AddressValues>;
  const [lookup, setLookup] = useState<Lookup>('idle');
  const last = useRef<string | null>(null);

  async function search(digits: string) {
    if (digits === last.current) return;
    last.current = digits;
    setLookup('searching');
    try {
      const found = await api.get<PostalCodeLookupResponse>(`/postal-codes/${digits}`);
      if (last.current !== digits) return;
      const fill = { shouldDirty: true, shouldValidate: true } as const;
      f.setValue('addressStreet', found.street, fill);
      f.setValue('addressDistrict', found.district, fill);
      f.setValue('addressCity', found.city, fill);
      f.setValue('addressState', found.state, fill);
      setLookup('found');
    } catch (error) {
      if (last.current !== digits) return;
      setLookup(error instanceof ApiError && error.status === 404 ? 'notFound' : 'failed');
    }
  }

  const postalCode = f.register('postalCode');
  function onPostalCodeChange(event: React.ChangeEvent<HTMLInputElement>) {
    event.target.value = formatPostalCode(event.target.value);
    void postalCode.onChange(event);
    const digits = event.target.value.replace(/\D/g, '');
    if (digits.length === 8) void search(digits);
    else {
      last.current = null;
      setLookup('idle');
    }
  }

  const hint =
    lookup === 'searching'
      ? t.postalCodeSearching
      : lookup === 'found'
        ? t.postalCodeFound
        : lookup === 'notFound'
          ? t.postalCodeNotFound
          : lookup === 'failed'
            ? t.postalCodeUnavailable
            : t.postalCodeHint;

  return (
    <div className="grid gap-4 sm:grid-cols-6">
      <Field
        id={`${idPrefix}-cep`}
        label={t.postalCode}
        hint={hint}
        error={errors.postalCode?.message}
        className="sm:col-span-2"
      >
        <div className="relative">
          <Input
            id={`${idPrefix}-cep`}
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="00000-000"
            aria-invalid={Boolean(errors.postalCode)}
            {...postalCode}
            onChange={onPostalCodeChange}
          />
          <span className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center [&_svg]:size-4">
            {lookup === 'searching' && <Loader2Icon className="animate-spin" aria-hidden />}
            {lookup === 'found' && <CheckIcon className="text-success-ink" aria-hidden />}
          </span>
        </div>
      </Field>
      <Field id={`${idPrefix}-street`} label={t.addressStreet} className="sm:col-span-3">
        <Input id={`${idPrefix}-street`} {...f.register('addressStreet')} />
      </Field>
      <Field id={`${idPrefix}-number`} label={t.addressNumber} className="sm:col-span-1">
        <Input id={`${idPrefix}-number`} {...f.register('addressNumber')} />
      </Field>
      <Field id={`${idPrefix}-district`} label={t.addressDistrict} className="sm:col-span-2">
        <Input id={`${idPrefix}-district`} {...f.register('addressDistrict')} />
      </Field>
      <Field id={`${idPrefix}-city`} label={t.addressCity} className="sm:col-span-3">
        <Input id={`${idPrefix}-city`} {...f.register('addressCity')} />
      </Field>
      <Field
        id={`${idPrefix}-state`}
        label={t.addressState}
        error={errors.addressState?.message}
        className="sm:col-span-1"
      >
        <Input
          id={`${idPrefix}-state`}
          maxLength={2}
          className="uppercase"
          {...f.register('addressState')}
        />
      </Field>
    </div>
  );
}
