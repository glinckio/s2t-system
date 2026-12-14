import { Module } from '@nestjs/common';
import { ReceiptReaderService } from './receipt-reader.service.js';
import { EvolutionWebhookController, ReceiptsController } from './receipts.controller.js';
import { ReceiptsService } from './receipts.service.js';

/** Pix receipts sent on WhatsApp, read by Claude and matched to students. */
@Module({
  controllers: [EvolutionWebhookController, ReceiptsController],
  providers: [ReceiptsService, ReceiptReaderService],
})
export class ReceiptsModule {}
