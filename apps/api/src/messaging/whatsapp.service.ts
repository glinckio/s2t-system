import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { WhatsAppConnectResult, WhatsAppStatus } from '@s2t/shared';
import { AppException } from '../common/app-exception.js';
import { ENV, type Env } from '../config/env.js';
import { connectFromResponse, ownerFromResponse, stateFromResponse } from './evolution-instance.js';

/**
 * WhatsApp number for Evolution: digits with the country code. Brazilian numbers typed
 * without it ("(48) 99999-0000") get 55 in front.
 */
export function whatsappNumber(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) return digits;
  return null;
}

const notConfigured = () =>
  new AppException(HttpStatus.SERVICE_UNAVAILABLE, 'WHATSAPP_NOT_CONFIGURED');
const unavailable = () => new AppException(HttpStatus.BAD_GATEWAY, 'WHATSAPP_UNAVAILABLE');

class EvolutionHttpError extends Error {
  constructor(
    readonly status: number,
    path: string,
  ) {
    super(`Evolution ${path} failed: HTTP ${status}`);
  }
}

/**
 * The organizer's WhatsApp on Evolution API v2: connects the number (QR code or pairing
 * code), reports its state and sends messages. The Evolution server, its key and the
 * instance name come from the environment; the admin screen links the phone.
 */
@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);

  constructor(@Inject(ENV) private readonly env: Env) {}

  /** Sending only needs the URL, key and instance (the webhook token is for receiving). */
  get enabled(): boolean {
    return Boolean(
      this.env.EVOLUTION_API_URL && this.env.EVOLUTION_API_KEY && this.env.EVOLUTION_INSTANCE,
    );
  }

  private get instance(): string {
    return this.env.EVOLUTION_INSTANCE!;
  }

  async status(): Promise<WhatsAppStatus> {
    const base = {
      configured: this.enabled,
      instance: this.env.EVOLUTION_INSTANCE ?? null,
      number: null,
      profileName: null,
    };
    if (!this.enabled) return { ...base, state: 'close' };
    try {
      const state = stateFromResponse(
        await this.call('GET', `/instance/connectionState/${this.path}`),
      );
      if (state !== 'open') return { ...base, state };
      const owner = ownerFromResponse(
        await this.call('GET', `/instance/fetchInstances?instanceName=${this.path}`),
        this.instance,
      );
      return { ...base, state, ...owner };
    } catch (error) {
      if (error instanceof EvolutionHttpError && error.status === 404) {
        return { ...base, state: 'missing' };
      }
      this.logger.warn(`WhatsApp status failed: ${String(error)}`);
      return { ...base, state: 'unreachable' };
    }
  }

  /**
   * Starts linking the phone: creates the instance when it does not exist (with the
   * receipts webhook, when configured) and returns a fresh QR code.
   */
  async connect(number?: string | null): Promise<WhatsAppConnectResult> {
    if (!this.enabled) throw notConfigured();
    const owner = number ? whatsappNumber(number) : null;
    try {
      const current = await this.status();
      if (current.state === 'unreachable') throw unavailable();
      if (current.state === 'open') return { state: 'open', qrCode: null, pairingCode: null };
      if (current.state === 'missing') {
        await this.call('POST', '/instance/create', {
          instanceName: this.instance,
          integration: 'WHATSAPP-BAILEYS',
          qrcode: true,
          groupsIgnore: true,
          ...(this.webhook ? { webhook: this.webhook } : {}),
        });
      } else if (this.webhook) {
        await this.call('POST', `/webhook/set/${this.path}`, { webhook: this.webhook });
      }
      const query = owner ? `?number=${owner}` : '';
      const res = connectFromResponse(
        await this.call('GET', `/instance/connect/${this.path}${query}`),
      );
      return {
        state: res.state === 'open' ? 'open' : 'connecting',
        qrCode: res.qrCode,
        pairingCode: res.pairingCode,
      };
    } catch (error) {
      if (error instanceof AppException) throw error;
      this.logger.error(`WhatsApp connect failed: ${String(error)}`);
      throw unavailable();
    }
  }

  /** Unlinks the phone (the instance stays, ready for another QR code). */
  async logout(): Promise<void> {
    if (!this.enabled) throw notConfigured();
    try {
      await this.call('DELETE', `/instance/logout/${this.path}`);
    } catch (error) {
      if (error instanceof EvolutionHttpError && (error.status === 404 || error.status === 400)) {
        return; // already logged out / never created
      }
      this.logger.error(`WhatsApp logout failed: ${String(error)}`);
      throw unavailable();
    }
  }

  /** Sends the messages in order. Throws when WhatsApp is off, the number is invalid or Evolution fails. */
  async sendText(phone: string, ...texts: string[]): Promise<void> {
    if (!this.enabled) throw new Error('WhatsApp is not configured');
    const number = whatsappNumber(phone);
    if (!number) throw new Error('invalid WhatsApp number');
    for (const text of texts) {
      await this.call('POST', `/message/sendText/${this.path}`, { number, text });
    }
  }

  private get path(): string {
    return encodeURIComponent(this.instance);
  }

  /**
   * Incoming receipts webhook, set on the instance when the token is configured. In
   * production the web origin proxies /api to the API.
   */
  private get webhook() {
    const token = this.env.EVOLUTION_WEBHOOK_TOKEN;
    if (!token) return null;
    return {
      enabled: true,
      url: `${this.env.WEB_ORIGIN.replace(/\/+$/, '')}/api/webhooks/evolution?token=${encodeURIComponent(token)}`,
      byEvents: false,
      base64: false,
      events: ['MESSAGES_UPSERT'],
    };
  }

  private async call(method: string, path: string, body?: unknown): Promise<unknown> {
    const res = await fetch(`${this.env.EVOLUTION_API_URL}${path}`, {
      method,
      headers: {
        apikey: this.env.EVOLUTION_API_KEY!,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new EvolutionHttpError(res.status, path.split('?')[0]!);
    return res.json().catch(() => null);
  }
}
