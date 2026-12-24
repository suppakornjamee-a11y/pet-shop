-- Pet Taxi: link customer/pet and record which staff saved the booking (additive + idempotent)
ALTER TABLE "PetTaxiReminder" ADD COLUMN IF NOT EXISTS "customerId" TEXT;
ALTER TABLE "PetTaxiReminder" ADD COLUMN IF NOT EXISTS "petId" TEXT;
ALTER TABLE "PetTaxiReminder" ADD COLUMN IF NOT EXISTS "createdById" TEXT;
ALTER TABLE "PetTaxiReminder" ADD COLUMN IF NOT EXISTS "createdByName" TEXT;

CREATE INDEX IF NOT EXISTS "PetTaxiReminder_customerId_idx" ON "PetTaxiReminder"("customerId");
CREATE INDEX IF NOT EXISTS "PetTaxiReminder_petId_idx" ON "PetTaxiReminder"("petId");
CREATE INDEX IF NOT EXISTS "PetTaxiReminder_createdById_idx" ON "PetTaxiReminder"("createdById");

DO $$ BEGIN
  ALTER TABLE "PetTaxiReminder" ADD CONSTRAINT "PetTaxiReminder_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "PetTaxiReminder" ADD CONSTRAINT "PetTaxiReminder_petId_fkey" FOREIGN KEY ("petId") REFERENCES "Pet"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "PetTaxiReminder" ADD CONSTRAINT "PetTaxiReminder_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;