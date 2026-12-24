import { Transform, Type } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class MyAttendancesQueryDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsIn(['em_analise', 'em_atendimento'])
  status?: string;

  @IsOptional()
  @IsIn(['baixa', 'media', 'alta', 'critica'])
  priority?: string;

  @Type(() => Number)
  @IsOptional()
  @IsIn([7, 30, 90])
  period?: number;
}
