import { Controller, Get, UseGuards } from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';

import { UsersService } from './users.service.js';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('GESTOR')
export class AdminUsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('assignable-users')
  findAssignableUsers() {
    return this.usersService.findAssignableUsers();
  }
}
