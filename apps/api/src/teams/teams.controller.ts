import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ChangeTeamStatusRequest,
  CreateTeamRequest,
  ListTeamsQuery,
  UpdateTeamRequest,
  Uuid,
} from '@s2t/shared';
import { CurrentUser, type RequestUser, Roles } from '../common/decorators.js';
import { TeamsService } from './teams.service.js';

const id = { schema: Uuid };

@Roles('ADMIN')
@Controller()
export class TeamsController {
  constructor(private readonly teams: TeamsService) {}

  @Get('divisions/:id/teams')
  list(
    @Param('id', id) divisionId: string,
    @Query({ schema: ListTeamsQuery }) query: ListTeamsQuery,
  ) {
    return this.teams.list(divisionId, query.status);
  }

  @Post('divisions/:id/teams')
  create(
    @Param('id', id) divisionId: string,
    @Body({ schema: CreateTeamRequest }) body: CreateTeamRequest,
    @CurrentUser() user: RequestUser,
  ) {
    return this.teams.create(divisionId, {
      ...body,
      status: body.confirmed ? 'CONFIRMED' : 'PENDING_PAYMENT',
      source: 'ADMIN',
      confirmedById: user.id,
    });
  }

  @Get('teams/:id')
  get(@Param('id', id) teamId: string) {
    return this.teams.get(teamId);
  }

  @Patch('teams/:id')
  update(
    @Param('id', id) teamId: string,
    @Body({ schema: UpdateTeamRequest }) body: UpdateTeamRequest,
  ) {
    return this.teams.update(teamId, body);
  }

  /** Confirm payment (CONFIRMED), cancel, or move back to pending. */
  @Post('teams/:id/status')
  @HttpCode(200)
  changeStatus(
    @Param('id', id) teamId: string,
    @Body({ schema: ChangeTeamStatusRequest }) body: ChangeTeamStatusRequest,
    @CurrentUser() user: RequestUser,
  ) {
    return this.teams.changeStatus(teamId, body, user.id);
  }

  @Delete('teams/:id')
  @HttpCode(204)
  remove(@Param('id', id) teamId: string) {
    return this.teams.remove(teamId);
  }
}
