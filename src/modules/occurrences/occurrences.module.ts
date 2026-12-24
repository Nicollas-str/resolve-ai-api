import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';

import { OccurrencesController } from './occurrences.controller.js';
import { AdminOccurrencesController } from './admin-occurrences.controller.js';
import { OccurrencesService } from './occurrences.service.js';

@Module({
  imports: [AuthModule],
  controllers: [OccurrencesController, AdminOccurrencesController],
  providers: [OccurrencesService, JwtAuthGuard, RolesGuard],
  exports: [OccurrencesService],
})
export class OccurrencesModule {}
