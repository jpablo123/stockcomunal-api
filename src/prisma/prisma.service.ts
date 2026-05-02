import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

type DB = InstanceType<typeof PrismaClient>;

@Injectable()
export class PrismaService implements OnModuleInit {
  private readonly db: DB;

  constructor() {
    const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
    this.db = new PrismaClient({ adapter });
  }

  get user()        { return this.db.user; }
  get herramienta() { return this.db.herramienta; }
  get prestamo()    { return this.db.prestamo; }

  $transaction(...args: Parameters<DB['$transaction']>) {
    return (this.db.$transaction as (...a: any[]) => any)(...args);
  }

  async onModuleInit() {
    await this.db.$connect();
  }
}
