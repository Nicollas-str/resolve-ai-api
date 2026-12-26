import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../database/prisma/prisma.service.js';

import { OccurrenceStatus, Priority } from '../../generated/prisma/enums.js';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getStatistics() {
    const [total, statusGroups, priorityGroups, evaluated, ratingAggregate] =
      await this.prisma.$transaction([
        // Quantidade total de ocorrências.
        this.prisma.occurrence.count(),

        // Quantidade agrupada por status.
        this.prisma.occurrence.groupBy({
          by: ['status'],
          _count: {
            _all: true,
          },
        }),

        // Quantidade agrupada por prioridade.
        this.prisma.occurrence.groupBy({
          by: ['priority'],
          _count: {
            _all: true,
          },
        }),

        // Quantidade de ocorrências avaliadas.
        this.prisma.occurrence.count({
          where: {
            evaluated: true,
          },
        }),

        // Média das notas registradas.
        this.prisma.occurrence.aggregate({
          _avg: {
            rating: true,
          },
        }),
      ]);

    // Inicializamos todos os status com zero.
    const byStatus: Record<OccurrenceStatus, number> = {
      [OccurrenceStatus.analise_pendente]: 0,
      [OccurrenceStatus.em_analise]: 0,
      [OccurrenceStatus.em_atendimento]: 0,
      [OccurrenceStatus.concluido]: 0,
      [OccurrenceStatus.cancelado]: 0,
    };

    // Preenchemos as quantidades retornadas pelo banco.
    for (const group of statusGroups) {
      byStatus[group.status] = group._count._all;
    }

    // Inicializamos todas as prioridades com zero.
    const byPriority: Record<Priority, number> = {
      [Priority.baixa]: 0,
      [Priority.media]: 0,
      [Priority.alta]: 0,
      [Priority.critica]: 0,
    };

    // Preenchemos as prioridades.
    // Prioridade null não entra na distribuição.
    for (const group of priorityGroups) {
      if (group.priority !== null) {
        byPriority[group.priority] = group._count._all;
      }
    }

    // Pendentes + em análise.
    const open =
      byStatus[OccurrenceStatus.analise_pendente] +
      byStatus[OccurrenceStatus.em_analise];

    // Percentual de ocorrências concluídas.
    const completionRate =
      total === 0
        ? 0
        : Math.round((byStatus[OccurrenceStatus.concluido] / total) * 100);

    // Média com uma casa decimal.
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
