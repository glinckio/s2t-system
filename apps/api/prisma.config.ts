import { defineConfig } from 'prisma/config';

try {
  process.loadEnvFile();
} catch {
  // no .env file: rely on process environment (CI / production)
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env['DATABASE_URL'] ?? '',
  },
});
