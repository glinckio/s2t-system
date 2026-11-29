import { Body, Controller, Get, Ip, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PublicRegistrationRequest, Slug } from '@s2t/shared';
import { Public } from '../common/decorators.js';
import { PublicService } from './public.service.js';

const PUBLIC_READ_LIMIT = 3000;

@Public()
@Controller('public')
export class PublicController {
  constructor(private readonly publicService: PublicService) {}

  /**
   * Spectators at the venue share one IP (same Wi-Fi): each screen polls every 60 s and
   * refetches on reconnect, so reads get a much higher per-IP budget than the default.
   */
  @Throttle({ default: { ttl: 60_000, limit: PUBLIC_READ_LIMIT } })
  @Get('featured')
  featured() {
    return this.publicService.featured();
  }

  @Throttle({ default: { ttl: 60_000, limit: PUBLIC_READ_LIMIT } })
  @Get('tournaments/:slug')
  bySlug(@Param('slug', { schema: Slug }) slug: string) {
    return this.publicService.bySlug(slug);
  }

  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post('tournaments/:slug/registrations')
  register(
    @Param('slug', { schema: Slug }) slug: string,
    @Body({ schema: PublicRegistrationRequest }) body: PublicRegistrationRequest,
    @Ip() ip: string,
  ) {
    return this.publicService.register(slug, body, ip);
  }
}
