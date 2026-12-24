import { IsEnum } from 'class-validator';

import { Priority } from '../../../generated/prisma/enums.js';

export class AssumeOccurrenceDto {
  @IsEnum(Priority)
  priority!: Priority;
}
