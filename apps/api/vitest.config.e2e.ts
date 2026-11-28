import { defineConfig } from 'vitest/config';

// Local dev reads apps/api/.env; CI provides the variables directly.
try {
  process.loadEnvFile('.env');
} catch {
  // no .env file
}

/** E2E tests run against a dedicated database: <name>_test on the same server. */
function testDatabaseUrl(url: string | undefined): string {
  if (!url) throw new Error('DATABASE_URL is required for e2e tests');
  const parsed = new URL(url);
  const name = parsed.pathname.slice(1);
  if (!name.endsWith('_test')) parsed.pathname = `/${name}_test`;
  return parsed.toString();
}

const env = {
  NODE_ENV: 'test',
  DATABASE_URL: testDatabaseUrl(process.env['DATABASE_URL']),
  REDIS_URL: process.env['REDIS_URL'] ?? 'redis://localhost:6389',
  JWT_ACCESS_SECRET: 'test-secret-test-secret-test-secret-123',
  COOKIE_SECURE: 'false',
  S3_ENDPOINT: 'http://localhost:9020',
  S3_REGION: 'us-east-1',
  S3_BUCKET: 's2t-test',
  S3_ACCESS_KEY_ID: 'test',
  S3_SECRET_ACCESS_KEY: 'test',
  S3_PUBLIC_URL: 'http://localhost:9020/s2t-test',
  S3_FORCE_PATH_STYLE: 'true',
  S3_CREATE_BUCKET: 'false',
  TURNSTILE_SECRET_KEY: '',
};
Object.assign(process.env, env);

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    env,
    globalSetup: ['./test/global-setup.ts'],
    // Tests share one database: run files sequentially.
    fileParallelism: false,
    hookTimeout: 60_000,
    testTimeout: 30_000,
  },
});
