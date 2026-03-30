/**
 * Cria 1 ServiceRequest On Demand em tempo real (Disponível) e 1 PMOC (Pendente).
 * Uso: node scripts/seed-rt-pmoc.mjs
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const CLIENT_EMAIL = 'cliente.teste@getair.dev';
const TECH_EMAIL = 'tecnico.teste@getair.dev';

async function main() {
  const client = await prisma.user.findUnique({ where: { email: CLIENT_EMAIL } });
  const tech = await prisma.user.findUnique({ where: { email: TECH_EMAIL } });
  if (!client || !tech) throw new Error('Usuários de teste não encontrados. Rode antes o seed de usuários.');

  // Coordenadas SP (para On Demand e raio de técnicos)
  const lat = -23.55052;
  const lng = -46.633308;

  await prisma.user.update({
    where: { id: client.id },
    data: { latitude: lat, longitude: lng },
  });
  await prisma.user.update({
    where: { id: tech.id },
    data: {
      latitude: lat + 0.02,
      longitude: lng + 0.02,
      displacementPricePerKm: 2.5,
      minDisplacementFee: 10,
    },
  });

  let address = await prisma.address.findFirst({
    where: { userId: client.id, isDefault: true },
  });
  if (!address) {
    address = await prisma.address.findFirst({ where: { userId: client.id } });
  }
  if (!address) {
    address = await prisma.address.create({
      data: {
        userId: client.id,
        title: 'Casa Teste',
        cep: '01001000',
        street: 'Rua Teste QA',
        number: '100',
        neighborhood: 'Centro',
        city: 'Sao Paulo',
        state: 'SP',
        isDefault: true,
        latitude: lat,
        longitude: lng,
      },
    });
  } else {
    address = await prisma.address.update({
      where: { id: address.id },
      data: { latitude: lat, longitude: lng },
    });
  }

  const serviceType =
    (await prisma.serviceType.findFirst({ where: { isActive: true, name: 'Higienizacao Simples' } })) ||
    (await prisma.serviceType.findFirst({ where: { isActive: true } }));

  if (!serviceType) throw new Error('Nenhum ServiceType ativo no banco.');

  const rtDesc = '[AUTO-TEST] On Demand em tempo real (Disponível)';
  const existingRt = await prisma.serviceRequest.findFirst({
    where: { clientId: client.id, description: rtDesc },
  });

  let rt;
  if (existingRt) {
    rt = await prisma.serviceRequest.update({
      where: { id: existingRt.id },
      data: {
        flow: 'on_demand',
        serviceTypeId: serviceType.id,
        type: serviceType.name,
        status: 'Disponível',
        technicianId: null,
        baseValue: serviceType.basePrice,
        addressId: address.id,
        scheduledDate: new Date(),
        period: 'Tarde',
        startTime: '15:00',
        biddingEndsAt: null,
        price: null,
        displacementValue: null,
        acceptedAt: null,
      },
    });
  } else {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    rt = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        addressId: address.id,
        flow: 'on_demand',
        serviceTypeId: serviceType.id,
        type: serviceType.name,
        description: rtDesc,
        status: 'Disponível',
        baseValue: serviceType.basePrice,
        scheduledDate: now,
        period: hourToPeriod(now.getHours()),
        startTime: `${hh}:${mm}`,
        biddingEndsAt: null,
      },
    });
  }

  const pmocObs = '[AUTO-TEST] PMOC de homologação — mural Pendente';
  let pmoc = await prisma.pmocRequest.findFirst({
    where: { userId: client.id, observations: pmocObs },
  });

  if (!pmoc) {
    pmoc = await prisma.pmocRequest.create({
      data: {
        userId: client.id,
        cnpj: '12345678000199',
        companyName: 'Empresa Teste PMOC LTDA',
        cep: '01001000',
        address: 'Rua Teste QA',
        number: '200',
        complement: 'Sala 1',
        neighborhood: 'Centro',
        city: 'Sao Paulo',
        state: 'SP',
        contractDuration: '12 meses',
        maintenanceType: 'Preventiva',
        observations: pmocObs,
        status: 'Pendente',
        equipments: {
          create: [{ type: 'Ar-condicionado', quantity: 3, name: 'Split 12000 BTU' }],
        },
        photos: {
          create: [{ url: 'https://placeholder/placeholder-pmoc.jpg' }],
        },
      },
    });
  }

  console.log(
    JSON.stringify(
      {
        onDemandRealTime: {
          id: rt.id,
          status: rt.status,
          flow: rt.flow,
          type: rt.type,
          clientEmail: CLIENT_EMAIL,
        },
        pmoc: {
          id: pmoc.id,
          status: pmoc.status,
          userId: pmoc.userId,
        },
      },
      null,
      2,
    ),
  );
}

function hourToPeriod(h) {
  if (h < 12) return 'Manhã';
  if (h < 18) return 'Tarde';
  return 'Noite';
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
