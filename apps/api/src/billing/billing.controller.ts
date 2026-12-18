import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Logger,
  NotFoundException,
  Param,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { CreateChargeRequest, ListChargesQuery, Uuid } from '@s2t/shared';
import { CurrentUser, Public, type RequestUser, Roles } from '../common/decorators.js';
import { BillingService } from './billing.service.js';
import { validSignature } from './mercadopago.js';

const id = { schema: Uuid };

/** Pix charges (admin only). */
@Roles('ADMIN')
@Controller('charges')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  /** Whether Pix generation is configured (the screen explains how to turn it on). */
  @Get('status')
  status() {
    return { enabled: this.billing.enabled };
  }

  @Get()
  list(@Query({ schema: ListChargesQuery }) query: ListChargesQuery) {
    return this.billing.list(query.status);
  }

  @Get(':id')
  get(@Param('id', id) chargeId: string) {
    return this.billing.get(chargeId);
  }

  @Post()
  create(
    @Body({ schema: CreateChargeRequest }) body: CreateChargeRequest,
    @CurrentUser() user: RequestUser,
  ) {
    return this.billing.createManual(body, user.id);
  }

  /** Sends the Pix again on WhatsApp/e-mail. */
  @Post(':id/notify')
  @HttpCode(200)
  notify(@Param('id', id) chargeId: string) {
    return this.billing.notify(chargeId);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Param('id', id) chargeId: string) {
    return this.billing.cancel(chargeId);
  }
}

/** The payer's Pix (registration screen loads it once, then follows its socket room). */
@Public()
@Controller('public/charges')
export class PublicChargesController {
  constructor(private readonly billing: BillingService) {}

  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @Get(':id')
  get(@Param('id', id) chargeId: string) {
    return this.billing.publicView(chargeId);
  }
}

type Obj = Record<string, unknown>;
const text = (v: unknown): string | undefined =>
  typeof v === 'string' ? v : typeof v === 'number' ? String(v) : undefined;

/**
 * Mercado Pago notifications (topic "Order"). The signature proves the sender; the order
 * itself is always read back from Mercado Pago, never taken from the body.
 */
@Controller('webhooks/mercadopago')
export class MercadoPagoWebhookController {
  private readonly logger = new Logger(MercadoPagoWebhookController.name);

  constructor(private readonly billing: BillingService) {}

  @Public()
  @SkipThrottle()
  @Post()
  @HttpCode(200)
  async receive(
    @Query() query: Obj,
    @Headers('x-signature') xSignature: string | undefined,
    @Headers('x-request-id') xRequestId: string | undefined,
    @Body() body: unknown,
  ) {
    const secret = this.billing.webhookSecret;
    if (!this.billing.enabled || !secret) throw new NotFoundException();
    const urlId = typeof query['data.id'] === 'string' ? query['data.id'] : undefined;
    if (!validSignature({ xSignature, xRequestId, dataId: urlId, secret })) {
      throw new UnauthorizedException();
    }

    const payload = (body ?? {}) as Obj;
    const type = text(payload.type) ?? text(query.type) ?? text(query.topic);
    const data = payload.data as Obj | undefined;
    const orderId = urlId ?? text(data?.id);
    if (type !== 'order' || !orderId || !/^ORD[0-9A-Z]{10,40}$/i.test(orderId)) {
      return { received: true };
    }
    try {
      await this.billing.handleOrderNotification(orderId.toUpperCase());
    } catch (error) {
      // 500 makes Mercado Pago retry later.
      this.logger.error(`Order ${orderId} notification failed: ${String(error)}`);
      throw error;
    }
    return { received: true };
  }
}
