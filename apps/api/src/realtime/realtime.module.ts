import { Module } from '@nestjs/common';
import { LiveGateway } from './live.gateway.js';
import { LivePublisher } from './live.publisher.js';

@Module({
  providers: [LiveGateway, LivePublisher],
  exports: [LivePublisher],
})
export class RealtimeModule {}
