# Stock Comunal API — Guía paso a paso

Sistema de préstamo de herramientas comunitarias.  
Stack: **NestJS + Prisma + PostgreSQL + JWT**

---

## Contexto del reto

> Un barrio administra un banco comunitario donde los vecinos pueden prestar y devolver herramientas. El sistema gestiona herramientas, vecinos y préstamos.

Entidades:
- **Herramienta** — tipo, estado, disponibilidad (entidad principal del CRUD)
- **Vecino** — usuario registrado en el sistema (usa el modelo `User` de auth)
- **Préstamo** — relaciona una herramienta con un vecino, con fecha de devolución

---

## Prerequisitos

Tener instalado: Node.js, npm, PostgreSQL corriendo, y el proyecto base generado con `nest new stockcomunal-api`.

El proyecto ya tiene instalado (ver `package.json`):
- `@nestjs/jwt`, `@nestjs/passport`, `passport-jwt` — autenticación
- `@prisma/client`, `prisma` — base de datos
- `bcrypt` — hash de contraseñas
- `class-validator`, `class-transformer` — validación de DTOs

---

## Paso 1 — Variables de entorno

Crea el archivo `.env` en la raíz del proyecto:

```env
DATABASE_URL="postgresql://usuario:password@localhost:5432/stockcomunal"
JWT_SECRET="una-clave-secreta-larga"
JWT_EXPIRES_IN="7d"
PORT=3000
```

---

## Paso 2 — Schema de Prisma

Edita `prisma/schema.prisma`. Necesitas tres modelos y dos enums.

**¿Por qué enums?**  
`Role` diferencia admins de vecinos. `EstadoHerramienta` controla el ciclo de vida de cada herramienta (disponible → en préstamo → devuelta).

```prisma
generator client {
  provider = "prisma-client"
  output   = "../generated/prisma"
}

datasource db {
  provider = "postgresql"
}

enum Role {
  ADMIN
  VECINO
}

enum EstadoHerramienta {
  DISPONIBLE
  EN_PRESTAMO
  EN_MANTENIMIENTO
  DANIADA
}

model User {
  id               String    @id @default(uuid())
  email            String    @unique
  name             String
  password         String
  role             Role      @default(VECINO)
  resetToken       String?   @unique
  resetTokenExpiry DateTime?
  createdAt        DateTime  @default(now())
  prestamos        Prestamo[]

  @@index([email])
}

model Herramienta {
  id          String             @id @default(uuid())
  nombre      String
  tipo        String
  estado      EstadoHerramienta  @default(DISPONIBLE)
  disponible  Boolean            @default(true)
  descripcion String?
  createdAt   DateTime           @default(now())
  updatedAt   DateTime           @updatedAt
  prestamos   Prestamo[]

  @@index([tipo])
  @@index([disponible])
}

model Prestamo {
  id              String      @id @default(uuid())
  herramientaId   String
  vecinoId        String
  fechaPrestamo   DateTime    @default(now())
  fechaDevolucion DateTime?
  devuelto        Boolean     @default(false)
  notas           String?
  herramienta     Herramienta @relation(fields: [herramientaId], references: [id])
  vecino          User        @relation(fields: [vecinoId], references: [id])
  createdAt       DateTime    @default(now())
  updatedAt       DateTime    @updatedAt

  @@index([herramientaId])
  @@index([vecinoId])
}
```

Luego corre la migración:

```bash
npx prisma migrate dev --name init
```

Esto genera el cliente en `generated/prisma/` y aplica los cambios a la DB.

---

## Paso 3 — Configurar main.ts

Agrega validación global y CORS en `src/main.ts`:

```typescript
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  app.enableCors({
    origin: '*',
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
```

> `whitelist: true` elimina propiedades no declaradas en el DTO.  
> `transform: true` convierte los valores al tipo correcto automáticamente.

---

## Paso 4 — Módulo de Prisma

Crea `src/prisma/prisma.service.ts`:

```typescript
import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '../../generated/prisma';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  constructor() {
    super({ datasourceUrl: process.env.DATABASE_URL });
  }

  async onModuleInit() {
    await this.$connect();
  }
}
```

Crea `src/prisma/prisma.module.ts`:

```typescript
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
```

> `@Global()` hace que `PrismaService` esté disponible en todos los módulos sin necesidad de importarlo en cada uno.

---

## Paso 5 — Módulo de autenticación

