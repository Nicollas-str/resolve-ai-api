import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';

import type { RequestWithUser } from '../auth/auth.types.js';

import { CreateEvaluationDto } from './dto/create-evaluation.dto.js';
import { EvaluationsService } from './evaluations.service.js';

@Controller('occurrences/:id/evaluation')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EvaluationsController {
  constructor(private readonly evaluationsService: EvaluationsService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @Roles('SOLICITANTE')
  create(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateEvaluationDto,
    @Req() request: RequestWithUser,
  ) {
    return this.evaluationsService.create(id, dto, request.user);
  }
}
