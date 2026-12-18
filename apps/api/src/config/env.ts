import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

const commaList = z
  .string()
  .default('')
  .transform((v) =>
    v
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

/** Compose passes unset optional variables as "": treat them as not set. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3333),
  DATABASE_URL: z.url(),
  REDIS_URL: z.url().optional(),
  /** Share socket broadcasts across API instances through Redis (needs REDIS_URL). */
  SOCKET_REDIS_ADAPTER: booleanString.default(false),
  WEB_ORIGIN: z.url().default('http://localhost:3000'),
  /** Number of reverse proxies in front of the API (for real client IP in rate limiting). */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),

  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ACCESS_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60),
  REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(7),
  COOKIE_SECURE: booleanString.default(false),

  S3_ENDPOINT: z.url().optional(),
  /**
   * S3 API endpoint the API itself uses to write/read private files (WhatsApp receipts) when
   * the public endpoint only accepts browser uploads, e.g. http://garage:3900 behind Caddy.
   * Defaults to S3_ENDPOINT.
   */
  S3_INTERNAL_ENDPOINT: optional(z.url()),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().min(3),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  /** Base URL used to build public image URLs (CDN or bucket URL, no trailing slash). */
  S3_PUBLIC_URL: z.url().transform((v) => v.replace(/\/+$/, '')),
  S3_FORCE_PATH_STYLE: booleanString.default(false),
  /** Dev only: create the bucket with public-read policy on boot. */
  S3_CREATE_BUCKET: booleanString.default(false),

  /** Error monitoring (optional). Read by instrument.ts before the app boots. */
  SENTRY_DSN: z.union([z.url(), z.literal('')]).optional(),
  LOG_FORMAT: z.enum(['text', 'json']).default('text'),

  /** Cloudflare Turnstile secret. When empty, captcha is skipped (dev/test). */
  TURNSTILE_SECRET_KEY: z.string().optional(),

  /**
   * WhatsApp receipts (Evolution API v2). Off unless all four are set. The webhook must be
   * registered on the instance as {API}/api/webhooks/evolution?token=EVOLUTION_WEBHOOK_TOKEN.
   */
  EVOLUTION_API_URL: optional(z.url().transform((v) => v.replace(/\/+$/, ''))),
  EVOLUTION_API_KEY: optional(z.string().min(1)),
  EVOLUTION_INSTANCE: optional(z.string().min(1)),
  EVOLUTION_WEBHOOK_TOKEN: optional(z.string().min(24)),
  /** Reads receipts. Empty = receipts are stored and wait for a manual check. */
  ANTHROPIC_API_KEY: optional(z.string().min(1)),
  RECEIPT_MODEL: z
    .string()
    .transform((v) => v || 'claude-opus-5-5')
    .default('claude-opus-5-5'),
  /** Names the organizer receives Pix under, comma separated ("Gabriel Linck"). */
  PIX_RECEIVER_NAMES: commaList,
  /** Pix keys of the organizer, comma separated (CPF, phone, e-mail or random key). */
  PIX_RECEIVER_KEYS: commaList,

  /**
   * Pix charges (Mercado Pago). Off unless the access token is set. Payments settle only
   * through the webhook: register {API}/api/webhooks/mercadopago (topic "Order") and
   * copy its secret signature to MERCADOPAGO_WEBHOOK_SECRET (required with the token).
   */
  MERCADOPAGO_ACCESS_TOKEN: optional(z.string().min(10)),
  MERCADOPAGO_WEBHOOK_SECRET: optional(z.string().min(10)),
  /** Mercado Pago requires a payer e-mail; used when the payer gave none. */
  MERCADOPAGO_PAYER_EMAIL: optional(z.email()),
});

export type Env = z.infer<typeof EnvSchema>;

/** Injection token for the validated environment. */
export const ENV = Symbol('ENV');

/** Fails fast on boot with a readable list of invalid variables. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(parsed.error)}`);
  }
  if (parsed.data.SOCKET_REDIS_ADAPTER && !parsed.data.REDIS_URL) {
    throw new Error('REDIS_URL is required when SOCKET_REDIS_ADAPTER=true');
  }
  if (parsed.data.MERCADOPAGO_ACCESS_TOKEN) {
    for (const name of ['MERCADOPAGO_PAYER_EMAIL', 'MERCADOPAGO_WEBHOOK_SECRET'] as const) {
      if (!parsed.data[name]) {
        throw new Error(`${name} is required when MERCADOPAGO_ACCESS_TOKEN is set`);
      }
    }
  }
  if (parsed.data.NODE_ENV === 'production') {
    if (!parsed.data.COOKIE_SECURE) throw new Error('COOKIE_SECURE must be true in production');
    if (!parsed.data.TURNSTILE_SECRET_KEY) {
      throw new Error('TURNSTILE_SECRET_KEY is required in production');
    }
  }
  return parsed.data;
}
