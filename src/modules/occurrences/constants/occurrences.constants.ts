import { OccurrenceStatus } from '../../../generated/prisma/enums.js';

export const ACTIVE_STATUSES: OccurrenceStatus[] = [
  OccurrenceStatus.em_analise,
  OccurrenceStatus.em_atendimento,
];

export const FINAL_STATUSES: OccurrenceStatus[] = [
  OccurrenceStatus.concluido,
  OccurrenceStatus.cancelado,
];

export const CATEGORY_LABELS: Record<string, string> = {
  manutencao: 'manutenção',
  limpeza: 'limpeza',
  seguranca: 'segurança',
  infraestrutura: 'infraestrutura',
  hidraulica: 'hidráulica',
  eletrica: 'elétrica',
  outros: 'outros',
};
