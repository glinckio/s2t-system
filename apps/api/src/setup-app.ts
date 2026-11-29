import { type INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import type { Env } from './config/env.js';
import { requestLogger } from './common/request-logger.js';
import { LiveIoAdapter } from './realtime/live-io.adapter.js';

/** Shared HTTP + WebSocket setup for main.ts and e2e tests, so tests exercise the real pipeline. */
export async function setupApp(app: INestApplication, env: Env): Promise<void> {
  const express = app as NestExpressApplication;
  if (env.TRUST_PROXY > 0) express.set('trust proxy', env.TRUST_PROXY);
  express.disable('x-powered-by');

  app.use(requestLogger);
  app.use(helmet());
  app.use(cookieParser());
  app.setGlobalPrefix('api', { exclude: ['health', 'health/ready'] });
  app.enableCors({ origin: env.WEB_ORIGIN, credentials: true });
  app.useGlobalPipes(new StandardSchemaValidationPipe());

  const adapter = new LiveIoAdapter(app, env);
  await adapter.connectRedis();
  app.useWebSocketAdapter(adapter);
}
