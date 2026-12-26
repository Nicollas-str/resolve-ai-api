import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictException, ForbiddenException } from '@nestjs/common';

import { EvaluationsService } from './evaluations.service.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';

import {
  HistoryEventType,
  OccurrenceStatus,
} from '../../generated/prisma/enums.js';

import type { AuthenticatedUser } from '../auth/auth.types.js';

describe('EvaluationsService', () => {
  let service: EvaluationsService;

  const user: AuthenticatedUser = {
    id: 1,
    name: 'Maria Silva',
    email: 'maria@example.com',
    role: 'SOLICITANTE',
    createdAt: new Date(),
  };

  const txMock = {
    occurrence: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      findUniqueOrThrow: vi.fn(),
    },
    historyEvent: {
      create: vi.fn(),
    },
  };

  const prismaMock = {
    $transaction: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();

    prismaMock.$transaction.mockImplementation(
      async (callback: (tx: typeof txMock) => Promise<unknown>) =>
        callback(txMock),
    );

    service = new EvaluationsService(prismaMock as unknown as PrismaService);
  });

  it('should evaluate an occurrence owned by the requester', async () => {
    txMock.occurrence.findUnique.mockResolvedValue({
      id: 3,
      createdById: 1,
      status: OccurrenceStatus.concluido,
      evaluated: false,
      version: 5,
    });

    txMock.occurrence.updateMany.mockResolvedValue({
      count: 1,
    });

    txMock.historyEvent.create.mockResolvedValue({
      id: 15,
      occurrenceId: 3,
      authorId: 1,
      type: HistoryEventType.evaluated,
      timestamp: new Date(),
      authorNameSnapshot: 'Maria Silva',
      authorRoleSnapshot: 'SOLICITANTE',
      description: 'Avaliação registrada pelo solicitante.',
      metadata: {
        rating: 5,
        comment: 'Excelente atendimento.',
      },
    });

    txMock.occurrence.findUniqueOrThrow.mockResolvedValue({
      id: 3,
      status: OccurrenceStatus.concluido,
      evaluated: true,
      rating: 5,
      evaluationComment: 'Excelente atendimento.',
      version: 6,
    });

    const result = await service.create(
      3,
      {
        rating: 5,
        comment: 'Excelente atendimento.',
      },
      user,
    );

    expect(result.occurrence.evaluated).toBe(true);
    expect(result.occurrence.rating).toBe(5);
    expect(result.occurrence.version).toBe(6);

    expect(txMock.historyEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: HistoryEventType.evaluated,
        }),
      }),
    );
  });

  it('should not allow evaluation of another requester occurrence', async () => {
    txMock.occurrence.findUnique.mockResolvedValue({
      id: 3,
      createdById: 2,
      status: OccurrenceStatus.concluido,
      evaluated: false,
      version: 5,
    });

    await expect(service.create(3, { rating: 5 }, user)).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    expect(txMock.occurrence.updateMany).not.toHaveBeenCalled();
  });

  it('should not allow evaluation of an active occurrence', async () => {
    txMock.occurrence.findUnique.mockResolvedValue({
      id: 3,
      createdById: 1,
      status: OccurrenceStatus.em_atendimento,
      evaluated: false,
      version: 3,
    });

    await expect(service.create(3, { rating: 5 }, user)).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(txMock.occurrence.updateMany).not.toHaveBeenCalled();
  });

  it('should not allow a second evaluation', async () => {
    txMock.occurrence.findUnique.mockResolvedValue({
      id: 3,
      createdById: 1,
      status: OccurrenceStatus.concluido,
      evaluated: true,
      version: 6,
    });

    await expect(service.create(3, { rating: 4 }, user)).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(txMock.occurrence.updateMany).not.toHaveBeenCalled();
  });
});
