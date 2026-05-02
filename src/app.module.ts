import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { HerramientasModule } from './herramientas/herramientas.module';
import { VecinosModule } from './vecinos/vecinos.module';
import { PrestamosModule } from './prestamos/prestamos.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    HerramientasModule,
    VecinosModule,
    PrestamosModule,
  ],
})
export class AppModule {}
