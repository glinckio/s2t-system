import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { PrizeRequest, Uuid } from '@s2t/shared';
import { Roles } from '../common/decorators.js';
import { PrizesService } from './prizes.service.js';

const id = { schema: Uuid };

@Roles('ADMIN')
@Controller()
export class PrizesController {
  constructor(private readonly prizes: PrizesService) {}

  @Get('tournaments/:id/prizes')
  list(@Param('id', id) tournamentId: string) {
    return this.prizes.list(tournamentId);
  }

  @Get('tournaments/:id/prizes/pool')
  pool(@Param('id', id) tournamentId: string) {
    return this.prizes.pool(tournamentId);
  }

  @Post('tournaments/:id/prizes')
  create(
    @Param('id', id) tournamentId: string,
    @Body({ schema: PrizeRequest }) body: PrizeRequest,
  ) {
    return this.prizes.create(tournamentId, body);
  }

  @Put('prizes/:id')
  update(@Param('id', id) prizeId: string, @Body({ schema: PrizeRequest }) body: PrizeRequest) {
    return this.prizes.update(prizeId, body);
  }

  @Delete('prizes/:id')
  @HttpCode(204)
  remove(@Param('id', id) prizeId: string) {
    return this.prizes.remove(prizeId);
  }

  @Post('prizes/:id/draw')
  @HttpCode(200)
  draw(@Param('id', id) prizeId: string) {
    return this.prizes.draw(prizeId);
  }

  @Delete('prizes/:id/draw')
  undoDraw(@Param('id', id) prizeId: string) {
    return this.prizes.undoDraw(prizeId);
  }
}
