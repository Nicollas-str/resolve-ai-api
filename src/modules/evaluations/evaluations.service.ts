import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  HistoryEventType,
  OccurrenceStatus,
} from '../../generated/prisma/enums.js';

import { PrismaService } from '../../database/prisma/prisma.service.js';
import { CreateEvaluationDto } from './dto/create-evaluation.dto.js';

import type { AuthenticatedUser } from '../auth/auth.types.js';

@Injectable()
export class EvaluationsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    occurrenceId: number,
    dto: CreateEvaluationDto,
    user: AuthenticatedUser,
  ) {
    if (!Number.isSafeInteger(occurrenceId) || occurrenceId <= 0) {
      throw new BadRequestException('ID da ocorrência inválido.');
    }

    if (user.role !== 'SOLICITANTE') {
      throw new ForbiddenException(
        'Somente solicitantes podem avaliar ocorrências.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.occurrence.findUnique({
        where: { id: occurrenceId },
        select: {
          id: true,
          createdById: true,
          status: true,
          evaluated: true,
          version: true,
        },
      });

      if (!current) {
        throw new NotFoundException('Ocorrência não encontrada.');
      }

      if (current.createdById !== user.id) {
        throw new ForbiddenException(
          'Você só pode avaliar suas próprias ocorrências.',
        );
      }

      const isFinalized =
        current.status === OccurrenceStatus.concluido ||
        current.status === OccurrenceStatus.cancelado;

      if (!isFinalized) {
        throw new ConflictException(
          'Somente ocorrências concluídas ou canceladas podem ser avaliadas.',
        );
      }

      if (current.evaluated) {
        throw new ConflictException('Esta ocorrência já foi avaliada.');
      }

      // Atualização condicional: somente uma avaliação pode vencer.
      const result = await tx.occurrence.updateMany({
        where: {
          id: occurrenceId,
          createdById: user.id,
          status: current.status,
          evaluated: false,
          version: current.version,
        },
        data: {
          evaluated: true,
          rating: dto.rating,
          evaluationComment: dto.comment ?? null,
          version: {
            increment: 1,
          },
        },
      });

      if (result.count !== 1) {
        throw new ConflictException(
          'A ocorrência foi modificada. Atualize os dados e tente novamente.',
        );
      }

      // Registra a avaliação no histórico.
      const event = await tx.historyEvent.create({
        data: {
          occurrenceId,
          authorId: user.id,
          type: HistoryEventType.evaluated,
          authorNameSnapshot: user.name,
          authorRoleSnapshot: user.role,
          description: 'Avaliação registrada pelo solicitante.',
          metadata: {
            rating: dto.rating,
            ...(dto.comment ? { comment: dto.comment } : {}),
          },
        },
      });

      const occurrence = await tx.occurrence.findUniqueOrThrow({
        where: { id: occurrenceId },
      });

      const { authorNameSnapshot, authorRoleSnapshot, ...historyEvent } = event;

      return {
        occurrence,
        changed: true,
        history: [
          {
            ...historyEvent,
            authorSnapshot: {
              name: authorNameSnapshot,
              role: authorRoleSnapshot,
            },
          },
        ],
      };
    });
  }
}
