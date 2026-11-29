import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import {
  ManualScoreRequest,
  PointRequest,
  ReopenRequest,
  ScheduleRequest,
  UndoRequest,
  Uuid,
  VersionRequest,
  WalkoverRequest,
} from '@s2t/shared';
import { CurrentUser, type RequestUser, Roles } from '../common/decorators.js';
import { CompetitionQueriesService } from './competition-queries.service.js';
import { DrawService } from './draw.service.js';
import { KnockoutService } from './knockout.service.js';
import { ScheduleService } from './schedule.service.js';
import { ScoringService } from './scoring.service.js';

const id = { schema: Uuid };

@Controller()
export class CompetitionController {
  constructor(
    private readonly draw: DrawService,
    private readonly knockout: KnockoutService,
    private readonly schedule: ScheduleService,
    private readonly scoring: ScoringService,
    private readonly queries: CompetitionQueriesService,
  ) {}

  // ── Draw & bracket (admin) ──
  @Roles('ADMIN')
  @Post('divisions/:id/draw')
  @HttpCode(204)
  generateDraw(@Param('id', id) divisionId: string) {
    return this.draw.generate(divisionId);
  }

  @Roles('ADMIN')
  @Delete('divisions/:id/draw')
  @HttpCode(204)
  removeDraw(@Param('id', id) divisionId: string) {
    return this.draw.remove(divisionId);
  }

  @Roles('ADMIN')
  @Post('divisions/:id/knockout')
  @HttpCode(204)
  generateKnockout(@Param('id', id) divisionId: string) {
    return this.knockout.generate(divisionId);
  }

  @Roles('ADMIN')
  @Delete('divisions/:id/knockout')
  @HttpCode(204)
  removeKnockout(@Param('id', id) divisionId: string) {
    return this.knockout.remove(divisionId);
  }

  @Roles('ADMIN')
  @Get('divisions/:id/competition')
  divisionCompetition(@Param('id', id) divisionId: string) {
    return this.queries.division(divisionId);
  }

  // ── Schedule (admin) ──
  @Roles('ADMIN')
  @Get('tournaments/:id/matches')
  tournamentMatches(@Param('id', id) tournamentId: string) {
    return this.queries.tournamentMatches(tournamentId);
  }

  @Roles('ADMIN')
  @Post('tournaments/:id/schedule')
  @HttpCode(204)
  applySchedule(
    @Param('id', id) tournamentId: string,
    @Body({ schema: ScheduleRequest }) body: ScheduleRequest,
  ) {
    return this.schedule.apply(tournamentId, body);
  }

  // ── Scoring (admin + scorekeeper) ──
  @Roles('ADMIN', 'SCOREKEEPER')
  @Get('scorekeeper/matches')
  scorekeeperMatches(@CurrentUser() user: RequestUser) {
    return this.queries.scorekeeperMatches(user);
  }

  @Roles('ADMIN', 'SCOREKEEPER')
  @Get('scorekeeper/matches/:id')
  scorekeeperMatch(@Param('id', id) matchId: string) {
    return this.queries.scorekeeperMatch(matchId);
  }

  @Roles('ADMIN', 'SCOREKEEPER')
  @Get('matches/:id')
  match(@Param('id', id) matchId: string) {
    return this.queries.match(matchId);
  }

  @Roles('ADMIN', 'SCOREKEEPER')
  @Post('matches/:id/start')
  @HttpCode(200)
  start(
    @Param('id', id) matchId: string,
    @Body({ schema: VersionRequest }) body: VersionRequest,
    @CurrentUser() user: RequestUser,
  ) {
    return this.scoring.start(matchId, body, user);
  }

  @Roles('ADMIN', 'SCOREKEEPER')
  @Post('matches/:id/unstart')
  @HttpCode(200)
  unstart(
    @Param('id', id) matchId: string,
    @Body({ schema: VersionRequest }) body: VersionRequest,
    @CurrentUser() user: RequestUser,
  ) {
    return this.scoring.unstart(matchId, body, user);
  }

  @Roles('ADMIN', 'SCOREKEEPER')
  @Post('matches/:id/points')
  @HttpCode(200)
  point(
    @Param('id', id) matchId: string,
    @Body({ schema: PointRequest }) body: PointRequest,
    @CurrentUser() user: RequestUser,
  ) {
    return this.scoring.point(matchId, body, user);
  }

  @Roles('ADMIN', 'SCOREKEEPER')
  @Post('matches/:id/undo')
  @HttpCode(200)
  undo(
    @Param('id', id) matchId: string,
    @Body({ schema: UndoRequest }) body: UndoRequest,
    @CurrentUser() user: RequestUser,
  ) {
    return this.scoring.undo(matchId, body, user);
  }

  // ── Admin overrides (audited) ──
  @Roles('ADMIN')
  @Post('matches/:id/walkover')
  @HttpCode(200)
  walkover(
    @Param('id', id) matchId: string,
    @Body({ schema: WalkoverRequest }) body: WalkoverRequest,
    @CurrentUser() user: RequestUser,
  ) {
    return this.scoring.walkover(matchId, body, user);
  }

  @Roles('ADMIN')
  @Post('matches/:id/score')
  @HttpCode(200)
  manualScore(
    @Param('id', id) matchId: string,
    @Body({ schema: ManualScoreRequest }) body: ManualScoreRequest,
    @CurrentUser() user: RequestUser,
  ) {
    return this.scoring.manualScore(matchId, body, user);
  }

  @Roles('ADMIN')
  @Post('matches/:id/reset')
  @HttpCode(200)
  reset(
    @Param('id', id) matchId: string,
    @Body({ schema: ReopenRequest }) body: ReopenRequest,
    @CurrentUser() user: RequestUser,
  ) {
    return this.scoring.reset(matchId, body, user);
  }
}
