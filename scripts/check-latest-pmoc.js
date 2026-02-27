const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

async function main() {
  const list = await p.pmocRequest.findMany({
    orderBy: { createdAt: 'desc' },
    take: 5,
    include: { user: { select: { name: true, email: true } } },
  });
  console.log(JSON.stringify(list, null, 2));
}

main()
  .catch((e) => console.error(e))
  .finally(() => p.$disconnect());