Este módulo es idéntico al de `notes-api`. Puedes copiarlo directamente.  
La única diferencia es que `AuthUser` incluye el campo `role`.

### Estructura de archivos

```
src/auth/
├── dto/
│   ├── register.dto.ts
│   └── login.dto.ts
├── types.ts
├── jwt.guard.ts
├── user.decorator.ts
├── jwt.strategy.ts
├── auth.service.ts
├── auth.controller.ts
└── auth.module.ts
```

### types.ts

```typescript
export type AuthUser = {
  id: string;
  email: string;
  role: string;
};
```

### jwt.guard.ts

```typescript
import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtGuard extends AuthGuard('jwt') {}
```

### user.decorator.ts

Permite acceder al usuario autenticado en cualquier controller con `@User()`:

```typescript
import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthUser } from './types';

export const User = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
```

### dto/register.dto.ts

```typescript
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @IsString() @MinLength(2) @MaxLength(50) name!: string;
  @IsEmail() email!: string;
  @IsString() @MinLength(6) password!: string;
}
```

### dto/login.dto.ts

```typescript
import { IsEmail, IsString } from 'class-validator';

export class LoginDto {
  @IsEmail() email!: string;
  @IsString() password!: string;
}
```

### jwt.strategy.ts

Se ejecuta en cada request protegido. Valida el token y retorna el usuario:

```typescript
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService, private prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: { sub: string; email: string }) {
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw new UnauthorizedException();
    return { id: user.id, email: user.email, role: user.role };
  }
}
```

### auth.service.ts

```typescript
import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  async register(dto: RegisterDto) {
    const exists = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (exists) throw new BadRequestException('Email ya registrado');

    const hash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: { name: dto.name, email: dto.email, password: hash },
    });
    return this.signToken(user.id, user.email);
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) throw new UnauthorizedException('Credenciales incorrectas');

    const valid = await bcrypt.compare(dto.password, user.password);
    if (!valid) throw new UnauthorizedException('Credenciales incorrectas');

    return this.signToken(user.id, user.email);
  }

  private signToken(userId: string, email: string) {
    return { access_token: this.jwt.sign({ sub: userId, email }) };
  }
}
```

### auth.controller.ts

```typescript
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }
}
```

### auth.module.ts

```typescript
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './jwt.strategy';

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: config.getOrThrow<string>('JWT_EXPIRES_IN') },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  exports: [JwtStrategy],
})
export class AuthModule {}
```

---

## Paso 6 — Módulo Herramientas (CRUD principal)

```
src/herramientas/
├── dto/
│   ├── create-herramienta.dto.ts
│   └── update-herramienta.dto.ts
├── herramientas.service.ts
├── herramientas.controller.ts
└── herramientas.module.ts
```

### dto/create-herramienta.dto.ts

```typescript
import { IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export enum EstadoHerramienta {
  DISPONIBLE = 'DISPONIBLE',
  EN_PRESTAMO = 'EN_PRESTAMO',
  EN_MANTENIMIENTO = 'EN_MANTENIMIENTO',
  DANIADA = 'DANIADA',
}

export class CreateHerramientaDto {
  @IsString() @MinLength(2) nombre!: string;
  @IsString() @MinLength(2) tipo!: string;
  @IsOptional() @IsEnum(EstadoHerramienta) estado?: EstadoHerramienta;
  @IsOptional() @IsString() descripcion?: string;
}
```

### dto/update-herramienta.dto.ts

Igual que `Create` pero todos los campos opcionales:

```typescript
import { IsBoolean, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { EstadoHerramienta } from './create-herramienta.dto';

export class UpdateHerramientaDto {
  @IsOptional() @IsString() @MinLength(2) nombre?: string;
  @IsOptional() @IsString() @MinLength(2) tipo?: string;
  @IsOptional() @IsEnum(EstadoHerramienta) estado?: EstadoHerramienta;
  @IsOptional() @IsBoolean() disponible?: boolean;
  @IsOptional() @IsString() descripcion?: string;
}
```

### herramientas.service.ts

Puntos clave:
- `findOne` incluye préstamos activos (para ver quién la tiene)
- `remove` verifica que no haya préstamos activos antes de eliminar

```typescript
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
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
    return this.prisma.herramienta.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async findOne(id: string) {
    const herramienta = await this.prisma.herramienta.findUnique({
      where: { id },
      include: {
        prestamos: {
          where: { devuelto: false },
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
      where: { herramientaId: id, devuelto: false },
    });
    if (activo) throw new BadRequestException('No se puede eliminar: tiene un prestamo activo');
    return this.prisma.herramienta.delete({ where: { id } });
  }
}
```

