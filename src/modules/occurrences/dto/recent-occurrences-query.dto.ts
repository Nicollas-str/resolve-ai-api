import { Type } from 'class-transformer';
import { IsIn, IsOptional } from 'class-validator';

export class RecentOccurrencesQueryDto {
  @Type(() => Number)
  @IsOptional()
  @IsIn([2, 10])
  limit = 10;
}
