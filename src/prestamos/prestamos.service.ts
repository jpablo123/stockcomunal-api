import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EstadoPrestamo } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePrestamoDto } from './dto/create-prestamo.dto';
import { UpdatePrestamoDto } from './dto/update-prestamo.dto';
import { DevolverPrestamoDto } from './dto/devolver-prestamo.dto';

const INCLUDE = {
  herramienta: { select: { id: true, nombre: true, tipo: true, estado: true } },
  vecino: { select: { id: true, name: true, email: true } },
};

@Injectable()
export class PrestamosService {
  constructor(private prisma: PrismaService) {}

  // VECINO

  async create(dto: CreatePrestamoDto, vecinoId: string) {
    const herramienta = await this.prisma.herramienta.findUnique({
      where: { id: dto.herramientaId },
    });
    if (!herramienta) throw new NotFoundException('Herramienta no encontrada');
    if (!herramienta.disponible || herramienta.estado !== 'DISPONIBLE') {
      throw new BadRequestException('La herramienta no esta disponible');
    }

    return this.prisma.prestamo.create({
      data: {
        herramientaId: dto.herramientaId,
        vecinoId,
        notas: dto.notas,
        estado: EstadoPrestamo.PENDIENTE,
      },
      include: INCLUDE,
    });
  }

  findMios(vecinoId: string) {
    return this.prisma.prestamo.findMany({
      where: { vecinoId },
      include: INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  async solicitarDevolucion(id: string, dto: DevolverPrestamoDto, vecinoId: string) {
    const prestamo = await this.prisma.prestamo.findUnique({ where: { id } });
    if (!prestamo) throw new NotFoundException('Prestamo no encontrado');
    if (prestamo.vecinoId !== vecinoId) {
      throw new ForbiddenException('No tienes permiso para este prestamo');
    }
    if (prestamo.estado !== EstadoPrestamo.APROBADO) {
      throw new BadRequestException(
        `El prestamo debe estar APROBADO para solicitar devolucion. Estado actual: ${prestamo.estado}`,
      );
    }

    return this.prisma.prestamo.update({
      where: { id },
      data: {
        estado: EstadoPrestamo.PENDIENTE_DEVOLUCION,
        notasDevolucion: dto.notasDevolucion,
      },
      include: INCLUDE,
    });
  }

  // ADMIN

  findAll(filtroEstado?: EstadoPrestamo) {
    return this.prisma.prestamo.findMany({
      where: filtroEstado ? { estado: filtroEstado } : undefined,
      include: INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  async aprobar(id: string) {
    const prestamo = await this.prisma.prestamo.findUnique({ where: { id } });
    if (!prestamo) throw new NotFoundException('Prestamo no encontrado');
    if (prestamo.estado !== EstadoPrestamo.PENDIENTE) {
      throw new BadRequestException(
        `Solo se pueden aprobar prestamos PENDIENTES. Estado actual: ${prestamo.estado}`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.herramienta.update({
        where: { id: prestamo.herramientaId },
        data: { estado: 'EN_PRESTAMO', disponible: false },
      });
      return tx.prestamo.update({
        where: { id },
        data: { estado: EstadoPrestamo.APROBADO, fechaPrestamo: new Date() },
        include: INCLUDE,
      });
    });
  }

  async rechazar(id: string) {
    const prestamo = await this.prisma.prestamo.findUnique({ where: { id } });
    if (!prestamo) throw new NotFoundException('Prestamo no encontrado');
    if (prestamo.estado !== EstadoPrestamo.PENDIENTE) {
      throw new BadRequestException(
        `Solo se pueden rechazar prestamos PENDIENTES. Estado actual: ${prestamo.estado}`,
      );
    }

    return this.prisma.prestamo.update({
      where: { id },
      data: { estado: EstadoPrestamo.RECHAZADO },
      include: INCLUDE,
    });
  }

  async verificarDevolucion(id: string) {
    const prestamo = await this.prisma.prestamo.findUnique({ where: { id } });
    if (!prestamo) throw new NotFoundException('Prestamo no encontrado');
    if (prestamo.estado !== EstadoPrestamo.PENDIENTE_DEVOLUCION) {
      throw new BadRequestException(
        `El prestamo debe estar en PENDIENTE_DEVOLUCION. Estado actual: ${prestamo.estado}`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.herramienta.update({
        where: { id: prestamo.herramientaId },
        data: { estado: 'DISPONIBLE', disponible: true },
      });
      return tx.prestamo.update({
        where: { id },
        data: { estado: EstadoPrestamo.DEVUELTO, fechaDevolucion: new Date() },
        include: INCLUDE,
      });
    });
  }

  async update(id: string, dto: UpdatePrestamoDto) {
    const prestamo = await this.prisma.prestamo.findUnique({ where: { id } });
    if (!prestamo) throw new NotFoundException('Prestamo no encontrado');
    return this.prisma.prestamo.update({
      where: { id },
      data: dto,
      include: INCLUDE,
    });
  }
}
