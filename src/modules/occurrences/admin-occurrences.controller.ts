import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { RequestWithUser } from '../auth/auth.types.js';

import { OccurrencesService } from './occurrences.service.js';
import { ReviewOccurrencesQueryDto } from './dto/review-occurrences-query.dto.js';
import { MyAttendancesQueryDto } from './dto/my-attendances-query.dto.js';

import { AdminOccurrencesQueryDto } from './dto/admin-occurrences-query.dto.js';
import { FinishedOccurrencesQueryDto } from './dto/finished-occurrences-query.dto.js';
import { RecentOccurrencesQueryDto } from './dto/recent-occurrences-query.dto.js';

@Controller('admin/occurrences')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('GESTOR')
export class AdminOccurrencesController {
  constructor(private readonly occurrencesService: OccurrencesService) {}

  @Get('review')
  findReviewQueue(@Query() filters: ReviewOccurrencesQueryDto) {
    return this.occurrencesService.findReviewQueue(filters);
  }

  @Get('mine')
  findMyAttendances(
    @Query() filters: MyAttendancesQueryDto,
    @Req() request: RequestWithUser,
  ) {
    return this.occurrencesService.findMyAttendances(request.user.id, filters);
  }

  @Get()
  findAll(@Query() filters: AdminOccurrencesQueryDto) {
    return this.occurrencesService.findAllAdmin(filters);
  }

  @Get('finished')
  findFinished(@Query() filters: FinishedOccurrencesQueryDto) {
    return this.occurrencesService.findFinished(filters);
  }

  @Get('recent')
  findRecent(@Query() filters: RecentOccurrencesQueryDto) {
    return this.occurrencesService.findRecent(filters);
  }
}
