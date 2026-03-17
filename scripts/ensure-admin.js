/**
 * Garante que o usuário admin@getair.com existe com senha 123456.
 * Rode na mesma pasta do backend (mesmo .env e banco do app): node scripts/ensure-admin.js
 */
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function main() {
  const senha = await bcrypt.hash('123456', 10);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@getair.com' },
    update: { password: senha, role: 'ADMIN' },
    create: {
      role: 'ADMIN',
      name: 'Admin Get Air',
      document: '00000000191',
      email: 'admin@getair.com',
      phone: '11900000000',
      password: senha,
      isVerified: true,
      cep: '01310100',
      address: 'Avenida Paulista',
      number: '1',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
    },
  });
  console.log('OK – Admin garantido:', admin.email);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
