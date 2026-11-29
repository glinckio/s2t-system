// Recreates the browser e2e database from scratch (migrations + seed users), then exits.
// Runs as the first part of the API webServer command, with the e2e env already set.
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL);
const dbName = url.pathname.slice(1);
if (!dbName.endsWith('_e2e')) throw new Error(`Refusing to reset non-e2e database "${dbName}"`);

const admin = new URL(url);
admin.pathname = '/postgres';
admin.search = '';
const client = new pg.Client({ connectionString: admin.toString() });
await client.connect();
try {
  await client.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
  await client.query(`CREATE DATABASE "${dbName}"`);
} finally {
  await client.end();
}

const cwd = fileURLToPath(new URL('../../api/', import.meta.url));
execSync('pnpm exec prisma migrate deploy', { cwd, stdio: 'inherit', env: process.env });
execSync('pnpm exec prisma db seed', { cwd, stdio: 'inherit', env: process.env });
