const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

async function main() {
  const p = new PrismaClient();
  const email = process.argv[2];
  const novaSenha = process.argv[3] || 'senha123';

  if (!email) {
    console.error('Uso: node reset-senha.js <email> [nova_senha]');
    process.exit(1);
  }

  const hash = await bcrypt.hash(novaSenha, 10);
  const user = await p.user.update({
    where: { email },
    data: { password: hash },
    select: { id: true, name: true, email: true },
  });

  console.log('✅ Senha redefinida com sucesso!');
  console.log('   Nome: ', user.name);
  console.log('   Email:', user.email);
  console.log('   Senha:', novaSenha);

  await p.$disconnect();
}

main().catch(e => { console.error('❌', e.message); process.exit(1); });
