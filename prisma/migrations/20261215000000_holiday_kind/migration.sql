-- วันหยุดแบ่งเป็น "ปกติ" (แสดงเฉยๆ) กับ "พิเศษ" (คิดค่าธรรมเนียม) — แถวเดิมทั้งหมดคือวันหยุดพิเศษ
-- CreateEnum
CREATE TYPE "HolidayKind" AS ENUM ('NORMAL', 'SPECIAL');

-- AlterTable
ALTER TABLE "Holiday" ADD COLUMN     "kind" "HolidayKind" NOT NULL DEFAULT 'SPECIAL';
