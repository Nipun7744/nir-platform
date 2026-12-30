-- CreateEnum
CREATE TYPE "UniversityType" AS ENUM ('PUBLIC', 'PRIVATE');

-- AlterTable
ALTER TABLE "Innovation" ADD COLUMN     "universityId" TEXT,
ADD COLUMN     "universityNotApplicable" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "University" (
    "id" TEXT NOT NULL,
    "ugcId" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameBn" TEXT,
    "type" "UniversityType" NOT NULL,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "website" TEXT,
    "marker" TEXT,
    "notices" JSONB NOT NULL DEFAULT '[]',
    "sourceUpdatedAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "University_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "University_ugcId_key" ON "University"("ugcId");

-- CreateIndex
CREATE UNIQUE INDEX "University_slug_key" ON "University"("slug");

-- CreateIndex
CREATE INDEX "University_type_nameEn_idx" ON "University"("type", "nameEn");

-- CreateIndex
CREATE INDEX "Innovation_universityId_idx" ON "Innovation"("universityId");

-- AddForeignKey
ALTER TABLE "Innovation" ADD CONSTRAINT "Innovation_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE SET NULL ON UPDATE CASCADE;
