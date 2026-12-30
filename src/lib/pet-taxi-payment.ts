import type { Prisma } from "@/generated/prisma/client";
import type { PaymentStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { buildPromptPayPayload } from "@/lib/promptpay";

/**
 * การชำระเงินของ Pet Taxi (ฝั่งเซิร์ฟเวอร์) — แยกตารางของตัวเอง ไม่ปนกับออเดอร์/รายงาน
 * การจองหนึ่งมีรายการชำระได้หลายรอบ เช่น จ่ายแล้วค่อยเพิ่มค่าทำความสะอาดทีหลัง ระบบออก QR เฉพาะส่วนที่ขาด
 */
export const PET_TAXI_PAYMENT_TTL_MS = 15 * 60 * 1000; // 15 นาที เท่ากับ QR ฝั่งโรงแรม/อาบน้ำ

type Tx = Prisma.TransactionClient;

export async function petTaxiPromptPayAccount(branchId: string) {
  return (
    (await prisma.bankAccount.findFirst({ where: { branchId, type: "PROMPTPAY", active: true, isDefault: true } })) ??
    (await prisma.bankAccount.findFirst({ where: { branchId, type: "PROMPTPAY", active: true } }))
  );
}
type Account = Awaited<ReturnType<typeof petTaxiPromptPayAccount>>;

/** ค่าของ QR รอบใหม่ (อายุ 15 นาที) — ร้านยังไม่ตั้งบัญชีพร้อมเพย์ก็สร้างรายการไว้ก่อนได้ แค่ยังไม่มี QR */
export function newPetTaxiQr(account: Account, amount: number) {
  return {
    status: "PENDING" as const,
    amount,
    bankAccountId: account?.id ?? null,
    qrPayload: account?.promptpayId ? buildPromptPayPayload(account.promptpayId, amount) : null,
    expiresAt: new Date(Date.now() + PET_TAXI_PAYMENT_TTL_MS),
    slipUrl: null,
    submittedAt: null,
    rejectReason: null,
  };
}

export class PetTaxiSlipPendingError extends Error {}

/**
 * ปรับรายการที่รอชำระให้ตรงกับยอดล่าสุดของการจอง (เรียกในทรานแซกชันเดียวกับการบันทึกการจอง)
 * - ลูกค้าแนบสลิปไว้แล้วแต่ยอดเปลี่ยน → โยน PetTaxiSlipPendingError ให้พนักงานตรวจสลิปก่อน
 * - ชำระครบแล้ว → ไม่ต้องมีรายการรอชำระ
 */
export async function syncPetTaxiPayment(tx: Tx, reminderId: string, total: number, account: Account) {
  const payments = await tx.petTaxiPayment.findMany({
    where: { reminderId },
    orderBy: { createdAt: "asc" },
    select: { id: true, status: true, amount: true },
  });
  const verified = payments.filter((p) => p.status === "VERIFIED").reduce((s, p) => s + p.amount, 0);
  const open = payments.filter((p) => p.status !== "VERIFIED").at(-1) ?? null;
  const due = Math.max(0, total - verified);
  if (open && open.amount === due) return;
  if (open?.status === "SUBMITTED") throw new PetTaxiSlipPendingError();
  if (!open) {
    if (due > 0) await tx.petTaxiPayment.create({ data: { reminderId, ...newPetTaxiQr(account, due) } });
    return;
  }
  // เงื่อนไขสถานะอยู่ในคำสั่งเอง — กันลูกค้าส่งสลิปเข้ามาพอดีระหว่างที่พนักงานกำลังแก้ยอด
  const where = { id: open.id, status: { notIn: ["SUBMITTED", "VERIFIED"] as PaymentStatus[] } };
  const changed =
    due > 0
      ? await tx.petTaxiPayment.updateMany({ where, data: newPetTaxiQr(account, due) })
      : await tx.petTaxiPayment.deleteMany({ where });
  if (changed.count === 0) throw new PetTaxiSlipPendingError();
}