### herramientas.controller.ts

Todas las rutas protegidas con `@UseGuards(JwtGuard)`:

```typescript
import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard';
import { HerramientasService } from './herramientas.service';
import { CreateHerramientaDto } from './dto/create-herramienta.dto';
import { UpdateHerramientaDto } from './dto/update-herramienta.dto';

@UseGuards(JwtGuard)
@Controller('herramientas')
export class HerramientasController {
  constructor(private service: HerramientasService) {}

  @Post()           create(@Body() dto: CreateHerramientaDto) { return this.service.create(dto); }
  @Get()            findAll() { return this.service.findAll(); }
  @Get(':id')       findOne(@Param('id') id: string) { return this.service.findOne(id); }
  @Patch(':id')     update(@Param('id') id: string, @Body() dto: UpdateHerramientaDto) { return this.service.update(id, dto); }
  @Delete(':id')    remove(@Param('id') id: string) { return this.service.remove(id); }
}
```

### herramientas.module.ts

```typescript
import { Module } from '@nestjs/common';
import { HerramientasService } from './herramientas.service';
import { HerramientasController } from './herramientas.controller';

@Module({
  controllers: [HerramientasController],
  providers: [HerramientasService],
})
export class HerramientasModule {}
```

---

## Paso 7 — Módulo Vecinos

Los vecinos son los `User` con `role: VECINO`. No tiene `create` propio porque el registro se hace desde `/auth/register`.

```
src/vecinos/
├── dto/
│   └── update-vecino.dto.ts
├── vecinos.service.ts
├── vecinos.controller.ts
└── vecinos.module.ts
```

### dto/update-vecino.dto.ts

```typescript
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateVecinoDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(50) name?: string;
  @IsOptional() @IsEmail() email?: string;
}
```

### vecinos.service.ts

```typescript
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateVecinoDto } from './dto/update-vecino.dto';

@Injectable()
export class VecinosService {
  constructor(private prisma: PrismaService) {}

  findAll() {
    return this.prisma.user.findMany({
      where: { role: 'VECINO' },
      select: {
        id: true, name: true, email: true, role: true, createdAt: true,
        _count: { select: { prestamos: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const vecino = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true, name: true, email: true, role: true, createdAt: true,
        prestamos: {
          include: { herramienta: { select: { id: true, nombre: true, tipo: true } } },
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
      where: { vecinoId: id, devuelto: false },
    });
    if (activo) throw new BadRequestException('El vecino tiene prestamos activos');
    return this.prisma.user.delete({ where: { id } });
  }
}
```

### vecinos.controller.ts

```typescript
import { Body, Controller, Delete, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard';
import { VecinosService } from './vecinos.service';
import { UpdateVecinoDto } from './dto/update-vecino.dto';

@UseGuards(JwtGuard)
@Controller('vecinos')
export class VecinosController {
  constructor(private service: VecinosService) {}

  @Get()         findAll() { return this.service.findAll(); }
  @Get(':id')    findOne(@Param('id') id: string) { return this.service.findOne(id); }
  @Patch(':id')  update(@Param('id') id: string, @Body() dto: UpdateVecinoDto) { return this.service.update(id, dto); }
  @Delete(':id') remove(@Param('id') id: string) { return this.service.remove(id); }
}
```

### vecinos.module.ts

```typescript
import { Module } from '@nestjs/common';
import { VecinosService } from './vecinos.service';
import { VecinosController } from './vecinos.controller';

@Module({ controllers: [VecinosController], providers: [VecinosService] })
export class VecinosModule {}
```

---

## Paso 8 — Módulo Préstamos

Este es el módulo más importante en cuanto a lógica de negocio.

**Reglas:**
1. No se puede prestar una herramienta que ya está prestada (`disponible: false`)
2. Al crear el préstamo → herramienta pasa a `EN_PRESTAMO / disponible: false`
3. Al devolver → herramienta vuelve a `DISPONIBLE / disponible: true`
4. Los pasos 2 y 3 usan `$transaction` para que sean atómicos

```
src/prestamos/
├── dto/
│   ├── create-prestamo.dto.ts
│   └── update-prestamo.dto.ts
├── prestamos.service.ts
├── prestamos.controller.ts
└── prestamos.module.ts
```

