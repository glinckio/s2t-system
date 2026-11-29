import { describe, expect, it } from 'vitest';
import { destinationFor } from './auth-redirect';

describe('destinationFor', () => {
  it('sends each role to its home by default', () => {
    expect(destinationFor('ADMIN', null)).toBe('/admin');
    expect(destinationFor('SCOREKEEPER', null)).toBe('/scorekeeper');
  });

  it('honours next inside the allowed areas', () => {
    expect(destinationFor('ADMIN', '/admin/users')).toBe('/admin/users');
    expect(destinationFor('ADMIN', '/scorekeeper/matches/1')).toBe('/scorekeeper/matches/1');
    expect(destinationFor('SCOREKEEPER', '/scorekeeper/matches/1')).toBe('/scorekeeper/matches/1');
  });

  it('never sends a scorekeeper to the admin panel', () => {
    expect(destinationFor('SCOREKEEPER', '/admin/users')).toBe('/scorekeeper');
  });

  it('rejects open redirects and look-alike paths', () => {
    expect(destinationFor('ADMIN', '//evil.example')).toBe('/admin');
    expect(destinationFor('ADMIN', 'https://evil.example/admin')).toBe('/admin');
    expect(destinationFor('ADMIN', '/administrator')).toBe('/admin');
    expect(destinationFor('ADMIN', '/admin\\evil')).toBe('/admin');
  });
});
