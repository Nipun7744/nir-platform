import { PrismaClient } from '@prisma/client';
import { seedUniversities } from './university-seed';

const prisma = new PrismaClient();

seedUniversities(prisma)
  .then(() => console.log('UGC university master list seeded.'))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