### dto/create-prestamo.dto.ts

```typescript
import { IsOptional, IsString, IsUUID } from 'class-validator';

export class CreatePrestamoDto {
  @IsUUID() herramientaId!: string;
  @IsUUID() vecinoId!: string;
  @IsOptional() @IsString() notas?: string;
}
```

### dto/update-prestamo.dto.ts

```typescript
import { IsOptional, IsString } from 'class-validator';

export class UpdatePrestamoDto {
  @IsOptional() @IsString() notas?: string;
}
```

### prestamos.service.ts

```typescript
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePrestamoDto } from './dto/create-prestamo.dto';
import { UpdatePrestamoDto } from './dto/update-prestamo.dto';

const INCLUDE = {
  herramienta: { select: { id: true, nombre: true, tipo: true } },
  vecino:      { select: { id: true, name: true, email: true } },
};

@Injectable()
export class PrestamosService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreatePrestamoDto) {
    const herramienta = await this.prisma.herramienta.findUnique({ where: { id: dto.herramientaId } });
    if (!herramienta) throw new NotFoundException('Herramienta no encontrada');
    if (!herramienta.disponible) throw new BadRequestException('La herramienta no esta disponible');

    const vecino = await this.prisma.user.findUnique({ where: { id: dto.vecinoId } });
    if (!vecino) throw new NotFoundException('Vecino no encontrado');

    // Transacción: crear préstamo + actualizar herramienta en una sola operación
    return this.prisma.$transaction(async (tx) => {
      await tx.herramienta.update({
        where: { id: dto.herramientaId },
        data: { disponible: false, estado: 'EN_PRESTAMO' },
      });
      return tx.prestamo.create({ data: dto, include: INCLUDE });
    });
  }

  findAll() {
    return this.prisma.prestamo.findMany({ include: INCLUDE, orderBy: { createdAt: 'desc' } });
  }

  async findOne(id: string) {
    const prestamo = await this.prisma.prestamo.findUnique({ where: { id }, include: INCLUDE });
    if (!prestamo) throw new NotFoundException('Prestamo no encontrado');
    return prestamo;
  }

  async devolver(id: string) {
    const prestamo = await this.findOne(id);
    if (prestamo.devuelto) throw new BadRequestException('Este prestamo ya fue devuelto');

    return this.prisma.$transaction(async (tx) => {
      await tx.herramienta.update({
        where: { id: prestamo.herramientaId },
        data: { disponible: true, estado: 'DISPONIBLE' },
      });
      return tx.prestamo.update({
        where: { id },
        data: { devuelto: true, fechaDevolucion: new Date() },
        include: INCLUDE,
      });
    });
  }

  async update(id: string, dto: UpdatePrestamoDto) {
    await this.findOne(id);
    return this.prisma.prestamo.update({ where: { id }, data: dto, include: INCLUDE });
  }

  async remove(id: string) {
    const prestamo = await this.findOne(id);
    if (!prestamo.devuelto) {
      throw new BadRequestException('Solo se pueden eliminar prestamos ya devueltos');
    }
    return this.prisma.prestamo.delete({ where: { id } });
  }
}
```

### prestamos.controller.ts

Nota el endpoint especial `PATCH /:id/devolver` para marcar la devolución:

```typescript
import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard';
import { PrestamosService } from './prestamos.service';
import { CreatePrestamoDto } from './dto/create-prestamo.dto';
import { UpdatePrestamoDto } from './dto/update-prestamo.dto';

@UseGuards(JwtGuard)
@Controller('prestamos')
export class PrestamosController {
  constructor(private service: PrestamosService) {}

  @Post()                  create(@Body() dto: CreatePrestamoDto) { return this.service.create(dto); }
  @Get()                   findAll() { return this.service.findAll(); }
  @Get(':id')              findOne(@Param('id') id: string) { return this.service.findOne(id); }
  @Patch(':id/devolver')   devolver(@Param('id') id: string) { return this.service.devolver(id); }
  @Patch(':id')            update(@Param('id') id: string, @Body() dto: UpdatePrestamoDto) { return this.service.update(id, dto); }
  @Delete(':id')           remove(@Param('id') id: string) { return this.service.remove(id); }
}
```

### prestamos.module.ts

