import { Module } from '@nestjs/common';
import {
  BillingController,
  MercadoPagoWebhookController,
  PublicChargesController,
} from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { MercadoPagoClient } from './mercadopago.js';

/** Pix charges on Mercado Pago (registration fees and charges made by the organizer). */
@Module({
  controllers: [BillingController, PublicChargesController, MercadoPagoWebhookController],
  providers: [BillingService, MercadoPagoClient],
  exports: [BillingService],
})
export class BillingModule {}
