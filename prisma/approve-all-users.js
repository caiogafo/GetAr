const { PrismaClient } = require('@prisma/client');

(async () => {
  const prisma = new PrismaClient();
  try {
    const result = await prisma.user.updateMany({
      data: {
        documentStatus: 'APPROVED',
        rejectionReason: null,
      },
    });

    console.log(`[OK] Users aprovados: ${result.count}`);

    const sample = await prisma.user.findMany({
      take: 10,
      orderBy: { createdAt: 'desc' },
      select: { id: true, role: true, email: true, documentStatus: true, rejectionReason: true },
    });
    console.log('[SAMPLE]', JSON.stringify(sample, null, 2));
  } finally {
    await prisma.$disconnect();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

