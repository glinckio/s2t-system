import { loadEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
  S3_BUCKET: 's2t-media',
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
  S3_PUBLIC_URL: 'http://localhost:9020/s2t-media/',
};

describe('loadEnv', () => {
  it('applies defaults and normalizes values', () => {
    const env = loadEnv(valid);
    expect(env.PORT).toBe(3333);
    expect(env.NODE_ENV).toBe('development');
    expect(env.COOKIE_SECURE).toBe(false);
    expect(env.S3_PUBLIC_URL).toBe('http://localhost:9020/s2t-media');
  });

  it('throws on missing required vars', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
  });

  it('rejects short JWT secret', () => {
    expect(() => loadEnv({ ...valid, JWT_ACCESS_SECRET: 'short' })).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('enforces secure settings in production', () => {
    expect(() => loadEnv({ ...valid, NODE_ENV: 'production' })).toThrow(/COOKIE_SECURE/);
    expect(() => loadEnv({ ...valid, NODE_ENV: 'production', COOKIE_SECURE: 'true' })).toThrow(
      /TURNSTILE/,
    );
  });
});
