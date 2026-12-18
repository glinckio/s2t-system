import { Inject, Injectable, Logger } from '@nestjs/common';
import { matchReceipt, monthKeyOf, paidToUs, phoneKey, receiptMonth } from '@s2t/domain';
import type { PaymentReceipt, ReceiptAssignRequest } from '@s2t/shared';
import { conflict, notFound } from '../common/app-exception.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import { ENV, type Env } from '../config/env.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { incomingFiles, mediaFromResponse, type IncomingFile } from './evolution.js';
import { ReceiptReaderService } from './receipt-reader.service.js';

type ReceiptRow = Prisma.PaymentReceiptGetPayload<object>;

/**
 * Pix receipts students send on WhatsApp: stored, read by Claude, matched to a student and
 * turned into an unverified monthly fee payment. Anything uncertain waits for the organizer.
 */
@Injectable()
export class ReceiptsService {
  private readonly logger = new Logger(ReceiptsService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly reader: ReceiptReaderService,
  ) {}

  /** WhatsApp is configured (Evolution URL, key, instance and webhook token). */
  get enabled(): boolean {
    const e = this.env;
    return Boolean(
      e.EVOLUTION_API_URL &&
      e.EVOLUTION_API_KEY &&
      e.EVOLUTION_INSTANCE &&
      e.EVOLUTION_WEBHOOK_TOKEN,
    );
  }

  get webhookToken(): string {
    return this.env.EVOLUTION_WEBHOOK_TOKEN ?? '';
  }

  /**
   * Handles an Evolution webhook. Returns the ids of the receipts stored; reading them runs
   * in the background so Evolution gets its answer right away.
   */
  async ingest(payload: unknown): Promise<string[]> {
    const files = incomingFiles(payload);
    if (files.length === 0) return [];

    // Free filter before any download or AI call: only files from a student's phone.
    const students = await this.prisma.student.findMany({
      where: { active: true, phone: { not: null } },
      select: { phone: true },
    });
    const known = new Set(students.map((s) => phoneKey(s.phone!)).filter(Boolean));

    const stored: string[] = [];
    for (const file of files) {
      if (!known.has(phoneKey(file.senderPhone))) continue;
      const exists = await this.prisma.paymentReceipt.count({
        where: { messageId: file.messageId },
      });
      if (exists) continue;
      try {
        stored.push(await this.store(file));
      } catch (error) {
        this.logger.error(`Could not store receipt ${file.messageId}: ${String(error)}`);
      }
    }
    for (const id of stored) void this.analyze(id);
    return stored;
  }

