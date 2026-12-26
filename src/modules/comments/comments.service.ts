import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import {
  HistoryEventType,
  OccurrenceStatus,
} from '../../generated/prisma/enums.js';

import { PrismaService } from '../../database/prisma/prisma.service.js';
import { CreateCommentDto } from './dto/create-comment.dto.js';

import type { AuthenticatedUser } from '../auth/auth.types.js';

@Injectable()
export class CommentsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    occurrenceId: number,
    dto: CreateCommentDto,
    user: AuthenticatedUser,
  ) {
    if (!Number.isSafeInteger(occurrenceId) || occurrenceId <= 0) {
      throw new BadRequestException('ID da ocorrência inválido.');
    }

    if (user.role !== 'SOLICITANTE') {
      throw new ForbiddenException(
        'Somente solicitantes podem comentar nas ocorrências.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const occurrence = await tx.occurrence.findUnique({
        where: {
          id: occurrenceId,
        },
        select: {
          id: true,
          createdById: true,
          status: true,
        },
      });

      if (!occurrence) {
        throw new NotFoundException('Ocorrência não encontrada.');
      }

      if (occurrence.createdById !== user.id) {
        throw new ForbiddenException(
          'Você só pode comentar nas suas próprias ocorrências.',
        );
      }

      const isFinalized =
        occurrence.status === OccurrenceStatus.concluido ||
        occurrence.status === OccurrenceStatus.cancelado;

      if (isFinalized) {
        throw new ConflictException(
          'Não é permitido comentar em ocorrências finalizadas.',
        );
      }

      const comment = dto.comment.trim();

      const event = await tx.historyEvent.create({
        data: {
          occurrenceId,
          authorId: user.id,
          type: HistoryEventType.comment_added,

          authorNameSnapshot: user.name,
          authorRoleSnapshot: user.role,

          description: `[SOLICITANTE] ${comment}`,

          metadata: {
            comment,
          },
        },
      });

      const { authorNameSnapshot, authorRoleSnapshot, ...eventData } = event;

      return {
        ...eventData,
        authorSnapshot: {
          name: authorNameSnapshot,
          role: authorRoleSnapshot,
        },
      };
    });
  }
}
