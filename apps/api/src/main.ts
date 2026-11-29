// Must stay the first import: error monitoring loads before the app.
import './instrument.js';
import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { ENV, type Env } from './config/env.js';
import { setupApp } from './setup-app.js';

async function bootstrap() {
  // apps/api/.env is loaded by instrument.ts (local dev); in production vars come from the host.
  // LOG_FORMAT=json → one JSON object per line, for the host's log search.
  const logger = new ConsoleLogger({ json: process.env['LOG_FORMAT'] === 'json' });
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger });
  const env = app.get<Env>(ENV);
  await setupApp(app, env);
  app.enableShutdownHooks();
  await app.listen(env.PORT);
}
await bootstrap();
