import type { INestApplicationContext } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';
import type { Server, ServerOptions } from 'socket.io';
import type { Env } from '../config/env.js';

/**
 * Socket.IO adapter: applies CORS from env and, when enabled, shares broadcasts
 * across API instances through Redis. With several instances the load balancer
 * needs sticky sessions (or clients restricted to the websocket transport).
 */
export class LiveIoAdapter extends IoAdapter {
  private readonly redisLogger = new Logger(LiveIoAdapter.name);
  private redisAdapter: ReturnType<typeof createAdapter> | undefined;
  private closeRedis: (() => Promise<void>) | undefined;

  constructor(
    app: INestApplicationContext,
    private readonly env: Env,
  ) {
    super(app);
  }

  async connectRedis(): Promise<void> {
    if (!this.env.SOCKET_REDIS_ADAPTER || !this.env.REDIS_URL) return;
    const pub = createClient({ url: this.env.REDIS_URL });
    const sub = pub.duplicate();
    pub.on('error', (e: unknown) => this.redisLogger.error(`Redis pub: ${String(e)}`));
    sub.on('error', (e: unknown) => this.redisLogger.error(`Redis sub: ${String(e)}`));
    await Promise.all([pub.connect(), sub.connect()]);
    this.redisAdapter = createAdapter(pub, sub);
    this.closeRedis = async () => {
      await Promise.allSettled([pub.quit(), sub.quit()]);
    };
    this.redisLogger.log('Socket.IO Redis adapter enabled');
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, {
      ...options,
      cors: { origin: this.env.WEB_ORIGIN, credentials: false },
      // Keep TVs on flaky Wi-Fi connected: detect dead peers within ~45s.
      pingInterval: 20_000,
      pingTimeout: 25_000,
      // Payloads are small JSON; refuse anything large.
      maxHttpBufferSize: 16 * 1024,
      // `path` and other unset fields fall back to socket.io defaults.
    } as ServerOptions) as Server;
    if (this.redisAdapter) server.adapter(this.redisAdapter);
    return server;
  }

  override async close(server: Server): Promise<void> {
    await super.close(server);
    await this.closeRedis?.();
  }
}
