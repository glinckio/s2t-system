import { describe, expect, it } from 'vitest';
import { addressBody, formatPostalCode, venueAddress, venueLabel } from './postal-code';

describe('formatPostalCode', () => {
  it('masks as the user types', () => {
    expect(formatPostalCode('')).toBe('');
    expect(formatPostalCode('88302')).toBe('88302');
    expect(formatPostalCode('883020')).toBe('88302-0');
    expect(formatPostalCode('88302000')).toBe('88302-000');
  });

  it('drops anything that is not a digit and extra digits', () => {
    expect(formatPostalCode('88.302-000')).toBe('88302-000');
    expect(formatPostalCode('883020001')).toBe('88302-000');
  });
});

describe('addressBody', () => {
  it('sends digits only, upper-case state and null for empty fields', () => {
    expect(
      addressBody({
        postalCode: '88302-000',
        addressStreet: 'Rua Brusque',
        addressNumber: '',
        addressDistrict: 'Centro',
        addressCity: 'Itajaí',
        addressState: 'sc',
      }),
    ).toEqual({
      postalCode: '88302000',
      addressStreet: 'Rua Brusque',
      addressNumber: null,
      addressDistrict: 'Centro',
      addressCity: 'Itajaí',
      addressState: 'SC',
    });
  });
});

describe('venue', () => {
  const full = {
    location: 'Praia Brava, Posto 4',
    postalCode: '88302000',
    addressStreet: 'Rua Brusque',
    addressNumber: '10',
    addressDistrict: 'Centro',
    addressCity: 'Itajaí',
    addressState: 'SC',
  };

  it('builds the full address for the map', () => {
    expect(venueAddress(full)).toBe(
      'Praia Brava, Posto 4, Rua Brusque 10, Centro, Itajaí - SC, 88302-000',
    );
  });

  it('falls back to the free-text location of older tournaments', () => {
    expect(venueAddress({ location: 'Praia Central' })).toBe('Praia Central');
    expect(venueAddress({ location: null })).toBeNull();
  });

  it('labels the place by name, else by city', () => {
    expect(venueLabel(full)).toBe('Praia Brava, Posto 4');
    expect(venueLabel({ ...full, location: null })).toBe('Itajaí - SC');
  });
});
