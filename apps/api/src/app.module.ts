import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module.js';
import { BillingModule } from './billing/billing.module.js';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { CompetitionModule } from './competition/competition.module.js';
import { ConfigModule } from './config/config.module.js';
import { EventsModule } from './events/events.module.js';
import { HealthController } from './health/health.controller.js';
import { MessagingModule } from './messaging/messaging.module.js';
import { PostalCodesModule } from './postal-codes/postal-codes.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { PrizesController } from './prizes/prizes.controller.js';
import { PrizesService } from './prizes/prizes.service.js';
import { PublicController } from './public/public.controller.js';
import { PublicService } from './public/public.service.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { StorageModule } from './storage/storage.module.js';
import { ReceiptsModule } from './receipts/receipts.module.js';
import { TrainingModule } from './training/training.module.js';
import { CaptchaService } from './teams/captcha.service.js';
import { TeamsController } from './teams/teams.controller.js';
import { TeamsService } from './teams/teams.service.js';
import { UsersController } from './users/users.controller.js';
import { UsersService } from './users/users.service.js';
import { CourtsService } from './tournaments/courts.service.js';
import { DivisionsService } from './tournaments/divisions.service.js';
import { TournamentsController } from './tournaments/tournaments.controller.js';
import { TournamentsService } from './tournaments/tournaments.service.js';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    StorageModule,
    // Default limit for every route; sensitive routes override with @Throttle.
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 300 }] }),
    AuthModule,
    EventsModule,
    CompetitionModule,
    PostalCodesModule,
    RealtimeModule,
    TrainingModule,
    ReceiptsModule,
    MessagingModule,
    BillingModule,
  ],
  controllers: [
    HealthController,
    TournamentsController,
    TeamsController,
    PublicController,
    UsersController,
    PrizesController,
  ],
  providers: [
    TournamentsService,
    DivisionsService,
    CourtsService,
    TeamsService,
    CaptchaService,
    PublicService,
    UsersService,
    PrizesService,
    // AuthGuard and HttpThrottlerGuard are registered globally by AuthModule (in that order).
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
