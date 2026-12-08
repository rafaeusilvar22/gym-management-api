-- Specialties em texto livre são substituídas pelo catálogo de modalidades.
ALTER TABLE "Membership" DROP COLUMN "specialties";

-- CreateTable
CREATE TABLE "Modality" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Modality_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MembershipModality" (
    "membershipId" TEXT NOT NULL,
    "modalityId" TEXT NOT NULL,

    CONSTRAINT "MembershipModality_pkey" PRIMARY KEY ("membershipId", "modalityId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Modality_tenantId_name_key" ON "Modality"("tenantId", "name");

-- CreateIndex
CREATE INDEX "Modality_tenantId_idx" ON "Modality"("tenantId");

-- CreateIndex
CREATE INDEX "MembershipModality_modalityId_idx" ON "MembershipModality"("modalityId");

-- AddForeignKey
ALTER TABLE "Modality" ADD CONSTRAINT "Modality_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembershipModality" ADD CONSTRAINT "MembershipModality_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembershipModality" ADD CONSTRAINT "MembershipModality_modalityId_fkey" FOREIGN KEY ("modalityId") REFERENCES "Modality"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Semeia as modalidades iniciais nas academias que já existem.
INSERT INTO "Modality" ("id", "tenantId", "name")
SELECT gen_random_uuid()::text, t."id", m.name
FROM "Tenant" t
CROSS JOIN (VALUES ('Musculação'), ('Funcional'), ('Dança'), ('Luta'), ('Natação'), ('Pilates'), ('Yoga'), ('Spinning'), ('CrossFit'), ('Hidroginástica')) AS m(name)
ON CONFLICT DO NOTHING;
