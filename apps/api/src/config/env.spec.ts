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

  it('treats empty WhatsApp receipt variables as not set (compose passes "")', () => {
    const env = loadEnv({
      ...valid,
      EVOLUTION_API_URL: '',
      EVOLUTION_API_KEY: '',
      EVOLUTION_INSTANCE: '',
      EVOLUTION_WEBHOOK_TOKEN: '',
      ANTHROPIC_API_KEY: '',
      RECEIPT_MODEL: '',
      PIX_RECEIVER_NAMES: '',
    });
    expect(env.EVOLUTION_API_URL).toBeUndefined();
    expect(env.EVOLUTION_WEBHOOK_TOKEN).toBeUndefined();
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(env.RECEIPT_MODEL).toBe('claude-opus-5-5');
    expect(env.PIX_RECEIVER_NAMES).toEqual([]);
  });

  it('reads the WhatsApp receipt settings', () => {
    const env = loadEnv({
      ...valid,
      EVOLUTION_API_URL: 'https://evo.example.com/',
      EVOLUTION_WEBHOOK_TOKEN: 't'.repeat(24),
      PIX_RECEIVER_KEYS: ' 123.456.789-00 , aulas@s2t.com ',
    });
    expect(env.EVOLUTION_API_URL).toBe('https://evo.example.com');
    expect(env.PIX_RECEIVER_KEYS).toEqual(['123.456.789-00', 'aulas@s2t.com']);
    expect(() => loadEnv({ ...valid, EVOLUTION_WEBHOOK_TOKEN: 'short' })).toThrow();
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

  it('treats empty billing variables as not set (compose passes "")', () => {
    const env = loadEnv({
      ...valid,
      MERCADOPAGO_ACCESS_TOKEN: '',
      MERCADOPAGO_WEBHOOK_SECRET: '',
      MERCADOPAGO_PAYER_EMAIL: '',
    });
    expect(env.MERCADOPAGO_ACCESS_TOKEN).toBeUndefined();
    expect(env.MERCADOPAGO_PAYER_EMAIL).toBeUndefined();
  });

  it('requires the payer e-mail and the webhook secret when Mercado Pago is on', () => {
    const token = { ...valid, MERCADOPAGO_ACCESS_TOKEN: 'TEST-123456789' };
    expect(() => loadEnv({ ...token, MERCADOPAGO_WEBHOOK_SECRET: 'secret-secret' })).toThrow(
      /MERCADOPAGO_PAYER_EMAIL/,
    );
    expect(() => loadEnv({ ...token, MERCADOPAGO_PAYER_EMAIL: 'pix@s2t.com.br' })).toThrow(
      /MERCADOPAGO_WEBHOOK_SECRET/,
    );
    const env = loadEnv({
      ...token,
      MERCADOPAGO_PAYER_EMAIL: 'pix@s2t.com.br',
      MERCADOPAGO_WEBHOOK_SECRET: 'secret-secret',
    });
    expect(env.MERCADOPAGO_PAYER_EMAIL).toBe('pix@s2t.com.br');
  });
});
