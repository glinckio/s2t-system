import { Prisma } from '../generated/prisma/client.js';
import { conflict, notFound } from './app-exception.js';

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/**
 * Interprets the result of an optimistic `updateMany({ where: { id, version } })`.
 * 0 rows → the entity is gone (404) or someone else changed it first (409 VERSION_CONFLICT).
 */
export async function assertVersionedUpdate(
  count: number,
  exists: () => Promise<{ version: number } | null>,
  resource: string,
): Promise<void> {
  if (count > 0) return;
  const current = await exists();
  if (!current) throw notFound(resource);
  throw conflict('VERSION_CONFLICT', { currentVersion: current.version });
}
