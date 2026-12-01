import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { hashPassword } from '../src/auth/password.js';
import { ENV, type Env } from '../src/config/env.js';
import type { UserRole } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { setupApp } from '../src/setup-app.js';

export interface TestContext {
  app: INestApplication<App>;
  prisma: PrismaService;
  http: () => ReturnType<typeof request>;
}

export async function createTestApp(): Promise<TestContext> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  await setupApp(app, app.get<Env>(ENV));
  await app.init();
  return {
    app,
    prisma: app.get(PrismaService),
    http: () => request(app.getHttpServer()),
  };
}

/** Empties every table (keeps migrations). */
export async function resetDatabase(prisma: PrismaService): Promise<void> {
  const rows = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (rows.length === 0) return;
  const tables = rows.map((r) => `"public"."${r.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
}

export const TEST_PASSWORD = 'test-password-123';

export async function createUser(prisma: PrismaService, role: UserRole = 'ADMIN', email?: string) {
  return prisma.user.create({
    data: {
      email: email ?? `${role.toLowerCase()}-${Date.now()}@test.local`,
      name: role,
      role,
      passwordHash: await hashPassword(TEST_PASSWORD),
    },
  });
}

/** Logged-in supertest agent (keeps cookies between requests). */
export async function loginAgent(ctx: TestContext, role: UserRole = 'ADMIN') {
  const user = await createUser(ctx.prisma, role);
  const agent = request.agent(ctx.app.getHttpServer());
  await agent
    .post('/api/auth/login')
    .send({ email: user.email, password: TEST_PASSWORD })
    .expect(200);
  return { agent, user };
}

/** A banner URL inside the test bucket (divisions require one). */
export const BANNER_URL = 'http://localhost:9020/s2t-test/division-banner/2027/banner.webp';

export const divisionRules = {
  maxReserves: 2,
  format: 'ROUND_ROBIN',
  maxTeams: 16,
  groupMatchRules: { bestOf: 1, tieBreakPoints: 21 },
};

export const contact = { name: 'Responsável', phone: '(48) 99999-0000' };
