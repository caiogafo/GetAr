/**
 * Script único: troca a senha do usuário usando a mesma lógica do endpoint PATCH /mobile/change-password.
 * Uso: node scripts/test-change-password.js
 */
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

const EMAIL = 'tecnico@getair.com';
const CURRENT_PASSWORD = 'senha123';
const NEW_PASSWORD = '123456';

async function main() {
  console.log('Buscando usuário:', EMAIL);
  const user = await prisma.user.findUnique({ where: { email: EMAIL } });
  if (!user) {
    console.error('Usuário não encontrado.');
    process.exit(1);
  }

  console.log('Validando senha atual...');
  const valid = await bcrypt.compare(CURRENT_PASSWORD, user.password);
  if (!valid) {
    console.error('Senha atual incorreta.');
    process.exit(1);
  }

  if (NEW_PASSWORD.length < 6) {
    console.error('Nova senha deve ter no mínimo 6 caracteres.');
    process.exit(1);
  }

  const hashed = await bcrypt.hash(NEW_PASSWORD, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: { password: hashed },
  });

  console.log('Senha alterada com sucesso! Nova senha:', NEW_PASSWORD);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
