import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';

import { UsersController } from './users.controller.js';
import { AdminUsersController } from './admin-users.controller.js';
import { UsersService } from './users.service.js';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';

@Module({
  imports: [AuthModule],
  controllers: [UsersController, AdminUsersController],
  providers: [UsersService, JwtAuthGuard, RolesGuard],
  exports: [UsersService],
})
export class UsersModule {}
