import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../database/prisma/prisma.service.js';

import { OccurrenceStatus, Priority } from '../../generated/prisma/enums.js';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getStatistics() {
    const [total, statusGroups, priorityGroups, evaluated, ratingAggregate] =
      await this.prisma.$transaction([
        this.prisma.occurrence.count(),

        this.prisma.occurrence.groupBy({
          by: ['status'],
          _count: {
            _all: true,
          },
        }),

        this.prisma.occurrence.groupBy({
          by: ['priority'],
          _count: {
            _all: true,
          },
        }),

        this.prisma.occurrence.count({
          where: {
            evaluated: true,
          },
        }),

        this.prisma.occurrence.aggregate({
          _avg: {
            rating: true,
          },
        }),
      ]);

    const byStatus: Record<OccurrenceStatus, number> = {
      [OccurrenceStatus.analise_pendente]: 0,
      [OccurrenceStatus.em_analise]: 0,
      [OccurrenceStatus.em_atendimento]: 0,
      [OccurrenceStatus.concluido]: 0,
      [OccurrenceStatus.cancelado]: 0,
    };

    for (const group of statusGroups) {
      byStatus[group.status] = group._count._all;
    }
    const byPriority: Record<Priority, number> = {
      [Priority.baixa]: 0,
      [Priority.media]: 0,
      [Priority.alta]: 0,
      [Priority.critica]: 0,
    };

    for (const group of priorityGroups) {
      if (group.priority !== null) {
        byPriority[group.priority] = group._count._all;
      }
    }

    const open =
      byStatus[OccurrenceStatus.analise_pendente] +
      byStatus[OccurrenceStatus.em_analise];

    const completionRate =
      total === 0
        ? 0
        : Math.round((byStatus[OccurrenceStatus.concluido] / total) * 100);

    const averageRating = ratingAggregate._avg.rating?.toFixed(1) ?? '0.0';

    return {
      total,
      open,
      byStatus,
      byPriority,
      evaluated,
      completionRate,
      averageRating,
    };
  }
}
