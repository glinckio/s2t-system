import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { Mailer } from '@nestjs/mail';
import { canMoveCharge, chargeStatusFromProvider, clampPixExpiration } from '@s2t/domain';
import type {
  Charge,
  ChargeKind,
  ChargeNotifyResult,
  ChargeStatus,
  CreateChargeRequest,
  PublicCharge,
} from '@s2t/shared';
import { AppException, conflict, notFound } from '../common/app-exception.js';
import { ENV, type Env } from '../config/env.js';
import { DomainEventsService } from '../events/domain-events.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { MailConfigStore } from '../messaging/mail-config.store.js';
import { WhatsAppService } from '../messaging/whatsapp.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { assertFreeSpot } from '../teams/teams.service.js';
import { emailContent, whatsappTexts } from './charge-messages.js';
import { MercadoPagoClient, type ProviderOrder } from './mercadopago.js';

type ChargeRow = Prisma.ChargeGetPayload<{ include: { team: { select: { name: true } } } }>;

export interface NewCharge {
  kind: ChargeKind;
  description: string;
  amountCents: number;
  payerName: string;
  payerEmail?: string | null | undefined;
  payerPhone?: string | null | undefined;
  expiresAt: Date;
  teamId?: string | null;
  createdById?: string | null;
}

const billingDisabled = () => new AppException(HttpStatus.SERVICE_UNAVAILABLE, 'BILLING_DISABLED');
const providerFailed = () => new AppException(HttpStatus.BAD_GATEWAY, 'BILLING_PROVIDER_FAILED');

/**
 * Pix charges on Mercado Pago: created here, sent to the payer on WhatsApp/e-mail, and
 * settled only by Mercado Pago's webhook (no polling). A paid registration charge
 * confirms its team.
 */
