import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PasswordService } from '../auth/password.service.js';
import { PrismaClient } from '../generated/prisma/client.js';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
const name = process.env.ADMIN_NAME ?? null;
const databaseUrl = process.env.DATABASE_URL;

if (!email || !password || password.length < 12 || !databaseUrl) {
  console.error('Defina ADMIN_EMAIL, ADMIN_PASSWORD (mínimo 12 caracteres) e DATABASE_URL no .env');
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

try {
  const passwordHash = await new PasswordService().hash(password);

  // Se o usuário já existir, só garante o papel de administrador.
  // A senha existente não é alterada.
  const admin = await prisma.user.upsert({
    where: { email },
    update: { isPlatformAdmin: true },
    create: { email, passwordHash, name, isPlatformAdmin: true },
  });

  console.log(`Administrador da plataforma pronto: ${admin.email}`);
} finally {
  await prisma.$disconnect();
}
