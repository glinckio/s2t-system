import { Module } from '@nestjs/common';
import { ClassesService } from './classes.service.js';
import { FinanceService } from './finance.service.js';
import { StudentsService } from './students.service.js';
import { TrainingController } from './training.controller.js';

/** Training classes, students, monthly fees and bookkeeping. */
@Module({
  controllers: [TrainingController],
  providers: [ClassesService, StudentsService, FinanceService],
})
export class TrainingModule {}