@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly provider: MercadoPagoClient,
    private readonly whatsapp: WhatsAppService,
    private readonly mailer: Mailer,
    private readonly mailConfig: MailConfigStore,
    private readonly events: DomainEventsService,
  ) {}

  get enabled(): boolean {
    return this.provider.enabled;
  }

  get webhookSecret(): string | undefined {
    return this.env.MERCADOPAGO_WEBHOOK_SECRET;
  }

  async list(status?: ChargeStatus): Promise<Charge[]> {
    const rows = await this.prisma.charge.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: { team: { select: { name: true } } },
    });
    // The QR image is fetched one charge at a time; the list stays light.
    return rows.map((row) => ({ ...toCharge(row), pixQrBase64: null }));
  }

  async get(id: string): Promise<Charge> {
    return toCharge(await this.load(id));
  }

  /** Charge created by the organizer. */
  async createManual(input: CreateChargeRequest, adminId: string): Promise<Charge> {
    const now = new Date();
    const charge = await this.create({
      kind: 'MANUAL',
      description: input.description,
      amountCents: input.amountCents,
      payerName: input.payerName,
      payerEmail: input.payerEmail,
      payerPhone: input.payerPhone,
      expiresAt: clampPixExpiration(now, new Date(now.getTime() + input.expiresInMinutes * 60_000)),
      createdById: adminId,
    });
    if (input.notify && (charge.payerPhone || charge.payerEmail)) {
      await this.notify(charge.id).catch(() => undefined);
      return this.get(charge.id);
    }
    return charge;
  }

  /**
   * Creates the Pix on Mercado Pago. The row is written first so its id is the idempotency
   * key; it is removed again when Mercado Pago refuses.
   */
  async create(input: NewCharge): Promise<Charge> {
    if (!this.enabled) throw billingDisabled();
    const row = await this.prisma.charge.create({
      data: {
        kind: input.kind,
        description: input.description,
        amountCents: input.amountCents,
        payerName: input.payerName,
        payerEmail: input.payerEmail ?? null,
        payerPhone: input.payerPhone ?? null,
        expiresAt: input.expiresAt,
        teamId: input.teamId ?? null,
        createdById: input.createdById ?? null,
      },
    });
    let order: ProviderOrder;
    try {
      order = await this.provider.createPix({
        chargeId: row.id,
        amountCents: row.amountCents,
        description: row.description,
        payerEmail: row.payerEmail ?? this.env.MERCADOPAGO_PAYER_EMAIL!,
        payerName: row.payerName,
        expiresAt: row.expiresAt,
      });
    } catch (error) {
      this.logger.error(`Pix creation failed for charge ${row.id}: ${String(error)}`);
      await this.prisma.charge.delete({ where: { id: row.id } });
      throw providerFailed();
    }
    await this.prisma.charge.update({
      where: { id: row.id },
      data: {
        providerPaymentId: order.id,
        pixCode: order.pixCode,
        pixQrBase64: order.pixQrBase64,
        ticketUrl: order.ticketUrl,
        syncedAt: new Date(),
      },
    });
    // A test order (payer "APRO") may come back already processed.
    if (chargeStatusFromProvider(order.status, order.statusDetail) !== 'PENDING') {
      await this.apply(await this.load(row.id), order);
    }
    return this.get(row.id);
  }

  /**
   * Sends the Pix on every channel the payer has. Records what went out; throws
   * CHARGE_NO_CONTACT when nothing could be sent.
   */
  async notify(id: string): Promise<ChargeNotifyResult> {
    const row = await this.load(id);
    if (row.status !== 'PENDING' || !row.pixCode) throw conflict('CHARGE_NOT_PENDING');
    const content = {
      payerName: row.payerName,
      description: row.description,
      amountCents: row.amountCents,
      pixCode: row.pixCode,
      expiresAt: row.expiresAt,
      ticketUrl: row.ticketUrl,
    };

    const result: ChargeNotifyResult = { whatsapp: false, email: false };
    if (row.payerPhone && this.whatsapp.enabled) {
      try {
        await this.whatsapp.sendText(row.payerPhone, ...whatsappTexts(content));
        result.whatsapp = true;
      } catch (error) {
        this.logger.warn(`WhatsApp Pix for charge ${id} failed: ${String(error)}`);
      }
    }
    if (row.payerEmail && (await this.mailConfig.enabled())) {
      try {
        await this.mailer.send({
          to: row.payerEmail,
          ...(await this.mailConfig.sender()),
          ...emailContent(content),
        });
        result.email = true;
      } catch (error) {
        this.logger.warn(`E-mail Pix for charge ${id} failed: ${String(error)}`);
      }
    }
    const now = new Date();
    if (result.whatsapp || result.email) {
      await this.prisma.charge.update({
        where: { id },
        data: {
          ...(result.whatsapp ? { whatsappSentAt: now } : {}),
          ...(result.email ? { emailSentAt: now } : {}),
        },
      });
    } else {
      throw conflict('CHARGE_NO_CONTACT');
    }
    return result;
  }

  /** Sends in the background (public registration): never throws. */
  notifyLater(id: string): void {
    void this.notify(id).catch((error: unknown) => {
      this.logger.warn(`Pix for charge ${id} was not sent: ${String(error)}`);
    });
  }

  async cancel(id: string): Promise<Charge> {
    const row = await this.load(id);
    if (row.status !== 'PENDING') throw conflict('CHARGE_NOT_PENDING');
    if (row.providerPaymentId) {
      try {
        await this.apply(row, await this.provider.cancelOrder(row.providerPaymentId));
      } catch (error) {
        this.logger.error(`Pix cancel failed for charge ${id}: ${String(error)}`);
        // The order may have been paid or expired meanwhile: take its current status.
        const order = await this.provider.getOrder(row.providerPaymentId).catch(() => null);
        if (!order) throw providerFailed();
        await this.apply(row, order);
        if (chargeStatusFromProvider(order.status, order.statusDetail) === 'PENDING') {
          throw providerFailed();
        }
      }
    }
    // Keep what Mercado Pago reported (paid in the meantime, expired): only a still
    // pending charge becomes cancelled.
    const { count } = await this.prisma.charge.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'CANCELLED' },
    });
    if (count > 0) this.publish(id, 'CANCELLED', null);
    return this.get(id);
  }

  /**
   * The payer's view. Only our database is read: the status changes when Mercado Pago's
   * webhook arrives, and the payer's screen learns it on the charge's socket room.
   */
  async publicView(id: string): Promise<PublicCharge> {
    return toPublicCharge(await this.load(id));
  }

  /** Mercado Pago webhook: an order changed. Unknown orders are ignored. */
  async handleOrderNotification(orderId: string): Promise<void> {
    const row = await this.prisma.charge.findUnique({
      where: { providerPaymentId: orderId },
      include: { team: { select: { name: true } } },
    });
    if (!row) return;
    await this.apply(row, await this.provider.getOrder(orderId));
  }

  /** Moves the charge to the provider's status (forward only) and confirms a paid team. */
  private async apply(row: ChargeRow, order: ProviderOrder): Promise<void> {
    const next = chargeStatusFromProvider(order.status, order.statusDetail);
    const now = new Date();
    if (!next || !canMoveCharge(row.status, next)) {
      await this.prisma.charge.update({ where: { id: row.id }, data: { syncedAt: now } });
      return;
    }
    const paidAt = next === 'PAID' ? (order.updatedAt ?? now) : row.paidAt;
    const { count } = await this.prisma.charge.updateMany({
      where: { id: row.id, status: row.status },
      data: { status: next, paidAt, syncedAt: now },
    });
    // Another delivery of the same notification already applied it.
    if (count === 0) return;
    this.logger.log(`Charge ${row.id}: ${row.status} → ${next}`);
    this.publish(row.id, next, paidAt);
    if (next === 'PAID' && row.teamId) await this.confirmTeam(row.teamId, row.id);
  }

  /**
   * A paid entry fee confirms a pending team. When the division filled up (or was drawn)
   * meanwhile, the team stays pending and the organizer decides; the payment is kept.
   */
  private async confirmTeam(teamId: string, chargeId: string): Promise<void> {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      select: {
        registrationStatus: true,
        divisionId: true,
        division: {
          select: { tournamentId: true, rules: true, _count: { select: { matches: true } } },
        },
      },
    });
    if (!team || team.registrationStatus !== 'PENDING_PAYMENT') return;
    if (team.division._count.matches > 0) {
      this.logger.warn(`Charge ${chargeId} paid, but team ${teamId}'s division is already drawn`);
      return;
    }
    const maxTeams = (team.division.rules as { maxTeams: number }).maxTeams;
    try {
      await this.prisma.$transaction(async (tx) => {
        await assertFreeSpot(tx, team.divisionId, maxTeams);
        await tx.team.updateMany({
          where: { id: teamId, registrationStatus: 'PENDING_PAYMENT' },
          data: {
            registrationStatus: 'CONFIRMED',
            paymentConfirmedAt: new Date(),
            paymentConfirmedById: null,
            version: { increment: 1 },
          },
        });
      });
    } catch (error) {
      if (error instanceof AppException && error.code === 'DIVISION_FULL') {
        this.logger.warn(`Charge ${chargeId} paid, but team ${teamId}'s division is full`);
        return;
      }
      throw error;
    }
    this.events.publish({ type: 'tournament.updated', tournamentId: team.division.tournamentId });
  }

  private publish(chargeId: string, status: ChargeStatus, paidAt: Date | null): void {
    this.events.publish({
      type: 'charge.updated',
      payload: { chargeId, status, paidAt: paidAt?.toISOString() ?? null },
    });
  }

  private async load(id: string): Promise<ChargeRow> {
    const row = await this.prisma.charge.findUnique({
      where: { id },
      include: { team: { select: { name: true } } },
    });
    if (!row) throw notFound('charge');
    return row;
  }
}

function toPublicCharge(row: ChargeRow): PublicCharge {
  return {
    id: row.id,
    status: row.status,
    description: row.description,
    amountCents: row.amountCents,
    pixCode: row.pixCode,
    pixQrBase64: row.pixQrBase64,
    ticketUrl: row.ticketUrl,
    expiresAt: row.expiresAt.toISOString(),
    paidAt: row.paidAt?.toISOString() ?? null,
  };
}

function toCharge(row: ChargeRow): Charge {
  return {
    ...toPublicCharge(row),
    kind: row.kind,
    payerName: row.payerName,
    payerEmail: row.payerEmail,
    payerPhone: row.payerPhone,
    providerPaymentId: row.providerPaymentId,
    teamId: row.teamId,
    teamName: row.team?.name ?? null,
    whatsappSentAt: row.whatsappSentAt?.toISOString() ?? null,
    emailSentAt: row.emailSentAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
