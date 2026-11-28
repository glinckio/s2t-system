import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { ENV, type Env } from './config/env.js';
import { setupApp } from './setup-app.js';

async function bootstrap() {
  // Loads apps/api/.env in local dev; in production vars come from the host.
  try {
    process.loadEnvFile();
  } catch {
    // no .env file: rely on process environment
  }
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const env = app.get<Env>(ENV);
  await setupApp(app, env);
  app.enableShutdownHooks();
  await app.listen(env.PORT);
}
await bootstrap();