```typescript
import { Module } from '@nestjs/common';
import { PrestamosService } from './prestamos.service';
import { PrestamosController } from './prestamos.controller';

@Module({ controllers: [PrestamosController], providers: [PrestamosService] })
export class PrestamosModule {}
```

---

## Paso 9 — Registrar todos los módulos en AppModule

```typescript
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
```

---

## Paso 10 — Levantar el servidor

```bash
npm run start:dev
```

---

## Endpoints disponibles

### Auth (públicos)
| Método | Ruta | Body |
|--------|------|------|
| POST | `/auth/register` | `{ name, email, password }` |
| POST | `/auth/login` | `{ email, password }` → retorna `access_token` |

### Herramientas (requieren Bearer token)
| Método | Ruta | Body |
|--------|------|------|
| GET | `/herramientas` | — |
| GET | `/herramientas/:id` | — |
| POST | `/herramientas` | `{ nombre, tipo, descripcion? }` |
| PATCH | `/herramientas/:id` | campos opcionales |
| DELETE | `/herramientas/:id` | — |

### Vecinos (requieren Bearer token)
| Método | Ruta | Body |
|--------|------|------|
| GET | `/vecinos` | — |
| GET | `/vecinos/:id` | — |
| PATCH | `/vecinos/:id` | `{ name?, email? }` |
| DELETE | `/vecinos/:id` | — |

### Préstamos (requieren Bearer token)
| Método | Ruta | Body |
|--------|------|------|
| GET | `/prestamos` | — |
| GET | `/prestamos/:id` | — |
| POST | `/prestamos` | `{ herramientaId, vecinoId, notas? }` |
| PATCH | `/prestamos/:id/devolver` | — |
| PATCH | `/prestamos/:id` | `{ notas? }` |
| DELETE | `/prestamos/:id` | — |

---

## Flujo completo de prueba

```
1. POST /auth/register    → crea un vecino, guarda el token
2. POST /auth/register    → crea un admin (luego cambia role en DB)
3. POST /herramientas     → registra un taladro
4. GET  /herramientas     → lista las herramientas disponibles
5. POST /prestamos        → presta el taladro al vecino
6. GET  /herramientas/:id → verifica que disponible = false
7. PATCH /prestamos/:id/devolver → devuelve el taladro
8. GET  /herramientas/:id → verifica que disponible = true
```

---

## Estructura final del proyecto

```
src/
├── auth/
│   ├── dto/           register.dto.ts, login.dto.ts
│   ├── types.ts
│   ├── jwt.guard.ts
│   ├── roles.guard.ts
│   ├── user.decorator.ts
│   ├── jwt.strategy.ts
│   ├── auth.service.ts
│   ├── auth.controller.ts
│   └── auth.module.ts
├── prisma/
│   ├── prisma.module.ts
│   └── prisma.service.ts
├── herramientas/
│   ├── dto/           create.dto.ts, update.dto.ts
│   ├── herramientas.service.ts
│   ├── herramientas.controller.ts
│   └── herramientas.module.ts
├── vecinos/
│   ├── dto/           update-vecino.dto.ts
│   ├── vecinos.service.ts
│   ├── vecinos.controller.ts
│   └── vecinos.module.ts
├── prestamos/
│   ├── dto/           create.dto.ts, update.dto.ts
│   ├── prestamos.service.ts
│   ├── prestamos.controller.ts
│   └── prestamos.module.ts
├── app.module.ts
└── main.ts
```

---

## Paso 11 — Flujo de aprobacion con auto-rechazo y fecha estimada

Este paso evoluciona el modulo de prestamos: los vecinos **solicitan** un prestamo (PENDIENTE), el admin lo **aprueba** (lo que auto-rechaza las demas solicitudes de la misma herramienta) o lo **rechaza** directamente.

### Cambios en el schema

Agrega el enum `EstadoPrestamo` y modifica el modelo `Prestamo` en `prisma/schema.prisma`.  
Reemplaza el campo `devuelto Boolean` por `estado EstadoPrestamo` y agrega `fechaDevolucionEstimada`:

```prisma
enum EstadoPrestamo {
  PENDIENTE
  APROBADO
  RECHAZADO
  DEVUELTO
}

model Prestamo {
  id                      String          @id @default(uuid())
  herramientaId           String
  vecinoId                String
  estado                  EstadoPrestamo  @default(PENDIENTE)
  fechaDevolucionEstimada DateTime?
  fechaPrestamo           DateTime        @default(now())
  fechaDevolucion         DateTime?
  notas                   String?
  herramienta             Herramienta     @relation(fields: [herramientaId], references: [id])
  vecino                  User            @relation(fields: [vecinoId], references: [id])
  createdAt               DateTime        @default(now())
  updatedAt               DateTime        @updatedAt

  @@index([herramientaId])
  @@index([vecinoId])
  @@index([estado])
}
```

