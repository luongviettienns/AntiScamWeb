import { prisma } from '../src/config/prisma.ts';

async function main() {
  const user = await prisma.user.findUnique({
    where: { email: 'luongviettienns@gmail.com' },
    select: { id: true, name: true, email: true, role: true, status: true },
  });

  console.log(JSON.stringify(user));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
