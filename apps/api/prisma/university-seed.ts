import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Prisma, PrismaClient, UniversityType } from '@prisma/client';

type UniversitySeed = {
  ugcId: number;
  type: UniversityType;
  slug: string;
  nameEn: string;
  nameBn: string | null;
  aliases: string[];
  website: string | null;
  marker: string | null;
  notices: Prisma.InputJsonValue;
};

const universitySource = JSON.parse(
  readFileSync(join(__dirname, 'data', 'ugc-universities.json'), 'utf8'),
) as { sourceUpdatedAt: string; universities: UniversitySeed[] };

export async function seedUniversities(prisma: PrismaClient) {
  for (const university of universitySource.universities) {
    const data = {
      ...university,
      sourceUpdatedAt: new Date(universitySource.sourceUpdatedAt),
      isActive: true,
    };
    await prisma.university.upsert({
      where: { ugcId: university.ugcId },
      update: data,
      create: data,
    });
  }
  await prisma.university.updateMany({
    where: { ugcId: { notIn: universitySource.universities.map((university) => university.ugcId) } },
    data: { isActive: false },
  });
}
