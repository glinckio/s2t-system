import { describe, expect, it } from 'vitest';
import { formatPhone } from './phone';

describe('formatPhone', () => {
  it('formats a mobile number (11 digits)', () => {
    expect(formatPhone('48999990000')).toBe('(48) 99999-0000');
  });

  it('formats a landline (10 digits)', () => {
    expect(formatPhone('4833330000')).toBe('(48) 3333-0000');
  });

  it('formats partial input as the user types', () => {
    expect(formatPhone('')).toBe('');
    expect(formatPhone('4')).toBe('(4');
    expect(formatPhone('48')).toBe('(48');
    expect(formatPhone('489')).toBe('(48) 9');
    expect(formatPhone('489999')).toBe('(48) 9999');
    expect(formatPhone('4899999')).toBe('(48) 9999-9');
  });

  it('keeps reformatting already masked or pasted values', () => {
    expect(formatPhone('(48) 99999-0000')).toBe('(48) 99999-0000');
    expect(formatPhone('48 9 9999 0000')).toBe('(48) 99999-0000');
    expect(formatPhone('(48) 9999-00000')).toBe('(48) 99990-0000');
  });

  it('drops the country code and extra digits', () => {
    expect(formatPhone('+55 48 99999-0000')).toBe('(48) 99999-0000');
    expect(formatPhone('489999900001234')).toBe('(48) 99999-0000');
  });
});
