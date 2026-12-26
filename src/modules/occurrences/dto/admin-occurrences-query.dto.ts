import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';

import { PaginationQueryDto } from './pagination-query.dto.js';
import { CATEGORY_VALUES } from '../../categories/constants/categories.constants.js';

export class AdminOccurrencesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn([
    'analise_pendente',
    'em_analise',
    'em_atendimento',
    'concluido',
    'cancelado',
  ])
  status?: string;

  @IsOptional()
  @IsIn(['baixa', 'media', 'alta', 'critica'])
  priority?: string;

  @IsOptional()
  @IsIn([...CATEGORY_VALUES])
  category?: string;

  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  period?: number;
}
