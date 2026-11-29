import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { CreateUserRequest, UpdateUserRequest, Uuid } from '@s2t/shared';
import { CurrentUser, type RequestUser, Roles } from '../common/decorators.js';
import { UsersService } from './users.service.js';

@Roles('ADMIN')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list() {
    return this.users.list();
  }

  @Post()
  create(@Body({ schema: CreateUserRequest }) body: CreateUserRequest) {
    return this.users.create(body);
  }

  @Patch(':id')
  update(
    @Param('id', { schema: Uuid }) id: string,
    @Body({ schema: UpdateUserRequest }) body: UpdateUserRequest,
    @CurrentUser() actor: RequestUser,
  ) {
    return this.users.update(id, body, actor.id);
  }
}
