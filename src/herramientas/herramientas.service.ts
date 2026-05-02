import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EstadoPrestamo } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateHerramientaDto } from './dto/create-herramienta.dto';
import { UpdateHerramientaDto } from './dto/update-herramienta.dto';

@Injectable()
export class HerramientasService {
  constructor(private prisma: PrismaService) {}

  create(dto: CreateHerramientaDto) {
    return this.prisma.herramienta.create({ data: dto });
  }

  findAll() {
    return this.prisma.herramienta.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const herramienta = await this.prisma.herramienta.findUnique({
      where: { id },
      include: {
        prestamos: {
          where: {
            estado: { in: [EstadoPrestamo.APROBADO, EstadoPrestamo.PENDIENTE_DEVOLUCION] },
          },
          include: { vecino: { select: { id: true, name: true, email: true } } },
        },
      },
    });
    if (!herramienta) throw new NotFoundException('Herramienta no encontrada');
    return herramienta;
  }

  async update(id: string, dto: UpdateHerramientaDto) {
    await this.findOne(id);
    return this.prisma.herramienta.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    await this.findOne(id);
    const activo = await this.prisma.prestamo.findFirst({
      where: {
        herramientaId: id,
        estado: { in: [EstadoPrestamo.PENDIENTE, EstadoPrestamo.APROBADO, EstadoPrestamo.PENDIENTE_DEVOLUCION] },
      },
    });
    if (activo) {
      throw new BadRequestException(
        'No se puede eliminar una herramienta con un prestamo activo',
      );
    }
    return this.prisma.herramienta.delete({ where: { id } });
  }
}
