import { IsBoolean, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { EstadoHerramienta } from './create-herramienta.dto';

export class UpdateHerramientaDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  nombre?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  tipo?: string;

  @IsOptional()
  @IsEnum(EstadoHerramienta)
  estado?: EstadoHerramienta;

  @IsOptional()
  @IsBoolean()
  disponible?: boolean;

  @IsOptional()
  @IsString()
  descripcion?: string;
}
