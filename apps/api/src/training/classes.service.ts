import { Injectable } from '@nestjs/common';
import type { TrainingClass, TrainingClassRequest } from '@s2t/shared';
import { PrismaService } from '../prisma/prisma.service.js';

/** Weekly training classes ("turmas") at the partner venue. */
@Injectable()
export class ClassesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<TrainingClass[]> {
    const rows = await this.prisma.trainingClass.findMany({
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
      include: { _count: { select: { students: { where: { student: { active: true } } } } } },
    });
    return rows.map(({ _count, ...row }) => toDto(row, _count.students));
  }

  async create(input: TrainingClassRequest) {
    return toDto(await this.prisma.trainingClass.create({ data: input }), 0);
  }

  async update(id: string, input: TrainingClassRequest) {
    const row = await this.prisma.trainingClass.update({
      where: { id },
      data: input,
      include: { _count: { select: { students: { where: { student: { active: true } } } } } },
    });
    const { _count, ...rest } = row;
    return toDto(rest, _count.students);
  }

  /** Removes the class and its enrollments; students and their payments stay. */
  async remove(id: string): Promise<void> {
    await this.prisma.trainingClass.delete({ where: { id } });
  }
}

type Row = Omit<TrainingClass, 'studentCount' | 'createdAt' | 'updatedAt'> & {
  createdAt: Date;
  updatedAt: Date;
};

const toDto = (row: Row, studentCount: number): TrainingClass => ({
  ...row,
  studentCount,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});
