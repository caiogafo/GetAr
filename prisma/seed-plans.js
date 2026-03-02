const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  await prisma.plan.deleteMany({});

  const plans = await prisma.plan.createMany({
    data: [
      {
        name: 'GetAr Básico',
        price: 29.90,
        role: 'CLIENTE',
        active: true,
        features: 'Kit GetAr trimestral,Relatórios personalizados do ar,Suporte prioritário,Cashback com saldo GetAr,Parcelamento em até 6x',
      },
      {
        name: 'GetAr Business',
        price: 64.90,
        role: 'CLIENTE',
        active: true,
        features: 'Kit GetAr trimestral,Relatórios personalizados do ar,Suporte prioritário,Cashback com saldo GetAr,Parcelamento em até 6x,Coleta bacteriana mensal com laudo,Dashboard avançado de análise,Agendamento automático,Diagnóstico via IoT (futuro)',
      },
      {
        name: 'GetAr Premium',
        price: 59.90,
        role: 'TECNICO',
        active: true,
        features: 'Visibilidade prioritária no app,Comissão reduzida (5%),Raio de atendimento ampliado,Acesso a crédito via GetBank,Subsídio para equipamentos',
      },
    ],
  });

  console.log('Planos criados:', plans.count);

  const all = await prisma.plan.findMany();
  console.log(JSON.stringify(all, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
