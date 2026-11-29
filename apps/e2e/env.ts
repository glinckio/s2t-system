import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Browser e2e runs its own API (3334) and web (3100) against a dedicated database
 * (<name>_e2e), so it never touches dev data nor clashes with `pnpm dev`.
 */
export const API_PORT = 3334;
export const WEB_PORT = 3100;
export const API_URL = `http://localhost:${API_PORT}`;
export const WEB_URL = `http://localhost:${WEB_PORT}`;

const apiDir = fileURLToPath(new URL('../api/', import.meta.url));

/** Local dev reads apps/api/.env; CI provides DATABASE_URL directly. */
function apiDotEnv(): Record<string, string> {
  const file = `${apiDir}.env`;
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith('#') && line.includes('='))
      .map((line) => {
        const i = line.indexOf('=');
        return [
          line.slice(0, i).trim(),
          line
            .slice(i + 1)
            .trim()
            .replace(/^"|"$/g, ''),
        ];
      }),
  );
}

const dotEnv = apiDotEnv();
const read = (key: string, fallback?: string): string => {
  const value = process.env[key] ?? dotEnv[key] ?? fallback;
  if (value === undefined) throw new Error(`${key} is required for browser e2e`);
  return value;
};

function e2eDatabaseUrl(url: string): string {
  const parsed = new URL(url);
  const name = parsed.pathname.slice(1).replace(/_(test|e2e)$/, '');
  parsed.pathname = `/${name}_e2e`;
  return parsed.toString();
}

export const SEED_ADMIN = { email: 'admin@e2e.local', password: 'e2e-admin-pass' };
export const SEED_SCOREKEEPER = { email: 'mesa@e2e.local', password: 'e2e-mesa-pass' };

export const apiEnv: Record<string, string> = {
  NODE_ENV: 'test',
  PORT: String(API_PORT),
  DATABASE_URL: e2eDatabaseUrl(read('DATABASE_URL')),
  WEB_ORIGIN: WEB_URL,
  JWT_ACCESS_SECRET: 'e2e-secret-e2e-secret-e2e-secret-123',
  COOKIE_SECURE: 'false',
  S3_ENDPOINT: 'http://localhost:9020',
  S3_REGION: 'us-east-1',
  S3_BUCKET: 's2t-e2e',
  S3_ACCESS_KEY_ID: 'e2e',
  S3_SECRET_ACCESS_KEY: 'e2e',
  S3_PUBLIC_URL: 'http://localhost:9020/s2t-e2e',
  S3_FORCE_PATH_STYLE: 'true',
  S3_CREATE_BUCKET: 'false',
  TURNSTILE_SECRET_KEY: '',
  SEED_ADMIN_EMAIL: SEED_ADMIN.email,
  SEED_ADMIN_PASSWORD: SEED_ADMIN.password,
  SEED_SCOREKEEPER_EMAIL: SEED_SCOREKEEPER.email,
  SEED_SCOREKEEPER_PASSWORD: SEED_SCOREKEEPER.password,
};

export const webEnv: Record<string, string> = {
  NEXT_DIST_DIR: '.next-e2e',
  API_URL,
  NEXT_PUBLIC_SOCKET_URL: API_URL,
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: '',
  PORT: String(WEB_PORT),
};
