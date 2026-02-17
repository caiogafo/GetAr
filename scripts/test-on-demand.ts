/**
 * Testa o fluxo On Demand: service-types, criar pedido, available, aceitar.
 * Rodar com: npx ts-node scripts/test-on-demand.ts
 * Servidor deve estar rodando: npm run start
 */
import { PrismaClient } from '@prisma/client';

const BASE = process.env.BASE_URL || 'http://localhost:3000';

async function main() {
  const prisma = new PrismaClient();

  // 1) Garantir cliente e técnico com coordenadas (e técnico com R$/km)
  const cliente = await prisma.user.findFirst({ where: { email: 'cliente@getair.com' } });
  const tecnico = await prisma.user.findFirst({ where: { email: 'tecnico@getair.com' } });
  if (!cliente || !tecnico) {
    console.error('Rode o seed antes: npx prisma db seed');
    process.exit(1);
  }

  await prisma.user.update({
    where: { id: cliente.id },
    data: { latitude: -23.5614, longitude: -46.656 },
  });
  await prisma.user.update({
    where: { id: tecnico.id },
    data: {
      latitude: -23.562,
      longitude: -46.658,
      displacementPricePerKm: 2.5,
      minDisplacementFee: 10,
    },
  });

  const [serviceType] = await prisma.serviceType.findMany({ take: 1 });
  if (!serviceType) {
    console.error('Nenhum ServiceType no banco. Rode o seed.');
    process.exit(1);
  }

  console.log('--- 1) GET /mobile/services/service-types ---');
  const r1 = await fetch(`${BASE}/mobile/services/service-types`);
  const types = await r1.json();
  console.log('Status:', r1.status, '| Tipos:', Array.isArray(types) ? types.length : types);
  if (!Array.isArray(types) || types.length === 0) {
    console.error('Falha em service-types');
    process.exit(1);
  }

  console.log('\n--- 2) POST /mobile/services/request (On Demand) ---');
  const r2 = await fetch(`${BASE}/mobile/services/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      flow: 'on_demand',
      clientId: cliente.id,
      serviceTypeId: serviceType.id,
    }),
  });
  const created = await r2.json();
  console.log('Status:', r2.status, '| Resposta:', JSON.stringify(created, null, 2).slice(0, 500));
  if (r2.status !== 201 && r2.status !== 200) {
    console.error('Falha ao criar pedido On Demand:', created);
    process.exit(1);
  }
  const serviceId = created?.service?.id;
  if (!serviceId) {
    console.error('Resposta sem service.id');
    process.exit(1);
  }

  console.log('\n--- 3) GET /mobile/services/available?technicianId=... ---');
  const r3 = await fetch(
    `${BASE}/mobile/services/available?technicianId=${tecnico.id}&lat=${-23.562}&lng=${-46.658}&radiusKm=50`,
  );
  const available = await r3.json();
  console.log('Status:', r3.status, '| Pedidos disponíveis:', Array.isArray(available) ? available.length : available);
  if (!Array.isArray(available) || available.length === 0) {
    console.error('Nenhum pedido na lista available');
    process.exit(1);
  }
  const first = available[0];
  console.log('Primeiro pedido totalEstimated:', first.totalEstimated, '| distanceKm:', first.distanceKm);

  console.log('\n--- 4) PATCH /mobile/services/request/:id/accept ---');
  const r4 = await fetch(`${BASE}/mobile/services/request/${serviceId}/accept`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ technicianId: tecnico.id }),
  });
  const acceptRes = await r4.json();
  console.log('Status:', r4.status, '| Resposta:', acceptRes);
  if (r4.status !== 200) {
    console.error('Falha ao aceitar:', acceptRes);
    process.exit(1);
  }

  console.log('\n--- 5) GET /mobile/services/technician/:technicianId ---');
  const r5 = await fetch(`${BASE}/mobile/services/technician/${tecnico.id}`);
  const myJobs = await r5.json();
  console.log('Status:', r5.status, '| Meus atendimentos:', Array.isArray(myJobs) ? myJobs.length : myJobs);
  if (!Array.isArray(myJobs) || myJobs.length === 0) {
    console.error('Técnico deveria ter 1 pedido aceito');
    process.exit(1);
  }

  console.log('\n✅ Todos os testes do fluxo On Demand passaram.');
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
