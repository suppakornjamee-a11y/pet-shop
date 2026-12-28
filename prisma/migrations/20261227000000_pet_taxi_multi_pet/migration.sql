-- Pet Taxi: allow selecting more than one pet per booking (additive + idempotent)
-- petIds = all selected pets; petId keeps the first selected pet for backwards compatibility
ALTER TABLE "PetTaxiReminder" ADD COLUMN IF NOT EXISTS "petIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Backfill existing single-pet bookings
UPDATE "PetTaxiReminder"
SET "petIds" = ARRAY["petId"]::TEXT[]
WHERE "petId" IS NOT NULL
  AND cardinality("petIds") = 0;
