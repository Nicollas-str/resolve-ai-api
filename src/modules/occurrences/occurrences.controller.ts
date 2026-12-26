import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';

import type { RequestWithUser } from '../auth/auth.types.js';

import { CreateOccurrenceDto } from './dto/create-occurrence.dto.js';
import { ListOccurrencesQueryDto } from './dto/list-occurrences-query.dto.js';
import { OccurrencesService } from './occurrences.service.js';
import { AssumeOccurrenceDto } from './dto/assume-occurrence.dto.js';
import { CancelOccurrenceDto } from './dto/cancel-occurrence.dto.js';
import { UpdateOccurrenceAttendanceDto } from './dto/update-occurrence-attendance.dto.js';

@Controller('occurrences')
@UseGuards(JwtAuthGuard)
export class OccurrencesController {
  constructor(private readonly occurrencesService: OccurrencesService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles('SOLICITANTE')
  create(@Body() dto: CreateOccurrenceDto, @Req() request: RequestWithUser) {
    return this.occurrencesService.create(dto, request.user);
  }

  @Get()
  @UseGuards(RolesGuard)
  @Roles('SOLICITANTE')
  findMine(
    @Query() filters: ListOccurrencesQueryDto,
    @Req() request: RequestWithUser,
  ) {
    return this.occurrencesService.findMine(request.user.id, filters);
  }

  @Get(':id/history')
  findHistory(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: RequestWithUser,
  ) {
    return this.occurrencesService.findHistory(id, request.user);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: RequestWithUser,
  ) {
    return this.occurrencesService.findOne(id, request.user);
  }

  @Post(':id/assumption')
  @UseGuards(RolesGuard)
  @Roles('GESTOR')
  assume(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssumeOccurrenceDto,
    @Req() request: RequestWithUser,
  ) {
    return this.occurrencesService.assume(id, dto, request.user);
  }

  @Post(':id/cancellation')
  @UseGuards(RolesGuard)
  @Roles('GESTOR')
  cancelDuringTriage(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CancelOccurrenceDto,
    @Req() request: RequestWithUser,
  ) {
    return this.occurrencesService.cancelDuringTriage(id, dto, request.user);
  }

  @Patch(':id/attendance')
  @UseGuards(RolesGuard)
  @Roles('GESTOR')
  updateAttendance(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOccurrenceAttendanceDto,
    @Req() request: RequestWithUser,
  ) {
    return this.occurrencesService.updateAttendance(id, dto, request.user);
  }
}
