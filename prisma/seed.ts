import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const senhaPadrao = await bcrypt.hash('123456', 10);

  // Tabela GetAR - Serviços padronizados (On Demand)
  const countTypes = await prisma.serviceType.count();
  if (countTypes === 0) {
    await prisma.serviceType.createMany({
      data: [
        { name: 'Higienização Simples', basePrice: 150, estimatedMinutes: 60 },
        { name: 'Manutenção Preventiva', basePrice: 200, estimatedMinutes: 90 },
        { name: 'Recarga de Gás', basePrice: 350, estimatedMinutes: 120 },
      ],
    });
    console.log('Tipos de serviço (GetAR) criados.');
  }

  // Cliente
  const cliente = await prisma.user.upsert({
    where: { email: 'cliente@getair.com' },
    update: {},
    create: {
      role: 'CLIENTE',
      name: 'João Cliente',
      document: '12345678901',
      email: 'cliente@getair.com',
      phone: '11987654321',
      password: senhaPadrao,
      isVerified: true,
      cep: '01310100',
      address: 'Avenida Paulista',
      number: '1000',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
    },
  });
  console.log('Usuário criado (cliente):', cliente.email);

  // Técnico
  const tecnico = await prisma.user.upsert({
    where: { email: 'tecnico@getair.com' },
    update: {},
    create: {
      role: 'TECNICO',
      name: 'Maria Técnica',
      document: '98765432100',
      email: 'tecnico@getair.com',
      phone: '11912345678',
      password: senhaPadrao,
      isVerified: true,
      documentStatus: 'APPROVED',
      cep: '01310100',
      address: 'Avenida Paulista',
      number: '500',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
      category: 'Manutenção de Ar-condicionado',
      workDescription: 'Instalação e manutenção de equipamentos de climatização.',
    },
  });
  console.log('Usuário criado (técnico):', tecnico.email);

  // Administrador (painel web gerencial – só este role pode acessar /admin)
  const admin = await prisma.user.upsert({
    where: { email: 'admin@getair.com' },
    update: { password: senhaPadrao, role: 'ADMIN' },
    create: {
      role: 'ADMIN',
      name: 'Admin Get Air',
      document: '00000000191',
      email: 'admin@getair.com',
      phone: '11900000000',
      password: senhaPadrao,
      isVerified: true,
      cep: '01310100',
      address: 'Avenida Paulista',
      number: '1',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
    },
  });
  console.log('Usuário criado (admin):', admin.email);

  // Backfill: garantir que todo User tenha pelo menos um Profile
  const users = await prisma.user.findMany();
  for (const user of users) {
    const count = await prisma.profile.count({ where: { userId: user.id } });
    if (count === 0) {
      await prisma.profile.create({
        data: {
          userId: user.id,
          role: user.role,
          isDefault: true,
          name: user.name,
          document: user.document,
          birthDate: user.birthDate,
          photo: user.photo,
          cep: user.cep,
          address: user.address,
          number: user.number,
          complement: user.complement,
          neighborhood: user.neighborhood,
          city: user.city,
          state: user.state,
          addressNickname: user.addressNickname,
          companyName: user.companyName,
          tradingName: user.tradingName,
          cnpj: user.cnpj,
          companyType: user.companyType,
          legalRepName: user.legalRepName,
          legalRepCpf: user.legalRepCpf,
          documentStatus: user.documentStatus,
          rejectionReason: user.rejectionReason,
          isActive: user.isActive,
          category: user.category,
          workDescription: user.workDescription,
          stars: user.stars,
          latitude: user.latitude,
          longitude: user.longitude,
        },
      });
      console.log('Perfil criado para:', user.email);
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
