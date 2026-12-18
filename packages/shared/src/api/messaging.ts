import { z } from 'zod';
import { Phone, TrimmedName } from './common.js';

/** Outgoing messages: the organizer's WhatsApp (Evolution) and the e-mail sender. */

// ─── WhatsApp ────────────────────────────────────────────────────────────────

/**
 * open = connected; connecting = waiting for the QR code to be read; close = logged out;
 * missing = the instance does not exist yet; unreachable = Evolution did not answer.
 */
export const WhatsAppState = z.enum(['open', 'connecting', 'close', 'missing', 'unreachable']);
export type WhatsAppState = z.infer<typeof WhatsAppState>;

export interface WhatsAppStatus {
  /** EVOLUTION_API_URL, EVOLUTION_API_KEY and EVOLUTION_INSTANCE are set on the API. */
  configured: boolean;
  instance: string | null;
  state: WhatsAppState;
  /** Connected number, digits with country code. */
  number: string | null;
  profileName: string | null;
}

export const WhatsAppConnectRequest = z.object({
  /** With a number, WhatsApp can also be linked by typing a pairing code on the phone. */
  number: Phone.nullish(),
});
export type WhatsAppConnectRequest = z.infer<typeof WhatsAppConnectRequest>;

export interface WhatsAppConnectResult {
  state: WhatsAppState;
  /** QR code image as a data URL; null once connected. */
  qrCode: string | null;
  /** Code to type in WhatsApp › Linked devices › Link with phone number. */
  pairingCode: string | null;
}

export const WhatsAppTestRequest = z.object({ phone: Phone });
export type WhatsAppTestRequest = z.infer<typeof WhatsAppTestRequest>;

// ─── E-mail ──────────────────────────────────────────────────────────────────

export const MailProvider = z.enum(['SMTP', 'RESEND']);
export type MailProvider = z.infer<typeof MailProvider>;

const Secret = z.string().trim().min(1).max(500);

/**
 * Sender settings. Secrets (SMTP password, Resend key) are write-only: leave them out to
 * keep the saved ones.
 */
export const MailSettingsRequest = z
  .object({
    enabled: z.boolean(),
    provider: MailProvider,
    fromName: TrimmedName,
    fromEmail: z.email().trim().toLowerCase(),
    replyTo: z.email().trim().toLowerCase().nullish(),
    smtpHost: z.string().trim().max(200).nullish(),
    smtpPort: z.number().int().min(1).max(65535).nullish(),
    /** Implicit TLS (port 465). Otherwise STARTTLS is required. */
    smtpSecure: z.boolean().default(false),
    smtpUser: z.string().trim().max(200).nullish(),
    smtpPassword: Secret.optional(),
    resendApiKey: Secret.optional(),
  })
  .refine((v) => v.provider !== 'SMTP' || (v.smtpHost && v.smtpPort), {
    message: 'SMTP host and port are required',
    path: ['smtpHost'],
  });
export type MailSettingsRequest = z.infer<typeof MailSettingsRequest>;

export interface MailSettings {
  enabled: boolean;
  provider: MailProvider;
  fromName: string;
  fromEmail: string;
  replyTo: string | null;
  smtpHost: string | null;
  smtpPort: number | null;
  smtpSecure: boolean;
  smtpUser: string | null;
  hasSmtpPassword: boolean;
  hasResendApiKey: boolean;
  /** Everything needed to send is filled in. */
  ready: boolean;
}

export const MailTestRequest = z.object({ to: z.email().trim().toLowerCase() });
export type MailTestRequest = z.infer<typeof MailTestRequest>;
