import { Body, Controller, Get, Ip, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PublicRegistrationRequest, Slug } from '@s2t/shared';
import { Public } from '../common/decorators.js';
import { PublicService } from './public.service.js';

@Public()
@Controller('public')
export class PublicController {
  constructor(private readonly publicService: PublicService) {}

  @Get('featured')
  featured() {
    return this.publicService.featured();
  }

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
