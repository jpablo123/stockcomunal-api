import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { EstadoPrestamo, Role } from '@prisma/client';
import { JwtGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { User } from '../auth/user.decorator';
import { AuthUser } from '../auth/types';
import { PrestamosService } from './prestamos.service';
import { CreatePrestamoDto } from './dto/create-prestamo.dto';
import { UpdatePrestamoDto } from './dto/update-prestamo.dto';
import { DevolverPrestamoDto } from './dto/devolver-prestamo.dto';

@UseGuards(JwtGuard, RolesGuard)
@Controller('prestamos')
export class PrestamosController {
  constructor(private service: PrestamosService) {}

  // VECINO endpoints

  @Post()
  create(@Body() dto: CreatePrestamoDto, @User() user: AuthUser) {
    return this.service.create(dto, user.id);
  }

  @Get('mios')
  findMios(@User() user: AuthUser) {
    return this.service.findMios(user.id);
  }

  @Patch(':id/devolver')
  solicitarDevolucion(
    @Param('id') id: string,
    @Body() dto: DevolverPrestamoDto,
    @User() user: AuthUser,
  ) {
    return this.service.solicitarDevolucion(id, dto, user.id);
  }

  // ADMIN endpoints

  @Get()
  @Roles(Role.ADMIN)
  findAll(@Query('estado') estado?: EstadoPrestamo) {
    return this.service.findAll(estado);
  }

  @Patch(':id/aprobar')
  @Roles(Role.ADMIN)
  aprobar(@Param('id') id: string) {
    return this.service.aprobar(id);
  }

  @Patch(':id/rechazar')
  @Roles(Role.ADMIN)
  rechazar(@Param('id') id: string) {
    return this.service.rechazar(id);
  }

  @Patch(':id/verificar')
  @Roles(Role.ADMIN)
  verificarDevolucion(@Param('id') id: string) {
    return this.service.verificarDevolucion(id);
  }

  @Patch(':id')
  @Roles(Role.ADMIN)
  update(@Param('id') id: string, @Body() dto: UpdatePrestamoDto) {
    return this.service.update(id, dto);
  }
}
