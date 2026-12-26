import {
  Body,
  Controller,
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

import { CreateCommentDto } from './dto/create-comment.dto.js';
import { CommentsService } from './comments.service.js';

@Controller('occurrences/:occurrenceId/comments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Post()
  @Roles('SOLICITANTE')
  create(
    @Param('occurrenceId', ParseIntPipe) occurrenceId: number,
    @Body() dto: CreateCommentDto,
    @Req() request: RequestWithUser,
  ) {
    return this.commentsService.create(occurrenceId, dto, request.user);
  }
}
