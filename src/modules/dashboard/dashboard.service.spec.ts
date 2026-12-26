import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DashboardService } from './dashboard.service.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';

import { OccurrenceStatus, Priority } from '../../generated/prisma/enums.js';

describe('DashboardService', () => {
  let service: DashboardService;

  const prismaMock = {
    occurrence: {
      count: vi.fn(),
      groupBy: vi.fn(),
      aggregate: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();

    // Simula a execução de uma transação do Prisma.
    prismaMock.$transaction.mockImplementation(
      async (operations: Promise<unknown>[]) => Promise.all(operations),
    );

    service = new DashboardService(prismaMock as unknown as PrismaService);
  });

  it('should calculate occurrence statistics correctly', async () => {
    prismaMock.occurrence.count
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(1);

    prismaMock.occurrence.groupBy
      .mockResolvedValueOnce([
        {
          status: OccurrenceStatus.analise_pendente,
          _count: { _all: 0 },
        },
        {
          status: OccurrenceStatus.em_analise,
          _count: { _all: 1 },
        },
        {
          status: OccurrenceStatus.em_atendimento,
          _count: { _all: 0 },
        },
        {
          status: OccurrenceStatus.concluido,
          _count: { _all: 1 },
        },
        {
          status: OccurrenceStatus.cancelado,
          _count: { _all: 1 },
        },
      ])
      .mockResolvedValueOnce([
        {
          priority: Priority.alta,
          _count: { _all: 2 },
        },
        {
          priority: null,
          _count: { _all: 1 },
        },
      ]);

    prismaMock.occurrence.aggregate.mockResolvedValue({
      _avg: {
        rating: 5,
      },
    });

    const result = await service.getStatistics();

    expect(result).toEqual({
      total: 3,
      open: 1,

      byStatus: {
        analise_pendente: 0,
        em_analise: 1,
        em_atendimento: 0,
        concluido: 1,
        cancelado: 1,
      },

      byPriority: {
        baixa: 0,
        media: 0,
        alta: 2,
        critica: 0,
      },

      evaluated: 1,
      completionRate: 33,
      averageRating: '5.0',
    });
  });

  it('should return zero statistics when there are no occurrences', async () => {
    prismaMock.occurrence.count.mockResolvedValue(0);

    prismaMock.occurrence.groupBy.mockResolvedValue([]);

    prismaMock.occurrence.aggregate.mockResolvedValue({
      _avg: {
        rating: null,
      },
    });

    const result = await service.getStatistics();

    expect(result).toEqual({
      total: 0,
      open: 0,

      byStatus: {
        analise_pendente: 0,
        em_analise: 0,
        em_atendimento: 0,
        concluido: 0,
        cancelado: 0,
      },

      byPriority: {
        baixa: 0,
        media: 0,
        alta: 0,
        critica: 0,
      },

      evaluated: 0,
      completionRate: 0,
      averageRating: '0.0',
    });
  });
});
