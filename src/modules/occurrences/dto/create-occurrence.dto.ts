import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  Validate,
} from 'class-validator';

import { PhotoDataUrlValidator } from './photo-data-url.validator.js';

export const OCCURRENCE_CATEGORIES = [
  'manutencao',
  'limpeza',
  'seguranca',
  'infraestrutura',
  'hidraulica',
  'eletrica',
  'outros',
] as const;

export class CreateOccurrenceDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  title!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  description!: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsIn(OCCURRENCE_CATEGORIES)
  category!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  location!: string;

  @IsOptional()
  @IsString()
  @Validate(PhotoDataUrlValidator)
  photoDataUrl?: string;
}
