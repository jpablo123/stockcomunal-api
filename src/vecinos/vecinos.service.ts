import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EstadoPrestamo } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateVecinoDto } from './dto/update-vecino.dto';

@Injectable()
export class VecinosService {
  constructor(private prisma: PrismaService) {}

  findAll() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        _count: { select: { prestamos: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const vecino = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        prestamos: {
          include: {
            herramienta: { select: { id: true, nombre: true, tipo: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!vecino) throw new NotFoundException('Vecino no encontrado');
    return vecino;
  }

  async update(id: string, dto: UpdateVecinoDto) {
    await this.findOne(id);
    return this.prisma.user.update({
      where: { id },
      data: dto,
      select: { id: true, name: true, email: true, role: true },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    const activo = await this.prisma.prestamo.findFirst({
      where: {
        vecinoId: id,
        estado: { in: [EstadoPrestamo.PENDIENTE, EstadoPrestamo.APROBADO, EstadoPrestamo.PENDIENTE_DEVOLUCION] },
      },
    });
    if (activo) {
      throw new BadRequestException(
        'No se puede eliminar un vecino con prestamos activos',
      );
    }
    return this.prisma.user.delete({ where: { id } });
  }
}
