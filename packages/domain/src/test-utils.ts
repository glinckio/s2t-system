import { expect } from 'vitest';
import { DomainError } from './errors/domain-error.js';

/** Asserts `fn` throws a DomainError with `code` and returns it for further checks. */
export function expectDomainError(fn: () => unknown, code: string): DomainError {
  let caught: unknown;
  try {
    fn();
  } catch (error) {
    caught = error;
  }
  expect(caught, `expected DomainError ${code}`).toBeInstanceOf(DomainError);
  expect((caught as DomainError).code).toBe(code);
  return caught as DomainError;
}
