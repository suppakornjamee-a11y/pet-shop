-- Phase 1: multi-branch support
-- Seeds BKK (default for all existing data) + CHO, backfills FKs, suffixes order codes.

-- Recreate Role enum so MANAGER can be used in this same transaction
-- (ALTER TYPE ... ADD VALUE cannot be used until the transaction commits).
CREATE TYPE "Role_new" AS ENUM ('MANAGER', 'ADMIN', 'USER', 'GROOMER');
ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "User" ALTER COLUMN "role" TYPE "Role_new" USING ("role"::text::"Role_new");
DROP TYPE "Role";
ALTER TYPE "Role_new" RENAME TO "Role";
ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'USER';

CREATE TABLE "Branch" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Branch_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Branch_code_key" ON "Branch"("code");

INSERT INTO "Branch" ("id", "code", "name", "nameEn", "isActive", "createdAt", "updatedAt")
VALUES
  ('branch_bkk', 'BKK', 'กรุงเทพ', 'Bangkok', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('branch_cho', 'CHO', 'ชลบุรี', 'Chonburi', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- User: existing ADMIN becomes MANAGER (overview, branchId null);
-- USER/GROOMER stay on BKK so existing branch staff keep working.
ALTER TABLE "User" ADD COLUMN "branchId" TEXT;
UPDATE "User" SET "role" = 'MANAGER', "branchId" = NULL WHERE "role" = 'ADMIN';
UPDATE "User" SET "branchId" = 'branch_bkk' WHERE "role" <> 'MANAGER' AND "branchId" IS NULL;
CREATE INDEX "User_branchId_idx" ON "User"("branchId");
ALTER TABLE "User" ADD CONSTRAINT "User_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- BookingRequest
ALTER TABLE "BookingRequest" ADD COLUMN "branchId" TEXT;
UPDATE "BookingRequest" SET "branchId" = 'branch_bkk' WHERE "branchId" IS NULL;
ALTER TABLE "BookingRequest" ALTER COLUMN "branchId" SET NOT NULL;
CREATE INDEX "BookingRequest_branchId_idx" ON "BookingRequest"("branchId");
ALTER TABLE "BookingRequest" ADD CONSTRAINT "BookingRequest_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RoomCategory: drop global unique name, scope per branch
DROP INDEX IF EXISTS "RoomCategory_name_key";
ALTER TABLE "RoomCategory" ADD COLUMN "branchId" TEXT;
UPDATE "RoomCategory" SET "branchId" = 'branch_bkk' WHERE "branchId" IS NULL;
ALTER TABLE "RoomCategory" ALTER COLUMN "branchId" SET NOT NULL;
CREATE UNIQUE INDEX "RoomCategory_branchId_name_key" ON "RoomCategory"("branchId", "name");
CREATE INDEX "RoomCategory_branchId_idx" ON "RoomCategory"("branchId");
ALTER TABLE "RoomCategory" ADD CONSTRAINT "RoomCategory_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Room
ALTER TABLE "Room" ADD COLUMN "branchId" TEXT;
UPDATE "Room" SET "branchId" = 'branch_bkk' WHERE "branchId" IS NULL;
ALTER TABLE "Room" ALTER COLUMN "branchId" SET NOT NULL;
CREATE INDEX "Room_branchId_idx" ON "Room"("branchId");
ALTER TABLE "Room" ADD CONSTRAINT "Room_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RoomUnit may already exist on production (schema drift / db push) or be missing on migrate-only DBs.
CREATE TABLE IF NOT EXISTS "RoomUnit" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RoomUnit_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RoomUnit_roomId_name_key" ON "RoomUnit"("roomId", "name");
CREATE INDEX IF NOT EXISTS "RoomUnit_roomId_idx" ON "RoomUnit"("roomId");
DO $$ BEGIN
  ALTER TABLE "RoomUnit" ADD CONSTRAINT "RoomUnit_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "roomUnitId" TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "boardingOptions" JSONB;
CREATE INDEX IF NOT EXISTS "Order_roomUnitId_idx" ON "Order"("roomUnitId");
DO $$ BEGIN
  ALTER TABLE "Order" ADD CONSTRAINT "Order_roomUnitId_fkey" FOREIGN KEY ("roomUnitId") REFERENCES "RoomUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "RoomUnit" ADD COLUMN IF NOT EXISTS "branchId" TEXT;
UPDATE "RoomUnit" SET "branchId" = 'branch_bkk' WHERE "branchId" IS NULL;
ALTER TABLE "RoomUnit" ALTER COLUMN "branchId" SET NOT NULL;
CREATE INDEX IF NOT EXISTS "RoomUnit_branchId_idx" ON "RoomUnit"("branchId");
DO $$ BEGIN
  ALTER TABLE "RoomUnit" ADD CONSTRAINT "RoomUnit_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- BankAccount
ALTER TABLE "BankAccount" ADD COLUMN "branchId" TEXT;
UPDATE "BankAccount" SET "branchId" = 'branch_bkk' WHERE "branchId" IS NULL;
ALTER TABLE "BankAccount" ALTER COLUMN "branchId" SET NOT NULL;
CREATE INDEX "BankAccount_branchId_idx" ON "BankAccount"("branchId");
ALTER TABLE "BankAccount" ADD CONSTRAINT "BankAccount_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Holiday: unique per branch+date
DROP INDEX IF EXISTS "Holiday_date_key";
ALTER TABLE "Holiday" ADD COLUMN "branchId" TEXT;
UPDATE "Holiday" SET "branchId" = 'branch_bkk' WHERE "branchId" IS NULL;
ALTER TABLE "Holiday" ALTER COLUMN "branchId" SET NOT NULL;
CREATE UNIQUE INDEX "Holiday_branchId_date_key" ON "Holiday"("branchId", "date");
CREATE INDEX "Holiday_branchId_idx" ON "Holiday"("branchId");
ALTER TABLE "Holiday" ADD CONSTRAINT "Holiday_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Order + suffix existing codes with -BKK
ALTER TABLE "Order" ADD COLUMN "branchId" TEXT;
UPDATE "Order" SET "branchId" = 'branch_bkk' WHERE "branchId" IS NULL;
UPDATE "Order" SET "code" = "code" || '-BKK' WHERE "code" NOT LIKE '%-BKK' AND "code" NOT LIKE '%-CHO';
ALTER TABLE "Order" ALTER COLUMN "branchId" SET NOT NULL;
CREATE INDEX "Order_branchId_idx" ON "Order"("branchId");
ALTER TABLE "Order" ADD CONSTRAINT "Order_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- StockMovement
ALTER TABLE "StockMovement" ADD COLUMN "branchId" TEXT;
UPDATE "StockMovement" SET "branchId" = 'branch_bkk' WHERE "branchId" IS NULL;
ALTER TABLE "StockMovement" ALTER COLUMN "branchId" SET NOT NULL;
CREATE INDEX "StockMovement_branchId_idx" ON "StockMovement"("branchId");
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Per-branch product stock: existing Product.stockQty becomes BKK stock; CHO starts at 0
CREATE TABLE "ProductBranchStock" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "stockQty" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProductBranchStock_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProductBranchStock_productId_branchId_key" ON "ProductBranchStock"("productId", "branchId");
CREATE INDEX "ProductBranchStock_branchId_idx" ON "ProductBranchStock"("branchId");
ALTER TABLE "ProductBranchStock" ADD CONSTRAINT "ProductBranchStock_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductBranchStock" ADD CONSTRAINT "ProductBranchStock_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "ProductBranchStock" ("id", "productId", "branchId", "stockQty", "createdAt", "updatedAt")
SELECT 'pbs_bkk_' || "id", "id", 'branch_bkk', "stockQty", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Product";

INSERT INTO "ProductBranchStock" ("id", "productId", "branchId", "stockQty", "createdAt", "updatedAt")
SELECT 'pbs_cho_' || "id", "id", 'branch_cho', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Product";

-- CustomerCredit: log originating branch (nullable for historical rows, backfilled to BKK)
ALTER TABLE "CustomerCredit" ADD COLUMN "branchId" TEXT;
UPDATE "CustomerCredit" SET "branchId" = 'branch_bkk' WHERE "branchId" IS NULL;
CREATE INDEX "CustomerCredit_branchId_idx" ON "CustomerCredit"("branchId");
ALTER TABLE "CustomerCredit" ADD CONSTRAINT "CustomerCredit_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Setting: keep global keys (branchId null); add per-branch uniqueness
DROP INDEX IF EXISTS "Setting_key_key";
ALTER TABLE "Setting" ADD COLUMN "branchId" TEXT;
CREATE INDEX "Setting_key_idx" ON "Setting"("key");
CREATE UNIQUE INDEX "Setting_branchId_key_key" ON "Setting"("branchId", "key");
-- PostgreSQL treats NULLs as distinct in UNIQUE, so also lock global keys
CREATE UNIQUE INDEX "Setting_global_key_key" ON "Setting"("key") WHERE "branchId" IS NULL;
ALTER TABLE "Setting" ADD CONSTRAINT "Setting_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Copy current shop address/phone onto BKK branch record when present
UPDATE "Branch" SET
  "address" = COALESCE((SELECT "value" FROM "Setting" WHERE "key" = 'shop_address' AND "branchId" IS NULL LIMIT 1), "address"),
  "phone" = COALESCE((SELECT "value" FROM "Setting" WHERE "key" = 'shop_phone' AND "branchId" IS NULL LIMIT 1), "phone")
WHERE "id" = 'branch_bkk';

-- PetTaxiReminder
ALTER TABLE "PetTaxiReminder" ADD COLUMN "branchId" TEXT;
UPDATE "PetTaxiReminder" SET "branchId" = 'branch_bkk' WHERE "branchId" IS NULL;
ALTER TABLE "PetTaxiReminder" ALTER COLUMN "branchId" SET NOT NULL;
CREATE INDEX "PetTaxiReminder_branchId_idx" ON "PetTaxiReminder"("branchId");
ALTER TABLE "PetTaxiReminder" ADD CONSTRAINT "PetTaxiReminder_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
