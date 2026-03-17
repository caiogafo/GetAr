require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.user
  .findUnique({
    where: { email: 'admin@getair.com' },
    select: { id: true, email: true, role: true },
  })
  .then((u) => {
    console.log('Admin no banco:', u ? JSON.stringify(u, null, 2) : 'NAO ENCONTRADO');
    p.$disconnect();
  })
  .catch((e) => {
    console.error(e);
    p.$disconnect();
  });
