-- Pet Taxi reminder calendar (additive + idempotent)
CREATE TABLE IF NOT EXISTS "PetTaxiReminder" (
    "id" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "customerName" TEXT NOT NULL,
    "petName" TEXT,
    "phone" TEXT,
    "pickupLocation" TEXT,
    "note" TEXT,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PetTaxiReminder_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PetTaxiReminder_scheduledAt_idx" ON "PetTaxiReminder"("scheduledAt");