  private async store(file: IncomingFile): Promise<string> {
    const res = await fetch(
      `${this.env.EVOLUTION_API_URL}/chat/getBase64FromMediaMessage/${encodeURIComponent(this.env.EVOLUTION_INSTANCE!)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: this.env.EVOLUTION_API_KEY! },
        body: JSON.stringify({ message: file.raw, convertToMp4: false }),
        signal: AbortSignal.timeout(30_000),
      },
    );
    if (!res.ok) throw new Error(`Evolution media download failed: HTTP ${res.status}`);
    const media = mediaFromResponse(await res.json());
    const fileKey = await this.storage.putFile('receipts', media.data, file.mimeType);
    try {
      const row = await this.prisma.paymentReceipt.create({
        data: {
          messageId: file.messageId,
          senderPhone: file.senderPhone,
          senderName: file.senderName,
          message: file.text,
          fileKey,
          mimeType: file.mimeType,
          receivedAt: file.receivedAt,
        },
      });
      return row.id;
    } catch (error) {
      // Evolution retried the same message while the first delivery was being stored.
      if (isUniqueViolation(error)) throw new Error('duplicate message');
      throw error;
    }
  }

  /**
   * Reads the receipt and settles it when everything fits: a Pix paid to the organizer,
   * one student, the exact monthly fee and an open month. Never throws.
   */
  async analyze(id: string): Promise<void> {
    try {
      const row = await this.prisma.paymentReceipt.findUnique({ where: { id } });
      if (!row || row.status === 'CONFIRMED') return;
      if (!this.reader.enabled) {
        await this.review(id, 'AI_DISABLED');
        return;
      }

      let reading;
      try {
        reading = await this.reader.read(await this.storage.getFile(row.fileKey), row.mimeType);
      } catch (error) {
        this.logger.warn(`Receipt ${id} reading failed: ${String(error)}`);
        await this.update(id, { status: 'FAILED', reason: 'ANALYSIS_FAILED' });
        return;
      }

      if (!reading.is_pix_receipt) {
        await this.update(id, { status: 'IGNORED', reason: 'NOT_A_RECEIPT' });
        return;
      }
      const paidAt = parseDate(reading.paid_at);
      const transactionId = reading.transaction_id?.replace(/\s/g, '') || null;
      const duplicate =
        transactionId &&
        (await this.prisma.paymentReceipt.count({
          where: { transactionId, id: { not: id } },
        }));
      await this.update(id, {
        payerName: reading.payer_name,
        receiverName: reading.receiver_name,
        receiverKey: reading.receiver_key,
        amountCents: reading.amount_cents,
        paidAt,
        transactionId: duplicate ? null : transactionId,
      });
      if (duplicate) {
        await this.review(id, 'DUPLICATE');
        return;
      }
      if (reading.amount_cents == null) {
        await this.review(id, 'UNREADABLE');
        return;
      }

      const accepted = { names: this.env.PIX_RECEIVER_NAMES, keys: this.env.PIX_RECEIVER_KEYS };
      const checkReceiver = accepted.names.length + accepted.keys.length > 0;
      if (
        checkReceiver &&
        !paidToUs(
          { receiverName: reading.receiver_name, receiverKey: reading.receiver_key },
          accepted,
        )
      ) {
        await this.review(id, 'WRONG_RECEIVER');
        return;
      }

      const students = await this.prisma.student.findMany({
        where: { active: true },
        select: {
          id: true,
          name: true,
          payerNames: true,
          phone: true,
          monthlyFeeCents: true,
          createdAt: true,
        },
      });
      const match = matchReceipt(
        {
          payerName: reading.payer_name,
          message: row.message,
          senderPhone: row.senderPhone,
          amountCents: reading.amount_cents,
        },
        students,
      );
      if (match.status !== 'MATCHED') {
        await this.update(id, { candidateIds: match.candidateIds, studentId: match.studentId });
        await this.review(id, match.status);
        return;
      }

      const student = students.find((s) => s.id === match.studentId)!;
      const paid = await this.prisma.studentPayment.findMany({
        where: { studentId: student.id },
        select: { month: true },
      });
      const month = receiptMonth({
        paymentMonth: monthKeyOf(paidAt ?? row.receivedAt),
        joinedMonth: monthKeyOf(student.createdAt),
        paidMonths: paid.map((p) => p.month),
      });
      await this.update(id, { studentId: student.id, candidateIds: [student.id], month });
      if (!month) {
        await this.review(id, 'NO_OPEN_MONTH');
        return;
      }

      try {
        await this.prisma.$transaction([
          this.prisma.studentPayment.create({
            data: {
              studentId: student.id,
              month,
              amountCents: reading.amount_cents,
              paidAt: paidAt ?? row.receivedAt,
              notes: 'WhatsApp',
              receiptId: id,
            },
          }),
          this.prisma.paymentReceipt.update({
            where: { id },
            data: { status: 'CONFIRMED', reason: null, analyzedAt: new Date() },
          }),
        ]);
      } catch (error) {
        // The month was marked paid by hand while the receipt was being read.
        if (!isUniqueViolation(error)) throw error;
        await this.review(id, 'NO_OPEN_MONTH');
      }
    } catch (error) {
      this.logger.error(`Receipt ${id} processing failed: ${String(error)}`);
      await this.update(id, { status: 'FAILED', reason: 'ANALYSIS_FAILED' }).catch(() => undefined);
    }
  }

  /** Receipts waiting for the organizer, newest first; with `all`, the last 100 of any status. */
  async list(all: boolean): Promise<PaymentReceipt[]> {
    const rows = await this.prisma.paymentReceipt.findMany({
      where: all ? {} : { status: { in: ['PENDING', 'REVIEW', 'FAILED'] } },
      orderBy: { receivedAt: 'desc' },
      take: 100,
    });
    return rows.map(toDto);
  }

  async file(id: string): Promise<{ data: Buffer; mimeType: string }> {
    const row = await this.prisma.paymentReceipt.findUnique({ where: { id } });
    if (!row) throw notFound('receipt');
    return { data: await this.storage.getFile(row.fileKey), mimeType: row.mimeType };
  }

  /** The organizer says which student and month the receipt pays (counts as verified). */
  async assign(id: string, input: ReceiptAssignRequest): Promise<PaymentReceipt> {
    const row = await this.prisma.paymentReceipt.findUnique({ where: { id } });
    if (!row) throw notFound('receipt');
    if (row.status === 'CONFIRMED') throw conflict('RECEIPT_ALREADY_SETTLED');
    const student = await this.prisma.student.count({ where: { id: input.studentId } });
    if (!student) throw notFound('student');
    try {
      const [, updated] = await this.prisma.$transaction([
        this.prisma.studentPayment.create({
          data: {
            studentId: input.studentId,
            month: input.month,
            amountCents: input.amountCents,
            paidAt: row.paidAt ?? row.receivedAt,
            notes: 'WhatsApp',
            receiptId: id,
            verifiedAt: new Date(),
          },
        }),
        this.prisma.paymentReceipt.update({
          where: { id },
          data: {
            status: 'CONFIRMED',
            reason: null,
            studentId: input.studentId,
            month: input.month,
          },
        }),
      ]);
      return toDto(updated);
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('FEE_ALREADY_PAID');
      throw error;
    }
  }

  /** Not a fee payment: keep the file, stop asking about it. */
  async dismiss(id: string): Promise<void> {
    const row = await this.prisma.paymentReceipt.findUnique({ where: { id } });
    if (!row) throw notFound('receipt');
    if (row.status === 'CONFIRMED') throw conflict('RECEIPT_ALREADY_SETTLED');
    await this.update(id, { status: 'IGNORED', reason: 'DISMISSED' });
  }

  /** Reads the receipt again (after a failure or a fix in the student list). */
  async retry(id: string): Promise<void> {
    const row = await this.prisma.paymentReceipt.findUnique({ where: { id } });
    if (!row) throw notFound('receipt');
    if (row.status === 'CONFIRMED') throw conflict('RECEIPT_ALREADY_SETTLED');
    await this.update(id, { status: 'PENDING', reason: null });
    await this.analyze(id);
  }

  private review(id: string, reason: string) {
    return this.update(id, { status: 'REVIEW', reason });
  }

  private async update(id: string, data: Prisma.PaymentReceiptUncheckedUpdateInput): Promise<void> {
    const terminal = data.status && data.status !== 'PENDING';
    await this.prisma.paymentReceipt.update({
      where: { id },
      data: terminal ? { ...data, analyzedAt: new Date() } : data,
    });
  }
}

function parseDate(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

const toDto = (row: ReceiptRow): PaymentReceipt => ({
  id: row.id,
  senderPhone: row.senderPhone,
  senderName: row.senderName,
  message: row.message,
  mimeType: row.mimeType,
  status: row.status,
  reason: row.reason,
  payerName: row.payerName,
  receiverName: row.receiverName,
  amountCents: row.amountCents,
  paidAt: row.paidAt?.toISOString() ?? null,
  transactionId: row.transactionId,
  candidateIds: row.candidateIds,
  studentId: row.studentId,
  month: row.month,
  receivedAt: row.receivedAt.toISOString(),
});
