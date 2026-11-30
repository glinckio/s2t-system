import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import {
  ChangeTournamentStatusRequest,
  CourtDivisionsOrderRequest,
  CourtRequest,
  DisplaySettings,
  CreateDivisionRequest,
  CreateTournamentRequest,
  SetFeaturedTournamentRequest,
  UpdateDivisionRequest,
  UpdateTournamentRequest,
  Uuid,
} from '@s2t/shared';
import { Roles } from '../common/decorators.js';
import { CourtsService } from './courts.service.js';
import { DivisionsService } from './divisions.service.js';
import { TournamentsService } from './tournaments.service.js';

const id = { schema: Uuid };

@Roles('ADMIN')
@Controller()
export class TournamentsController {
  constructor(
    private readonly tournaments: TournamentsService,
    private readonly divisions: DivisionsService,
    private readonly courts: CourtsService,
  ) {}

  // ── Tournaments ──
  @Get('tournaments')
  list() {
    return this.tournaments.list();
  }

  @Post('tournaments')
  create(@Body({ schema: CreateTournamentRequest }) body: CreateTournamentRequest) {
    return this.tournaments.create(body);
  }

  @Get('tournaments/:id')
  get(@Param('id', id) tournamentId: string) {
    return this.tournaments.get(tournamentId);
  }

  @Patch('tournaments/:id')
  update(
    @Param('id', id) tournamentId: string,
    @Body({ schema: UpdateTournamentRequest }) body: UpdateTournamentRequest,
  ) {
    return this.tournaments.update(tournamentId, body);
  }

  @Delete('tournaments/:id')
  @HttpCode(204)
  remove(@Param('id', id) tournamentId: string) {
    return this.tournaments.remove(tournamentId);
  }

  @Post('tournaments/:id/status')
  @HttpCode(200)
  changeStatus(
    @Param('id', id) tournamentId: string,
    @Body({ schema: ChangeTournamentStatusRequest }) body: ChangeTournamentStatusRequest,
  ) {
    return this.tournaments.changeStatus(tournamentId, body);
  }

  // ── Divisions ──
  @Get('tournaments/:id/divisions')
  listDivisions(@Param('id', id) tournamentId: string) {
    return this.divisions.list(tournamentId);
  }

  @Post('tournaments/:id/divisions')
  createDivision(
    @Param('id', id) tournamentId: string,
    @Body({ schema: CreateDivisionRequest }) body: CreateDivisionRequest,
  ) {
    return this.divisions.create(tournamentId, body);
  }

  @Patch('divisions/:id')
  updateDivision(
    @Param('id', id) divisionId: string,
    @Body({ schema: UpdateDivisionRequest }) body: UpdateDivisionRequest,
  ) {
    return this.divisions.update(divisionId, body);
  }

  @Delete('divisions/:id')
  @HttpCode(204)
  removeDivision(@Param('id', id) divisionId: string) {
    return this.divisions.remove(divisionId);
  }

  // ── Courts ──
  @Get('tournaments/:id/courts')
  listCourts(@Param('id', id) tournamentId: string) {
    return this.courts.list(tournamentId);
  }

  @Post('tournaments/:id/courts')
  createCourt(
    @Param('id', id) tournamentId: string,
    @Body({ schema: CourtRequest }) body: CourtRequest,
  ) {
    return this.courts.create(tournamentId, body);
  }

  @Put('courts/:id')
  updateCourt(
    @Param('id', id) courtId: string,
    @Body({ schema: CourtRequest }) body: CourtRequest,
  ) {
    return this.courts.update(courtId, body);
  }

  @Delete('courts/:id')
  @HttpCode(204)
  removeCourt(@Param('id', id) courtId: string) {
    return this.courts.remove(courtId);
  }

  @Put('courts/:id/divisions')
  @HttpCode(204)
  orderCourtDivisions(
    @Param('id', id) courtId: string,
    @Body({ schema: CourtDivisionsOrderRequest }) body: CourtDivisionsOrderRequest,
  ) {
    return this.courts.orderDivisions(courtId, body);
  }

  // ── Settings ──
  @Get('settings/featured-tournament')
  async getFeatured() {
    return { tournamentId: await this.tournaments.getFeaturedId() };
  }

  @Get('settings/display')
  getDisplay() {
    return this.tournaments.getDisplay();
  }

  @Put('settings/display')
  setDisplay(@Body({ schema: DisplaySettings }) body: DisplaySettings) {
    return this.tournaments.setDisplay(body);
  }

  @Put('settings/featured-tournament')
  setFeatured(@Body({ schema: SetFeaturedTournamentRequest }) body: SetFeaturedTournamentRequest) {
    return this.tournaments.setFeatured(body.tournamentId);
  }
}
