import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { ENV, type Env } from '../config/env.js';

/** What Claude reads from a receipt file. */
export const ReceiptReading = z.object({
  is_pix_receipt: z
    .boolean()
    .describe(
      'True only for a completed Pix transfer receipt (comprovante), not a QR code or bill.',
    ),
  amount_cents: z.number().int().nullable().describe('Amount transferred, in cents.'),
  paid_at: z
    .string()
    .nullable()
    .describe(
      'Date and time of the transfer as ISO 8601 with offset, e.g. 2026-12-10T14:32:00-03:00.',
    ),
  payer_name: z.string().nullable().describe('Name of who sent the money (pagador / origem / de).'),
  receiver_name: z
    .string()
    .nullable()
    .describe('Name of who received it (recebedor / destino / para).'),
  receiver_key: z.string().nullable().describe('Pix key of the receiver, if printed.'),
  transaction_id: z
    .string()
    .nullable()
    .describe('Pix end-to-end id (ID da transação, usually starts with E and has 32 characters).'),
});
export type ReceiptReading = z.infer<typeof ReceiptReading>;

const INSTRUCTIONS = `You read Brazilian Pix payment receipts (comprovantes) that students send to their volleyball coach.
Extract the fields exactly as printed on the file. Use null for anything that is not clearly printed; never guess.
If the file is not a completed Pix transfer receipt (a photo of something else, a scheduled or failed transfer, a Pix QR code, a bill), set is_pix_receipt to false.
Times on Brazilian receipts are in Brasília time (-03:00) unless printed otherwise.`;

/** Reads one receipt image/PDF with Claude. */
@Injectable()
export class ReceiptReaderService {
  private readonly client: Anthropic | null;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.client = env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }) : null;
  }

  get enabled(): boolean {
    return this.client !== null;
  }

  async read(file: Buffer, mimeType: string): Promise<ReceiptReading> {
    if (!this.client) throw new Error('ANTHROPIC_API_KEY is not set');
    const data = file.toString('base64');
    const source =
      mimeType === 'application/pdf'
        ? ({
            type: 'document',
            source: { type: 'base64', media_type: 'application/pdf', data },
          } as const)
        : ({
            type: 'image',
            source: {
              type: 'base64',
              media_type: mimeType as 'image/jpeg' | 'image/png' | 'image/webp',
              data,
            },
          } as const);

    const response = await this.client.beta.messages.parse({
      model: this.env.RECEIPT_MODEL,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: INSTRUCTIONS,
      output_config: { effort: 'low', format: betaZodOutputFormat(ReceiptReading) },
      messages: [{ role: 'user', content: [source, { type: 'text', text: 'Read this receipt.' }] }],
    });
    if (response.stop_reason === 'refusal') throw new Error('receipt reading refused');
    if (!response.parsed_output) throw new Error(`unparsed reading (${response.stop_reason})`);
    return response.parsed_output;
  }
}
