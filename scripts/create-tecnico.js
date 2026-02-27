const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

async function main() {
  const p = new PrismaClient();

  try {
    const existing = await p.user.findUnique({ where: { email: 'tecnico@getair.com' } });
    if (existing) {
      console.log('⚠️  Usuário já existe:', existing.id);
      return;
    }

    const hash = await bcrypt.hash('senha123', 10);

    const user = await p.user.create({
      data: {
        name: 'Técnico GetAir',
        email: 'tecnico@getair.com',
        document: '11111111111',
        phone: '11988888888',
        password: hash,
        role: 'TECNICO',
        isVerified: true,
        documentStatus: 'APPROVED',
        isActive: true,
        cep: '01310100',
        address: 'Avenida Paulista',
        number: '1000',
        neighborhood: 'Bela Vista',
        city: 'São Paulo',
        state: 'SP',
      },
    });

    await p.profile.create({
      data: {
        userId: user.id,
        role: 'TECNICO',
        isDefault: true,
        name: user.name,
        document: user.document,
        cep: user.cep,
        address: user.address,
        number: user.number,
        neighborhood: user.neighborhood,
        city: user.city,
        state: user.state,
        documentStatus: 'APPROVED',
        isActive: true,
      },
    });

    console.log('✅ Técnico criado com sucesso!');
    console.log('   ID:    ', user.id);
    console.log('   Email: ', user.email);
    console.log('   Senha: ', 'senha123');
    console.log('   Role:  ', user.role);
    console.log('   Verificado:', user.isVerified);
  } finally {
    await p.$disconnect();
  }
}

main().catch(e => { console.error('❌', e.message); process.exit(1); });
