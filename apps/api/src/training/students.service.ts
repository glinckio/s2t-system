import { Injectable } from '@nestjs/common';
import type { Student, StudentPaymentRequest, StudentRequest } from '@s2t/shared';
import { notFound } from '../common/app-exception.js';
import { PrismaService } from '../prisma/prisma.service.js';

const withClasses = { classes: { select: { classId: true } } } as const;

/** Students, the classes they are in, and their monthly fee payments. */
@Injectable()
export class StudentsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<Student[]> {
    const rows = await this.prisma.student.findMany({
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
      include: withClasses,
    });
    return rows.map(toDto);
  }

  async create(input: StudentRequest): Promise<Student> {
    const { classIds: requested, ...data } = input;
    const classIds = await this.existingClasses(requested);
    const row = await this.prisma.student.create({
      data: { ...data, classes: { create: classIds.map((classId) => ({ classId })) } },
      include: withClasses,
    });
    return toDto(row);
  }

  /** Replaces the student's data and class list. */
  async update(id: string, input: StudentRequest): Promise<Student> {
    const { classIds: requested, ...data } = input;
    const classIds = await this.existingClasses(requested);
    const row = await this.prisma.student.update({
      where: { id },
      data: {
        ...data,
        classes: { deleteMany: {}, create: classIds.map((classId) => ({ classId })) },
      },
      include: withClasses,
    });
    return toDto(row);
  }

  /** Deletes the student and their payment history (prefer deactivating). */
  async remove(id: string): Promise<void> {
    await this.prisma.student.delete({ where: { id } });
  }

  payments(month: string) {
    return this.prisma.studentPayment.findMany({ where: { month }, orderBy: { paidAt: 'asc' } });
  }

  /** Marks the fee of `month` as paid (or corrects the payment already registered). */
  async pay(studentId: string, month: string, input: StudentPaymentRequest) {
    const exists = await this.prisma.student.count({ where: { id: studentId } });
    if (!exists) throw notFound('student');
    const data = {
      amountCents: input.amountCents,
      paidAt: input.paidAt ? new Date(input.paidAt) : new Date(),
      notes: input.notes ?? null,
    };
    // Typed in by the organizer: nothing left to check against the statement.
    return this.prisma.studentPayment.upsert({
      where: { studentId_month: { studentId, month } },
      create: { studentId, month, ...data, verifiedAt: new Date() },
      update: { ...data, verifiedAt: new Date() },
    });
  }

  /**
   * Back to pending (payment registered by mistake). A payment that came from a WhatsApp
   * receipt sends the receipt back to the organizer's review list.
   */
  async unpay(studentId: string, month: string): Promise<void> {
    const payment = await this.prisma.studentPayment.findUnique({
      where: { studentId_month: { studentId, month } },
      select: { id: true, receiptId: true },
    });
    if (!payment) return;
    await this.prisma.$transaction([
      this.prisma.studentPayment.delete({ where: { id: payment.id } }),
      ...(payment.receiptId
        ? [
            this.prisma.paymentReceipt.update({
              where: { id: payment.receiptId },
              data: { status: 'REVIEW', reason: 'UNDONE' },
            }),
          ]
        : []),
    ]);
  }

  /** The organizer found the payment in the bank statement. */
  async verify(studentId: string, month: string) {
    const payment = await this.prisma.studentPayment.findUnique({
      where: { studentId_month: { studentId, month } },
    });
    if (!payment) throw notFound('studentPayment');
    return this.prisma.studentPayment.update({
      where: { id: payment.id },
      data: { verifiedAt: payment.verifiedAt ?? new Date() },
    });
  }

  /** Distinct class ids, all existing (404 otherwise). */
  private async existingClasses(classIds: string[]): Promise<string[]> {
    const unique = [...new Set(classIds)];
    if (unique.length === 0) return unique;
    const found = await this.prisma.trainingClass.count({ where: { id: { in: unique } } });
    if (found !== unique.length) throw notFound('trainingClass');
    return unique;
  }
}

interface Row {
  id: string;
  name: string;
  phone: string | null;
  payerNames: string[];
  monthlyFeeCents: number;
  active: boolean;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  classes: { classId: string }[];
}

const toDto = ({ classes, ...row }: Row): Student => ({
  ...row,
  classIds: classes.map((c) => c.classId),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});
