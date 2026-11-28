import { execSync } from 'node:child_process';
import pg from 'pg';

/** Creates the test database if needed and applies all migrations. */
export default async function globalSetup(): Promise<void> {
  const url = new URL(process.env['DATABASE_URL']!);
  const dbName = url.pathname.slice(1);
  if (!dbName.endsWith('_test')) throw new Error(`Refusing to run e2e on non-test DB "${dbName}"`);

  const admin = new URL(url);
  admin.pathname = '/postgres';
  admin.search = '';
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (exists.rowCount === 0) await client.query(`CREATE DATABASE "${dbName}"`);
  } finally {
    await client.end();
  }

  execSync('pnpm exec prisma migrate deploy', { stdio: 'inherit', env: process.env });
}
