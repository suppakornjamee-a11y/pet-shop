-- Pet Taxi: estimated fare + its own payments (additive + idempotent)
-- Payments live in their own table on purpose: they are never mixed with orders, order payments or reports.
-- fare NULL = no fare recorded (every booking made before this change)
ALTER TABLE "PetTaxiReminder" ADD COLUMN IF NOT EXISTS "fare" JSONB;

CREATE TABLE IF NOT EXISTS "PetTaxiPayment" (
    "id" TEXT NOT NULL,
    "reminderId" TEXT NOT NULL,
    "bankAccountId" TEXT,
    "amount" INTEGER NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "qrPayload" TEXT,
    "expiresAt" TIMESTAMP(3),
    "slipUrl" TEXT,
    "submittedAt" TIMESTAMP(3),
    "verifiedById" TEXT,
    "verifiedByName" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PetTaxiPayment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PetTaxiPayment_reminderId_idx" ON "PetTaxiPayment"("reminderId");

DO $$ BEGIN
  ALTER TABLE "PetTaxiPayment" ADD CONSTRAINT "PetTaxiPayment_reminderId_fkey"
    FOREIGN KEY ("reminderId") REFERENCES "PetTaxiReminder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "PetTaxiPayment" ADD CONSTRAINT "PetTaxiPayment_bankAccountId_fkey"
    FOREIGN KEY ("bankAccountId") REFERENCES "BankAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
