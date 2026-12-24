import { Transform, Type } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class ReviewOccurrencesQueryDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsIn(['baixa', 'media', 'alta', 'critica'])
  priority?: string;

  @Type(() => Number)
  @IsOptional()
  @IsIn([3, 7, 15])
  period?: number;
}
