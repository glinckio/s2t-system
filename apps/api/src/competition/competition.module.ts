import { Module } from '@nestjs/common';
import { CompetitionController } from './competition.controller.js';
import { CompetitionQueriesService } from './competition-queries.service.js';
import { DrawService } from './draw.service.js';
import { KnockoutService } from './knockout.service.js';
import { ScheduleService } from './schedule.service.js';
import { ScoringService } from './scoring.service.js';
import { StandingsService } from './standings.service.js';

@Module({
  controllers: [CompetitionController],
  providers: [
    DrawService,
    KnockoutService,
    ScheduleService,
    ScoringService,
    StandingsService,
    CompetitionQueriesService,
  ],
  exports: [StandingsService, CompetitionQueriesService],
})
export class CompetitionModule {}