Corre la migracion:

```bash
npx prisma migrate dev --name add-estado-prestamo
```

**Por que reemplazar `devuelto: Boolean`?**  
Con el flujo de aprobacion necesitas cuatro estados distinguibles. Un booleano ya no alcanza — usar un enum evita logica redundante y hace el codigo mas legible.

---

### RolesGuard — proteger endpoints de admin

Crea `src/auth/roles.guard.ts`:

```typescript
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export const Roles = (...roles: string[]) =>
  (target: object, key?: string, descriptor?: PropertyDescriptor) => {
    Reflect.defineMetadata('roles', roles, descriptor?.value ?? target);
  };

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.get<string[]>('roles', ctx.getHandler());
    if (!required) return true;
    const { user } = ctx.switchToHttp().getRequest();
    return required.includes(user?.role);
  }
}
```

---

### dto/create-prestamo.dto.ts actualizado

Agrega el campo opcional `fechaDevolucionEstimada`:

```typescript
import { IsDateString, IsOptional, IsString, IsUUID } from 'class-validator';

export class CreatePrestamoDto {
  @IsUUID() herramientaId!: string;
  @IsUUID() vecinoId!: string;
  @IsOptional() @IsDateString() fechaDevolucionEstimada?: string;
  @IsOptional() @IsString() notas?: string;
}
```

---

### prestamos.service.ts actualizado

Puntos clave:
- `create` ahora guarda estado `PENDIENTE` y no toca la herramienta todavia
- `aprobar` usa `$transaction`: aprueba este, marca herramienta EN_PRESTAMO, rechaza los demas PENDIENTE de la misma herramienta
- `rechazar` solo cambia el estado
- `devolver` ahora chequea `estado === 'APROBADO'` en vez de `devuelto === false`

```typescript
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePrestamoDto } from './dto/create-prestamo.dto';
import { UpdatePrestamoDto } from './dto/update-prestamo.dto';

const INCLUDE = {
  herramienta: { select: { id: true, nombre: true, tipo: true } },
  vecino:      { select: { id: true, name: true, email: true } },
};

@Injectable()
export class PrestamosService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreatePrestamoDto) {
    const herramienta = await this.prisma.herramienta.findUnique({ where: { id: dto.herramientaId } });
    if (!herramienta) throw new NotFoundException('Herramienta no encontrada');

    const vecino = await this.prisma.user.findUnique({ where: { id: dto.vecinoId } });
    if (!vecino) throw new NotFoundException('Vecino no encontrado');

    return this.prisma.prestamo.create({
      data: {
        herramientaId: dto.herramientaId,
        vecinoId: dto.vecinoId,
        notas: dto.notas,
        fechaDevolucionEstimada: dto.fechaDevolucionEstimada
          ? new Date(dto.fechaDevolucionEstimada)
          : undefined,
        estado: 'PENDIENTE',
      },
      include: INCLUDE,
    });
  }

  findAll() {
    return this.prisma.prestamo.findMany({ include: INCLUDE, orderBy: { createdAt: 'desc' } });
  }

  async findOne(id: string) {
    const prestamo = await this.prisma.prestamo.findUnique({ where: { id }, include: INCLUDE });
    if (!prestamo) throw new NotFoundException('Prestamo no encontrado');
    return prestamo;
  }

  async aprobar(id: string) {
    const prestamo = await this.findOne(id);
    if (prestamo.estado !== 'PENDIENTE') {
      throw new BadRequestException('Solo se pueden aprobar solicitudes PENDIENTE');
    }

    return this.prisma.$transaction(async (tx) => {
      const aprobado = await tx.prestamo.update({
        where: { id },
        data: { estado: 'APROBADO' },
        include: INCLUDE,
      });

      await tx.herramienta.update({
        where: { id: prestamo.herramientaId },
        data: { disponible: false, estado: 'EN_PRESTAMO' },
      });

      await tx.prestamo.updateMany({
        where: {
          herramientaId: prestamo.herramientaId,
          estado: 'PENDIENTE',
          id: { not: id },
        },
        data: { estado: 'RECHAZADO', notas: 'Herramienta ya prestada a otro vecino' },
      });

      return aprobado;
    });
  }

  async rechazar(id: string) {
    const prestamo = await this.findOne(id);
    if (prestamo.estado !== 'PENDIENTE') {
      throw new BadRequestException('Solo se pueden rechazar solicitudes PENDIENTE');
    }
    return this.prisma.prestamo.update({ where: { id }, data: { estado: 'RECHAZADO' }, include: INCLUDE });
  }

  async devolver(id: string) {
    const prestamo = await this.findOne(id);
    if (prestamo.estado !== 'APROBADO') {
      throw new BadRequestException('Solo se pueden devolver prestamos APROBADO');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.herramienta.update({
        where: { id: prestamo.herramientaId },
        data: { disponible: true, estado: 'DISPONIBLE' },
      });
      return tx.prestamo.update({
        where: { id },
        data: { estado: 'DEVUELTO', fechaDevolucion: new Date() },
        include: INCLUDE,
      });
    });
  }

  async update(id: string, dto: UpdatePrestamoDto) {
    await this.findOne(id);
    return this.prisma.prestamo.update({ where: { id }, data: dto, include: INCLUDE });
  }

  async remove(id: string) {
    const prestamo = await this.findOne(id);
    if (prestamo.estado === 'APROBADO') {
      throw new BadRequestException('No se puede eliminar un prestamo activo');
    }
    return this.prisma.prestamo.delete({ where: { id } });
  }
}
```

