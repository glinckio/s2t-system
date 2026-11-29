import type { UserRole } from '@s2t/shared';

const HOME: Record<UserRole, string> = { ADMIN: '/admin', SCOREKEEPER: '/scorekeeper' };
const ALLOWED: Record<UserRole, string[]> = {
  ADMIN: ['/admin', '/scorekeeper'],
  SCOREKEEPER: ['/scorekeeper'],
};

/**
 * Where to go after login. Only our own areas are accepted (no open redirect), and a
 * scorekeeper is never sent to the admin panel.
 */
export function destinationFor(role: UserRole, next: string | null): string {
  const home = HOME[role];
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return home;
  const inArea = ALLOWED[role].some(
    (prefix) => next === prefix || next.startsWith(`${prefix}/`) || next.startsWith(`${prefix}?`),
  );
  return inArea ? next : home;
}
