import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import {
  BillPaymentRequest,
  ExpenseRequest,
  FinanceSettings,
  MonthKey,
  StudentPaymentRequest,
  StudentRequest,
  TrainingClassRequest,
  Uuid,
} from '@s2t/shared';
import { z } from 'zod';
import { Roles } from '../common/decorators.js';
import { ClassesService } from './classes.service.js';
import { FinanceService } from './finance.service.js';
import { StudentsService } from './students.service.js';

const id = { schema: Uuid };
const month = { schema: MonthKey };
const MonthQuery = z.object({ month: MonthKey });
type MonthQuery = z.infer<typeof MonthQuery>;

/** Training classes, students, monthly fees and bookkeeping (admin only). */
@Roles('ADMIN')
@Controller()
export class TrainingController {
  constructor(
    private readonly classes: ClassesService,
    private readonly students: StudentsService,
    private readonly finance: FinanceService,
  ) {}

  // ── Classes ──
  @Get('training-classes')
  listClasses() {
    return this.classes.list();
  }

  @Post('training-classes')
  createClass(@Body({ schema: TrainingClassRequest }) body: TrainingClassRequest) {
    return this.classes.create(body);
  }

  @Put('training-classes/:id')
  updateClass(
    @Param('id', id) classId: string,
    @Body({ schema: TrainingClassRequest }) body: TrainingClassRequest,
  ) {
    return this.classes.update(classId, body);
  }

  @Delete('training-classes/:id')
  @HttpCode(204)
  removeClass(@Param('id', id) classId: string) {
    return this.classes.remove(classId);
  }

  // ── Students ──
  @Get('students')
  listStudents() {
    return this.students.list();
  }

  @Post('students')
  createStudent(@Body({ schema: StudentRequest }) body: StudentRequest) {
    return this.students.create(body);
  }

  @Put('students/:id')
  updateStudent(
    @Param('id', id) studentId: string,
    @Body({ schema: StudentRequest }) body: StudentRequest,
  ) {
    return this.students.update(studentId, body);
  }

  @Delete('students/:id')
  @HttpCode(204)
  removeStudent(@Param('id', id) studentId: string) {
    return this.students.remove(studentId);
  }

  // ── Monthly fees ──
  @Get('student-payments')
  listPayments(@Query({ schema: MonthQuery }) query: MonthQuery) {
    return this.students.payments(query.month);
  }

  @Put('students/:id/payments/:month')
  pay(
    @Param('id', id) studentId: string,
    @Param('month', month) paymentMonth: string,
    @Body({ schema: StudentPaymentRequest }) body: StudentPaymentRequest,
  ) {
    return this.students.pay(studentId, paymentMonth, body);
  }

  @Delete('students/:id/payments/:month')
  @HttpCode(204)
  unpay(@Param('id', id) studentId: string, @Param('month', month) paymentMonth: string) {
    return this.students.unpay(studentId, paymentMonth);
  }

  /** Payment checked against the bank statement. */
  @Post('students/:id/payments/:month/verify')
  verifyPayment(@Param('id', id) studentId: string, @Param('month', month) paymentMonth: string) {
    return this.students.verify(studentId, paymentMonth);
  }

  // ── Bookkeeping ──
  @Get('expenses')
  listExpenses() {
    return this.finance.expenses();
  }

  @Post('expenses')
  createExpense(@Body({ schema: ExpenseRequest }) body: ExpenseRequest) {
    return this.finance.createExpense(body);
  }

  @Put('expenses/:id')
  updateExpense(
    @Param('id', id) expenseId: string,
    @Body({ schema: ExpenseRequest }) body: ExpenseRequest,
  ) {
    return this.finance.updateExpense(expenseId, body);
  }

  @Delete('expenses/:id')
  @HttpCode(204)
  removeExpense(@Param('id', id) expenseId: string) {
    return this.finance.removeExpense(expenseId);
  }

  @Put('expenses/:id/payments/:month')
  payExpense(
    @Param('id', id) expenseId: string,
    @Param('month', month) billMonth: string,
    @Body({ schema: BillPaymentRequest }) body: BillPaymentRequest,
  ) {
    return this.finance.payBill('EXPENSE', expenseId, billMonth, body);
  }

  @Delete('expenses/:id/payments/:month')
  @HttpCode(204)
  unpayExpense(@Param('id', id) expenseId: string, @Param('month', month) billMonth: string) {
    return this.finance.unpayBill('EXPENSE', expenseId, billMonth);
  }

  @Put('training-classes/:id/court-payments/:month')
  payCourt(
    @Param('id', id) classId: string,
    @Param('month', month) billMonth: string,
    @Body({ schema: BillPaymentRequest }) body: BillPaymentRequest,
  ) {
    return this.finance.payBill('COURT', classId, billMonth, body);
  }

  @Delete('training-classes/:id/court-payments/:month')
  @HttpCode(204)
  unpayCourt(@Param('id', id) classId: string, @Param('month', month) billMonth: string) {
    return this.finance.unpayBill('COURT', classId, billMonth);
  }

  @Get('finance/settings')
  getSettings() {
    return this.finance.getSettings();
  }

  @Put('finance/settings')
  setSettings(@Body({ schema: FinanceSettings }) body: FinanceSettings) {
    return this.finance.setSettings(body);
  }

  @Get('finance/summary')
  summary(@Query({ schema: MonthQuery }) query: MonthQuery) {
    return this.finance.summary(query.month);
  }
}
