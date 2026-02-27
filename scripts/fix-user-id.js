const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const TARGET_ID = '8e31553f-7ddd-4dba-83ba-202aef0345e0';
const EMAIL = 'cahpesgafo@gmail.com';

async function main() {
  const p = new PrismaClient();

  try {
    // Verifica se já existe pelo ID alvo
    const byId = await p.user.findUnique({ where: { id: TARGET_ID } });
    if (byId) {
      console.log('✅ Usuário com esse ID já existe:', byId.email);
      return;
    }

    // Existe pelo e-mail mas com ID diferente — atualiza o ID
    const byEmail = await p.user.findUnique({ where: { email: EMAIL } });
    if (byEmail) {
      // SQLite não suporta update de PK diretamente — recria
      await p.user.delete({ where: { email: EMAIL } });
      console.log('🗑  Usuário antigo removido (id:', byEmail.id, ')');
    }

    const hash = await bcrypt.hash('senha123', 10);
    const user = await p.user.create({
      data: {
        id: TARGET_ID,
        name: byEmail?.name ?? 'Carlos',
        email: EMAIL,
        document: byEmail?.document ?? '00000000191',
        phone: byEmail?.phone ?? '11999999999',
        password: hash,
        role: byEmail?.role ?? 'CLIENTE',
        cep: byEmail?.cep ?? '00000000',
        address: byEmail?.address ?? 'Rua Teste',
        number: byEmail?.number ?? '1',
        neighborhood: byEmail?.neighborhood ?? 'Centro',
        city: byEmail?.city ?? 'São Paulo',
        state: byEmail?.state ?? 'SP',
        isVerified: true,
      },
    });

    console.log('✅ Usuário recriado com ID correto:', user.id, '|', user.email);
  } finally {
    await p.$disconnect();
  }
}

main().catch(e => { console.error('❌', e.message); process.exit(1); });
