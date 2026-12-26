import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { CommentsService } from './comments.service.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';

import {
  HistoryEventType,
  OccurrenceStatus,
} from '../../generated/prisma/enums.js';

import type { AuthenticatedUser } from '../auth/auth.types.js';

describe('CommentsService', () => {
  let service: CommentsService;

  const requester: AuthenticatedUser = {
    id: 1,
    name: 'Maria Silva',
    email: 'maria@example.com',
    role: 'SOLICITANTE',
    createdAt: new Date(),
  };

  const txMock = {
    occurrence: {
      findUnique: vi.fn(),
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

    service = new CommentsService(prismaMock as unknown as PrismaService);
  });

  it('should create a comment for its owner', async () => {
    txMock.occurrence.findUnique.mockResolvedValue({
      id: 1,
      createdById: 1,
      status: OccurrenceStatus.em_analise,
    });

    txMock.historyEvent.create.mockResolvedValue({
      id: 14,
      occurrenceId: 1,
      authorId: 1,
      type: HistoryEventType.comment_added,
      timestamp: new Date(),
      authorNameSnapshot: 'Maria Silva',
      authorRoleSnapshot: 'SOLICITANTE',
      description: '[SOLICITANTE] O vazamento continua.',
      metadata: {
        comment: 'O vazamento continua.',
      },
    });

    const result = await service.create(
      1,
      { comment: ' O vazamento continua. ' },
      requester,
    );

    expect(txMock.historyEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: HistoryEventType.comment_added,
          metadata: {
            comment: 'O vazamento continua.',
          },
        }),
      }),
    );

    expect(result.authorSnapshot).toEqual({
      name: 'Maria Silva',
      role: 'SOLICITANTE',
    });
  });

  it('should not allow a manager to comment', async () => {
    const manager = {
      ...requester,
      id: 2,
      role: 'GESTOR' as const,
    };

    await expect(
      service.create(1, { comment: 'Comentário' }, manager),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('should not allow a requester to comment on another user occurrence', async () => {
    txMock.occurrence.findUnique.mockResolvedValue({
      id: 1,
      createdById: 2,
      status: OccurrenceStatus.em_analise,
    });

    await expect(
      service.create(1, { comment: 'Comentário' }, requester),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(txMock.historyEvent.create).not.toHaveBeenCalled();
  });

  it('should not allow comments on finalized occurrences', async () => {
    txMock.occurrence.findUnique.mockResolvedValue({
      id: 1,
      createdById: 1,
      status: OccurrenceStatus.concluido,
    });

    await expect(
      service.create(1, { comment: 'Comentário' }, requester),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(txMock.historyEvent.create).not.toHaveBeenCalled();
  });

  it('should return not found when the occurrence does not exist', async () => {
    txMock.occurrence.findUnique.mockResolvedValue(null);

    await expect(
      service.create(999, { comment: 'Comentário' }, requester),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(txMock.historyEvent.create).not.toHaveBeenCalled();
  });
});
