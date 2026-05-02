import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as bcrypt from 'bcrypt';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  const password = await bcrypt.hash('admin123', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@stockcomunal.com' },
    update: { role: 'ADMIN' },
    create: {
      email: 'admin@stockcomunal.com',
      name: 'Admin',
      password,
      role: 'ADMIN',
    },
  });

  console.log('Admin creado:', admin.email);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
