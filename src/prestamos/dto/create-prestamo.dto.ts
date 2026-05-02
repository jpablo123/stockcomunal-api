import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class CreatePrestamoDto {
  @IsUUID()
  @IsNotEmpty()
  herramientaId!: string;

  @IsOptional()
  @IsString()
  notas?: string;
}
