const { PrismaClient } = require('@prisma/client');

async function main() {
  const p = new PrismaClient();
  try {
    const user = await p.user.findUnique({
      where: { email: 'caiogafo@gmail.com' },
    });

    if (!user) {
      console.log('NO_USER');
    } else {
      console.log('HAS_USER', JSON.stringify({
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        isVerified: user.isVerified,
        isActive: user.isActive,
      }, null, 2));
    }
  } catch (e) {
    console.error('ERR', e.message);
  } finally {
    await p.$disconnect();
  }
}

main();

