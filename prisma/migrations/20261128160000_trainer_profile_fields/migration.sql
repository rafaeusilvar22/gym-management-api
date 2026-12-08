-- AlterTable
ALTER TABLE "Membership" ADD COLUMN "phone" TEXT,
ADD COLUMN "cref" TEXT,
ADD COLUMN "specialties" TEXT[] DEFAULT ARRAY[]::TEXT[];
