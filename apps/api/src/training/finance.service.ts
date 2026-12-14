import { Injectable } from '@nestjs/common';
import { summarizeMonth } from '@s2t/domain';
import {
  type BillPaymentRequest,
  type ExpenseRequest,
  FinanceSettings,
  type FinanceSummary,
  type MonthBill,
} from '@s2t/shared';
import { notFound } from '../common/app-exception.js';
import { PrismaService } from '../prisma/prisma.service.js';

const SETTINGS_KEY = 'finance';

/** Fixed monthly expenses, bank reserve settings and the month summary. */
@Injectable()
export class FinanceService {
  constructor(private readonly prisma: PrismaService) {}

  expenses() {
    return this.prisma.expense.findMany({
      orderBy: [{ active: 'desc' }, { category: 'asc' }, { name: 'asc' }],
    });
  }

  createExpense(input: ExpenseRequest) {
    return this.prisma.expense.create({ data: input });
  }

  updateExpense(id: string, input: ExpenseRequest) {
    return this.prisma.expense.update({ where: { id }, data: input });
  }

  async removeExpense(id: string): Promise<void> {
    await this.prisma.expense.delete({ where: { id } });
  }

  async getSettings(): Promise<FinanceSettings> {
    const row = await this.prisma.systemSetting.findUnique({ where: { key: SETTINGS_KEY } });
    const parsed = FinanceSettings.safeParse(row?.value ?? {});
    return parsed.success ? parsed.data : FinanceSettings.parse({});
  }

  async setSettings(input: FinanceSettings): Promise<FinanceSettings> {
    await this.prisma.systemSetting.upsert({
      where: { key: SETTINGS_KEY },
      create: { key: SETTINGS_KEY, value: input },
      update: { value: input },
    });
    return input;
  }

  /**
   * Every bill of the month: active fixed expenses and the court rent of active classes
   * (the same fee for every class: one hour per class), plus inactive ones that were paid
   * this month (they still left the account).
   */
  async bills(month: string, courtFeeCents: number): Promise<MonthBill[]> {
    const paidIn = { payments: { some: { month } } };
    const payment = { where: { month }, select: { amountCents: true, paidAt: true } };
    const [expenses, classes] = await Promise.all([
      this.prisma.expense.findMany({
        where: { OR: [{ active: true }, paidIn] },
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
        include: { payments: payment },
      }),
      this.prisma.trainingClass.findMany({
        where: { OR: [{ active: true }, { courtPayments: { some: { month } } }] },
        orderBy: { name: 'asc' },
        include: { courtPayments: payment },
      }),
    ]);
    const toPayment = (rows: { amountCents: number; paidAt: Date }[]) =>
      rows[0] ? { amountCents: rows[0].amountCents, paidAt: rows[0].paidAt.toISOString() } : null;
    return [
      ...classes.map((c): MonthBill => ({
        kind: 'COURT',
        id: c.id,
        name: c.name,
        category: 'COURT',
        amountCents: courtFeeCents,
        payment: toPayment(c.courtPayments),
      })),
      ...expenses.map((e): MonthBill => ({
        kind: 'EXPENSE',
        id: e.id,
        name: e.name,
        category: e.category,
        amountCents: e.amountCents,
        payment: toPayment(e.payments),
      })),
    ];
  }

  /** Marks a bill as paid in `month` (or corrects the amount/date already registered). */
  async payBill(kind: MonthBill['kind'], id: string, month: string, input: BillPaymentRequest) {
    const target = kind === 'COURT' ? { classId: id } : { expenseId: id };
    const exists =
      kind === 'COURT'
        ? await this.prisma.trainingClass.count({ where: { id } })
        : await this.prisma.expense.count({ where: { id } });
    if (!exists) throw notFound(kind === 'COURT' ? 'trainingClass' : 'expense');
    const data = {
      amountCents: input.amountCents,
      paidAt: input.paidAt ? new Date(input.paidAt) : new Date(),
    };
    const where =
      kind === 'COURT'
        ? { classId_month: { classId: id, month } }
        : { expenseId_month: { expenseId: id, month } };
    return this.prisma.billPayment.upsert({
      where,
      create: { ...target, month, ...data },
      update: data,
    });
  }

  /** Back to "to pay". */
  async unpayBill(kind: MonthBill['kind'], id: string, month: string): Promise<void> {
    const target = kind === 'COURT' ? { classId: id } : { expenseId: id };
    await this.prisma.billPayment.deleteMany({ where: { ...target, month } });
  }

  /**
   * What the month should bring in (fees of active students), what came in (payments of
   * the month), the bills (paid or not), the bank reserve and what is left to withdraw.
   */
  async summary(month: string): Promise<FinanceSummary> {
    const settings = await this.getSettings();
    const [students, payments, bills] = await Promise.all([
      this.prisma.student.findMany({
        where: { active: true },
        select: { id: true, monthlyFeeCents: true },
      }),
      this.prisma.studentPayment.findMany({
        where: { month },
        select: { studentId: true, amountCents: true },
      }),
      this.bills(month, settings.courtFeePerClassCents),
    ]);
    const amounts = (kind: MonthBill['kind']) =>
      bills
        .filter((b) => b.kind === kind)
        .map((b) => ({ amountCents: b.amountCents, paidCents: b.payment?.amountCents ?? null }));
    return {
      month,
      settings,
      bills,
      ...summarizeMonth({
        students,
        payments,
        courtCosts: amounts('COURT'),
        expenses: amounts('EXPENSE'),
        reserveCents: settings.monthlyReserveCents,
      }),
    };
  }
}
