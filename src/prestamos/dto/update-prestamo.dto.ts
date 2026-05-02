import { IsOptional, IsString } from 'class-validator';

export class UpdatePrestamoDto {
  @IsOptional()
  @IsString()
  notas?: string;
}
