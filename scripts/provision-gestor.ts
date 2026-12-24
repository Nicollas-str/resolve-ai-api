import 'dotenv/config';

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const databaseUrl = process.env.DATABASE_URL;
const gestorEmail = process.env.GESTOR_EMAIL?.trim().toLowerCase();
const confirmation = process.env.PROVISION_GESTOR_CONFIRM;

if (!databaseUrl) {
  throw new Error('DATABASE_URL não foi configurada.');
}

if (!gestorEmail) {
  throw new Error('Informe GESTOR_EMAIL.');
}

if (confirmation !== 'YES') {
  throw new Error('Confirme a operação usando PROVISION_GESTOR_CONFIRM=YES.');
}

const adapter = new PrismaPg({
  connectionString: databaseUrl,
});

const prisma = new PrismaClient({ adapter });

try {
  const user = await prisma.user.findUnique({
    where: { email: gestorEmail },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  });

  if (!user) {
    throw new Error(`Nenhum usuário encontrado com o e-mail ${gestorEmail}.`);
  }

  if (user.role === 'GESTOR') {
    console.log('Este usuário já é GESTOR.');
    process.exitCode = 0;
  } else {
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: { role: 'GESTOR' },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
    });

    console.log('Gestor provisionado com sucesso:');
    console.table(updatedUser);
  }
} catch (error) {
  console.error('Erro ao provisionar gestor:', error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
