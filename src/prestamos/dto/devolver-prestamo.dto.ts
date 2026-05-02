import { IsOptional, IsString } from 'class-validator';

export class DevolverPrestamoDto {
  @IsOptional()
  @IsString()
  notasDevolucion?: string;
}
