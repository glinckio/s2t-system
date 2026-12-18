import { HttpStatus, Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { type MailTransport, ResendTransport, SmtpTransport } from '@nestjs/mail';
import { type MailSettings, MailSettingsRequest } from '@s2t/shared';
import { z } from 'zod';
import { AppException } from '../common/app-exception.js';
import { SecretBox } from '../common/secret-box.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

const KEY = 'mail';
/** Other API instances pick up a change within this long. */
const CACHE_MS = 60_000;

/** What is stored in system_settings (secrets sealed). */
const Stored = z.object({
  enabled: z.boolean(),
  provider: z.enum(['SMTP', 'RESEND']),
  fromName: z.string(),
  fromEmail: z.string(),
  replyTo: z.string().nullable().default(null),
  smtpHost: z.string().nullable().default(null),
  smtpPort: z.number().nullable().default(null),
  smtpSecure: z.boolean().default(false),
  smtpUser: z.string().nullable().default(null),
  smtpPasswordSealed: z.string().nullable().default(null),
  resendApiKeySealed: z.string().nullable().default(null),
});
type Stored = z.infer<typeof Stored>;

export const mailNotConfigured = () =>
  new AppException(HttpStatus.SERVICE_UNAVAILABLE, 'MAIL_NOT_CONFIGURED');

/**
 * The e-mail sender the organizer configures on the admin screen (SMTP or Resend),
 * stored in the database. Builds the transport `DynamicMailTransport` delivers through,
 * and rebuilds it when the settings change.
 */
@Injectable()
export class MailConfigStore implements OnApplicationShutdown {
  private readonly logger = new Logger(MailConfigStore.name);
  private readonly box: SecretBox;
  private cached: { config: Stored | null; json: string; at: number } | null = null;
  private transportCache: MailTransport | null = null;

  constructor(
    @Inject(ENV) env: Env,
    private readonly prisma: PrismaService,
  ) {
    this.box = new SecretBox(env.JWT_ACCESS_SECRET);
  }

  async view(): Promise<MailSettings> {
    const c = await this.config();
    return {
      enabled: c?.enabled ?? false,
      provider: c?.provider ?? 'SMTP',
      fromName: c?.fromName ?? '',
      fromEmail: c?.fromEmail ?? '',
      replyTo: c?.replyTo ?? null,
      smtpHost: c?.smtpHost ?? null,
      smtpPort: c?.smtpPort ?? null,
      smtpSecure: c?.smtpSecure ?? false,
      smtpUser: c?.smtpUser ?? null,
      hasSmtpPassword: Boolean(c?.smtpPasswordSealed),
      hasResendApiKey: Boolean(c?.resendApiKeySealed),
      ready: c ? this.ready(c) : false,
    };
  }

  async save(input: MailSettingsRequest): Promise<MailSettings> {
    const old = await this.config();
    const next: Stored = {
      enabled: input.enabled,
      provider: input.provider,
      fromName: input.fromName,
      fromEmail: input.fromEmail,
      replyTo: input.replyTo ?? null,
      smtpHost: input.smtpHost || null,
      smtpPort: input.smtpPort ?? null,
      smtpSecure: input.smtpSecure,
      smtpUser: input.smtpUser || null,
      smtpPasswordSealed: input.smtpPassword
        ? this.box.seal(input.smtpPassword)
        : (old?.smtpPasswordSealed ?? null),
      resendApiKeySealed: input.resendApiKey
        ? this.box.seal(input.resendApiKey)
        : (old?.resendApiKeySealed ?? null),
    };
    await this.prisma.systemSetting.upsert({
      where: { key: KEY },
      create: { key: KEY, value: next },
      update: { value: next },
    });
    await this.reset();
    return this.view();
  }

  /** E-mails can go out: turned on and complete. */
  async enabled(): Promise<boolean> {
    const c = await this.config();
    return Boolean(c?.enabled && this.ready(c));
  }

  /** "Name <address>" and Reply-To for outgoing mail. */
  async sender(): Promise<{ from: { name: string; address: string }; replyTo?: string }> {
    const c = await this.config();
    if (!c) throw mailNotConfigured();
    return {
      from: { name: c.fromName, address: c.fromEmail },
      ...(c.replyTo ? { replyTo: c.replyTo } : {}),
    };
  }

  /** The transport for the saved settings (built once per change). */
  async transport(): Promise<MailTransport> {
    if (this.transportCache) return this.transportCache;
    const c = await this.config();
    if (!c || !this.ready(c)) throw mailNotConfigured();
    if (c.provider === 'RESEND') {
      this.transportCache = new ResendTransport({ apiKey: this.secret(c.resendApiKeySealed)! });
    } else {
      const pass = this.secret(c.smtpPasswordSealed);
      this.transportCache = new SmtpTransport({
        host: c.smtpHost!,
        port: c.smtpPort!,
        secure: c.smtpSecure,
        ...(c.smtpUser && pass ? { auth: { user: c.smtpUser, pass } } : {}),
      });
    }
    return this.transportCache;
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reset();
  }

  private ready(c: Stored): boolean {
    if (!c.fromEmail || !c.fromName) return false;
    if (c.provider === 'RESEND') return Boolean(this.secret(c.resendApiKeySealed));
    if (!c.smtpHost || !c.smtpPort) return false;
    // A user needs its password; an open relay (no user) needs none.
    return !c.smtpUser || Boolean(this.secret(c.smtpPasswordSealed));
  }

  private secret(sealed: string | null): string | null {
    if (!sealed) return null;
    const plain = this.box.open(sealed);
    if (plain === null) this.logger.warn('A stored e-mail secret cannot be read: enter it again');
    return plain;
  }

  private async config(): Promise<Stored | null> {
    if (this.cached && Date.now() - this.cached.at < CACHE_MS) return this.cached.config;
    const row = await this.prisma.systemSetting.findUnique({ where: { key: KEY } });
    const parsed = row ? Stored.safeParse(row.value) : null;
    const config = parsed?.success ? parsed.data : null;
    const json = JSON.stringify(config);
    // Saved elsewhere meanwhile: drop the transport built from the old settings.
    if (this.cached && this.cached.json !== json) await this.reset();
    this.cached = { config, json, at: Date.now() };
    return config;
  }

  private async reset(): Promise<void> {
    const old = this.transportCache;
    this.cached = null;
    this.transportCache = null;
    await old?.close?.();
  }
}
