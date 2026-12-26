import { Controller, Get, UseGuards } from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';

import { DashboardService } from './dashboard.service.js';

@Controller('admin/statistics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('GESTOR')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  getStatistics() {
    return this.dashboardService.getStatistics();
  }
}
