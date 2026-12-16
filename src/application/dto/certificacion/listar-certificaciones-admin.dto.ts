import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  EstadoBlockchain,
  EstadoCertificacion,
  TipoCertificacion,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class ListarCertificacionesAdminQueryDto {
  @ApiPropertyOptional({
    example: 'Sofía',
    description:
      'Busca por nombre del titular, código del certificado o nombre del curso (sin distinguir mayúsculas). Si es un número, también busca por id de usuario o de cuenta asociada.',
  })
  @IsOptional()
  @IsString({ message: 'busqueda debe ser texto.' })
  @MaxLength(100, { message: 'busqueda no puede superar 100 caracteres.' })
  busqueda?: string;

  @ApiPropertyOptional({ enum: TipoCertificacion })
  @IsOptional()
  @IsEnum(TipoCertificacion, { message: 'tipo debe ser uno de los valores permitidos.' })
  tipo?: TipoCertificacion;

  @ApiPropertyOptional({ enum: EstadoCertificacion })
  @IsOptional()
  @IsEnum(EstadoCertificacion, { message: 'estado debe ser uno de los valores permitidos.' })
  estado?: EstadoCertificacion;

  @ApiPropertyOptional({ enum: EstadoBlockchain })
  @IsOptional()
  @IsEnum(EstadoBlockchain, {
    message: 'estadoBlockchain debe ser uno de los valores permitidos.',
  })
  estadoBlockchain?: EstadoBlockchain;

  @ApiPropertyOptional({ example: '2026-11-01', description: 'Emitidos desde esta fecha (inclusive).' })
  @IsOptional()
  @IsDateString({}, { message: 'desde debe ser una fecha (AAAA-MM-DD).' })
  desde?: string;

  @ApiPropertyOptional({ example: '2026-11-30', description: 'Emitidos hasta esta fecha (inclusive).' })
  @IsOptional()
  @IsDateString({}, { message: 'hasta debe ser una fecha (AAAA-MM-DD).' })
  hasta?: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pagina debe ser un número entero.' })
  @Min(1, { message: 'pagina debe ser 1 o más.' })
  pagina?: number;

  @ApiPropertyOptional({ example: 20, default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limite debe ser un número entero.' })
  @Min(1, { message: 'limite debe ser 1 o más.' })
  @Max(100, { message: 'limite no puede superar 100.' })
  limite?: number;
}