---

### prestamos.controller.ts actualizado

Agrega los endpoints `aprobar` y `rechazar`, protegidos con `RolesGuard`:

```typescript
import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard';
import { RolesGuard, Roles } from '../auth/roles.guard';
import { PrestamosService } from './prestamos.service';
import { CreatePrestamoDto } from './dto/create-prestamo.dto';
import { UpdatePrestamoDto } from './dto/update-prestamo.dto';

@UseGuards(JwtGuard)
@Controller('prestamos')
export class PrestamosController {
  constructor(private service: PrestamosService) {}

  @Post()
  create(@Body() dto: CreatePrestamoDto) { return this.service.create(dto); }

  @Get()
  findAll() { return this.service.findAll(); }

  @Get(':id')
  findOne(@Param('id') id: string) { return this.service.findOne(id); }

  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  @Patch(':id/aprobar')
  aprobar(@Param('id') id: string) { return this.service.aprobar(id); }

  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  @Patch(':id/rechazar')
  rechazar(@Param('id') id: string) { return this.service.rechazar(id); }

  @Patch(':id/devolver')
  devolver(@Param('id') id: string) { return this.service.devolver(id); }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePrestamoDto) { return this.service.update(id, dto); }

  @Delete(':id')
  remove(@Param('id') id: string) { return this.service.remove(id); }
}
```

**Importante:** `RolesGuard` va DESPUES de `JwtGuard` porque necesita que `request.user` ya este poblado.

---

### herramientas.service.ts — incluir prestamo activo en findAll

Para que el frontend muestre la fecha estimada en la lista, actualiza `findAll` en `herramientas.service.ts`:

```typescript
findAll() {
  return this.prisma.herramienta.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      prestamos: {
        where: { estado: 'APROBADO' },
        select: {
          id: true,
          fechaDevolucionEstimada: true,
          vecino: { select: { name: true } },
        },
        take: 1,
      },
    },
  });
}
```

Esto expone un array `prestamos` con maximo un elemento (el prestamo activo). El frontend lo usa para mostrar el badge "En prestamo · disponible ~15 may".

---

### Endpoints nuevos

| Metodo | Ruta | Auth | Descripcion |
|--------|------|------|-------------|
| PATCH | `/prestamos/:id/aprobar` | ADMIN | Aprueba la solicitud y auto-rechaza las demas |
| PATCH | `/prestamos/:id/rechazar` | ADMIN | Rechaza la solicitud |

### Flujo completo actualizado

```
1. Vecino hace POST /prestamos        → estado: PENDIENTE (herramienta no se toca)
2. Admin hace PATCH /:id/aprobar      → estado: APROBADO
                                         herramienta: EN_PRESTAMO / disponible: false
                                         otros PENDIENTE de esa herramienta: RECHAZADO
3. Vecino devuelve: PATCH /:id/devolver → estado: DEVUELTO
                                           herramienta: DISPONIBLE / disponible: true
```
