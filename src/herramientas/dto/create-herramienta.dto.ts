import { IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export enum EstadoHerramienta {
  DISPONIBLE = 'DISPONIBLE',
  EN_PRESTAMO = 'EN_PRESTAMO',
  EN_MANTENIMIENTO = 'EN_MANTENIMIENTO',
  DANIADA = 'DANIADA',
}

export class CreateHerramientaDto {
  @IsString()
  @MinLength(2)
  nombre!: string;

  @IsString()
  @MinLength(2)
  tipo!: string;

  @IsOptional()
  @IsEnum(EstadoHerramienta)
  estado?: EstadoHerramienta;

  @IsOptional()
  @IsString()
  descripcion?: string;
}
