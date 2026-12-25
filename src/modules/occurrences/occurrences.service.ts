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
  Priority,
} from '../../generated/prisma/enums.js';

import { PrismaService } from '../../database/prisma/prisma.service.js';
import { CreateOccurrenceDto } from './dto/create-occurrence.dto.js';
import { ListOccurrencesQueryDto } from './dto/list-occurrences-query.dto.js';
import { AssumeOccurrenceDto } from './dto/assume-occurrence.dto.js';
import { ReviewOccurrencesQueryDto } from './dto/review-occurrences-query.dto.js';
import { MyAttendancesQueryDto } from './dto/my-attendances-query.dto.js';

import type { AuthenticatedUser } from '../auth/auth.types.js';
import {
  ACTIVE_STATUSES,
  CATEGORY_LABELS,
  FINAL_STATUSES,
} from './constants/occurrences.constants.js';
import { CancelOccurrenceDto } from './dto/cancel-occurrence.dto.js';

@Injectable()
export class OccurrencesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateOccurrenceDto, user: AuthenticatedUser) {
    return this.prisma.$transaction(async (tx) => {
      const occurrence = await tx.occurrence.create({
        data: {
          title: dto.title,
          description: dto.description,
          category: dto.category,
          location: dto.location,
          photoDataUrl: dto.photoDataUrl ?? null,

          status: OccurrenceStatus.analise_pendente,
          priority: null,
          responsableId: null,
          createdById: user.id,
          evaluated: false,
        },
      });

      const initialEvent = await tx.historyEvent.create({
        data: {
          occurrenceId: occurrence.id,
          authorId: user.id,
          type: HistoryEventType.occurrence_created,
          authorNameSnapshot: user.name,
          authorRoleSnapshot: user.role,
          description: 'Solicitação registrada',
          metadata: {
            initialStatus: OccurrenceStatus.analise_pendente,
          },
        },
      });

      return {
        ...occurrence,
        history: [this.serializeHistoryEvent(initialEvent)],
      };
    });
  }

  async findMine(userId: number, filters: ListOccurrencesQueryDto) {
    const now = new Date();

    const where = {
      createdById: userId,

      ...(filters.status ? { status: filters.status as OccurrenceStatus } : {}),

      ...(filters.priority ? { priority: filters.priority as Priority } : {}),

      ...(filters.period
        ? {
            createdAt: {
              gte: new Date(
                now.getTime() - filters.period * 24 * 60 * 60 * 1000,
              ),
              lte: now,
            },
          }
        : {}),
    };

    const occurrences = await this.prisma.occurrence.findMany({
      where,
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!filters.search) {
      return occurrences;
    }

    return this.filterBySearch(occurrences, filters.search);
  }

  async findOne(id: number, user: AuthenticatedUser) {
    this.validateId(id);

    const occurrence = await this.prisma.occurrence.findUnique({
      where: { id },
    });

    if (!occurrence) {
      throw new NotFoundException('Ocorrência não encontrada.');
    }

    if (user.role === 'SOLICITANTE') {
      if (occurrence.createdById !== user.id) {
        throw new NotFoundException('Ocorrência não encontrada.');
      }

      return occurrence;
    }

    const isReviewable =
      occurrence.status === OccurrenceStatus.analise_pendente &&
      occurrence.responsableId === null;

    const isAssignedToCurrentManager =
      ACTIVE_STATUSES.includes(occurrence.status) &&
      occurrence.responsableId === user.id;

    const isFinalized = FINAL_STATUSES.includes(occurrence.status);

    if (!isReviewable && !isAssignedToCurrentManager && !isFinalized) {
      throw new NotFoundException('Ocorrência não encontrada.');
    }

    return occurrence;
  }

  async findHistory(id: number, user: AuthenticatedUser) {
    await this.findOne(id, user);

    const events = await this.prisma.historyEvent.findMany({
      where: {
        occurrenceId: id,
      },
      orderBy: [{ timestamp: 'asc' }, { id: 'asc' }],
    });

    return events.map((event) => this.serializeHistoryEvent(event));
  }

  private validateId(id: number): void {
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new BadRequestException('ID da ocorrência inválido.');
    }
  }

  private filterBySearch<
    T extends {
      id: number;
      title: string;
      description: string;
      category: string;
      location: string;
    },
  >(occurrences: T[], search: string): T[] {
    const parsed = this.parseSearch(search);

    return occurrences.filter((occurrence) => {
      if (parsed.id !== undefined && occurrence.id !== parsed.id) {
        return false;
      }

      if (!parsed.text) {
        return true;
      }

      const searchableFields = [
        occurrence.title,
        occurrence.description,
        `OCC-${occurrence.id}`,
        occurrence.category,
        CATEGORY_LABELS[occurrence.category] ?? occurrence.category,
        occurrence.location,
      ];

      return searchableFields.some((field) =>
        this.normalizeSearch(field).includes(parsed.text),
      );
    });
  }

  private parseSearch(search: string): {
    id?: number;
    text: string;
  } {
    const normalized = this.normalizeSearch(search);

    const prefixedId = normalized.match(
      /(?:^|\s)(?:occ|ocorrencia|id|chamado|protocolo|registro)\s*[-:#]?\s*([1-9]\d{0,9})(?=$|\s)/,
    );

    const leadingId = normalized.match(/^([1-9]\d{0,9})(?=$|\s)/);

    const match = prefixedId ?? leadingId;

    if (!match) {
      return { text: normalized };
    }

    const id = Number(match[1]);

    if (!Number.isSafeInteger(id) || id > 2_147_483_647) {
      return { text: normalized };
    }

    const remainingText = this.normalizeSearch(
      normalized.replace(match[0], ' '),
    );

    return {
      id,
      text: remainingText,
    };
  }

  private normalizeSearch(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/\s+/g, ' ');
  }

  private serializeHistoryEvent<
    T extends {
      authorNameSnapshot: string;
      authorRoleSnapshot: string;
    },
  >(event: T) {
    const { authorNameSnapshot, authorRoleSnapshot, ...eventData } = event;

    return {
      ...eventData,
      authorSnapshot: {
        name: authorNameSnapshot,
        role: authorRoleSnapshot,
      },
    };
  }
  async findReviewQueue(filters: ReviewOccurrencesQueryDto) {
    const now = new Date();

    const occurrences = await this.prisma.occurrence.findMany({
      where: {
        status: OccurrenceStatus.analise_pendente,
        responsableId: null,

        ...(filters.priority ? { priority: filters.priority as Priority } : {}),

        ...(filters.period
          ? {
              createdAt: {
                gte: new Date(
                  now.getTime() - filters.period * 24 * 60 * 60 * 1000,
                ),
                lte: now,
              },
            }
          : {}),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });

    if (!filters.search) {
      return occurrences;
    }

    return this.filterBySearch(occurrences, filters.search);
  }

  async findMyAttendances(userId: number, filters: MyAttendancesQueryDto) {
    const now = new Date();

    const occurrences = await this.prisma.occurrence.findMany({
      where: {
        responsableId: userId,
        status: {
          in: ACTIVE_STATUSES,
        },

        ...(filters.status
          ? { status: filters.status as OccurrenceStatus }
          : {}),

        ...(filters.priority ? { priority: filters.priority as Priority } : {}),

        ...(filters.period
          ? {
              createdAt: {
                gte: new Date(
                  now.getTime() - filters.period * 24 * 60 * 60 * 1000,
                ),
                lte: now,
              },
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    if (!filters.search) {
      return occurrences;
    }

    return this.filterBySearch(occurrences, filters.search);
  }
  async assume(id: number, dto: AssumeOccurrenceDto, user: AuthenticatedUser) {
    this.validateId(id);

    if (user.role !== 'GESTOR') {
      throw new ForbiddenException(
        'Somente gestores podem assumir ocorrências.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const result = await tx.occurrence.updateMany({
        where: {
          id,
          status: OccurrenceStatus.analise_pendente,
          responsableId: null,
        },
        data: {
          priority: dto.priority,
          status: OccurrenceStatus.em_analise,
          responsableId: user.id,
          version: {
            increment: 1,
          },
        },
      });

      if (result.count !== 1) {
        throw new ConflictException(
          'Esta ocorrência não está mais disponível para assumir.',
        );
      }

      const updatedOccurrence = await tx.occurrence.findUniqueOrThrow({
        where: { id },
      });

      const eventAuthor = {
        occurrenceId: id,
        authorId: user.id,
        authorNameSnapshot: user.name,
        authorRoleSnapshot: user.role,
      };

      const events = [];

      // Evento 1: mudança da prioridade.
      const priorityEvent = await tx.historyEvent.create({
        data: {
          ...eventAuthor,
          type: HistoryEventType.priority_changed,
          description: 'Prioridade definida',
          metadata: {
            previousPriority: null,
            newPriority: dto.priority,
          },
        },
      });

      events.push(priorityEvent);

      // Evento 2: atribuição do gestor responsável.
      const assigneeEvent = await tx.historyEvent.create({
        data: {
          ...eventAuthor,
          type: HistoryEventType.assignee_assigned,
          description: `Responsável designado: ${user.name}`,
          metadata: {
            assigneeId: user.id,
            assigneeName: user.name,
          },
          newResponsibleId: user.id,
          newResponsibleNameSnapshot: user.name,
        },
      });

      events.push(assigneeEvent);

      // Evento 3: alteração do status.
      const statusEvent = await tx.historyEvent.create({
        data: {
          ...eventAuthor,
          type: HistoryEventType.status_changed,
          description: 'Ocorrência assumida para análise',
          metadata: {
            previousStatus: OccurrenceStatus.analise_pendente,
            newStatus: OccurrenceStatus.em_analise,
          },
        },
      });

      events.push(statusEvent);

      return {
        ...updatedOccurrence,
        history: events.map((event) => this.serializeHistoryEvent(event)),
      };
    });
  }

  async cancelDuringTriage(
    id: number,
    dto: CancelOccurrenceDto,
    user: AuthenticatedUser,
  ) {
    this.validateId(id);

    if (user.role !== 'GESTOR') {
      throw new ForbiddenException(
        'Somente gestores podem cancelar ocorrências.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const occurrence = await tx.occurrence.findUnique({
        where: { id },
      });

      if (!occurrence) {
        throw new NotFoundException('Ocorrência não encontrada.');
      }

      if (
        occurrence.status !== OccurrenceStatus.analise_pendente ||
        occurrence.responsableId !== null
      ) {
        throw new ConflictException(
          'Somente ocorrências pendentes e sem responsável podem ser canceladas durante a triagem.',
        );
      }

      const result = await tx.occurrence.updateMany({
        where: {
          id,
          status: OccurrenceStatus.analise_pendente,
          responsableId: null,
          version: occurrence.version,
        },
        data: {
          status: OccurrenceStatus.cancelado,
          finishedAt: new Date(),
          version: {
            increment: 1,
          },
        },
      });

      if (result.count !== 1) {
        throw new ConflictException(
          'A ocorrência foi modificada por outra operação. Consulte os dados atualizados.',
        );
      }

      const updatedOccurrence = await tx.occurrence.findUniqueOrThrow({
        where: { id },
      });

      const event = await tx.historyEvent.create({
        data: {
          occurrenceId: id,
          authorId: user.id,
          type: HistoryEventType.status_changed,
          authorNameSnapshot: user.name,
          authorRoleSnapshot: user.role,
          description: 'Ocorrência cancelada durante a triagem',
          metadata: {
            previousStatus: OccurrenceStatus.analise_pendente,
            newStatus: OccurrenceStatus.cancelado,
            reason: dto.cancellationReason,
          },
        },
      });

      return {
        ...updatedOccurrence,
        history: [this.serializeHistoryEvent(event)],
      };
    });
  }
}
