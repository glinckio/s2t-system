import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { ReceiptAssignRequest, Uuid } from '@s2t/shared';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { Public, Roles } from '../common/decorators.js';
import { ReceiptsService } from './receipts.service.js';

const id = { schema: Uuid };
const ListQuery = z.object({ all: z.enum(['true', 'false']).optional() });
type ListQuery = z.infer<typeof ListQuery>;
const TokenQuery = z.object({ token: z.string().max(200).optional() });
type TokenQuery = z.infer<typeof TokenQuery>;

const sameSecret = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Evolution API posts every WhatsApp event here (`?token=` authenticates it). */
@Controller('webhooks/evolution')
export class EvolutionWebhookController {
  constructor(private readonly receipts: ReceiptsService) {}

  @Public()
  @SkipThrottle()
  @Post()
  @HttpCode(200)
  async receive(@Query({ schema: TokenQuery }) query: TokenQuery, @Body() body: unknown) {
    if (!this.receipts.enabled) throw new NotFoundException();
    if (!query.token || !sameSecret(query.token, this.receipts.webhookToken)) {
      throw new UnauthorizedException();
    }
    const stored = await this.receipts.ingest(body);
    return { received: true, stored: stored.length };
  }
}

/** Receipts that need the organizer (admin only). */
@Roles('ADMIN')
@Controller('receipts')
export class ReceiptsController {
  constructor(private readonly receipts: ReceiptsService) {}

  @Get()
  list(@Query({ schema: ListQuery }) query: ListQuery) {
    return this.receipts.list(query.all === 'true');
  }

  /** The receipt image/PDF, streamed from private storage. */
  @Get(':id/file')
  async file(@Param('id', id) receiptId: string): Promise<Response> {
    const { data, mimeType } = await this.receipts.file(receiptId);
    return new Response(new Uint8Array(data), {
      headers: { 'Content-Type': mimeType, 'Cache-Control': 'private, max-age=300' },
    });
  }

  @Put(':id/assign')
  assign(
    @Param('id', id) receiptId: string,
    @Body({ schema: ReceiptAssignRequest }) body: ReceiptAssignRequest,
  ) {
    return this.receipts.assign(receiptId, body);
  }

  @Post(':id/retry')
  @HttpCode(204)
  retry(@Param('id', id) receiptId: string) {
    return this.receipts.retry(receiptId);
  }

  @Delete(':id')
  @HttpCode(204)
  dismiss(@Param('id', id) receiptId: string) {
    return this.receipts.dismiss(receiptId);
  }
}
