"use server";

// เรียกได้โดยไม่ต้องล็อกอินพนักงาน (ผ่าน LINE LIFF เท่านั้น) — ทุกฟังก์ชันต้องยืนยันตัวตนด้วย verifyLiffIdToken()
// และเช็คว่าเป็นการจองของลูกค้าคนนั้นก่อนเสมอ ทำได้แค่ "ดูยอดของตัวเอง" กับ "แนบสลิป"
// ห้ามเพิ่มฟังก์ชันยืนยัน/ปฏิเสธเงินที่นี่ — อยู่ใน actions/pet-taxi-payments.ts ที่บังคับล็อกอินพนักงาน

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { verifyLiffIdToken } from "@/lib/line";
import { parsePetTaxiFare } from "@/lib/pet-taxi-fare";
import { MAX_SLIPS, encodeSlipUrls, parseSlipUrls } from "@/lib/slip-urls";
import type { ActionResult } from "./customers";

/** ยอด/QR ของการจอง Pet Taxi ของตัวเอง — ไม่พบกับไม่ใช่ของคุณตอบเหมือนกัน กันเดารหัส */
export async function getLiffPetTaxiPayment(idToken: string, reminderId: string) {
  const identity = await verifyLiffIdToken(idToken);
  if (!identity) {
    return { ok: false as const, error: "เซสชันหมดอายุ กรุณาเปิดลิงก์นี้ใหม่จาก LINE", code: "LIFF_AUTH_EXPIRED" as const };
  }
  const r = await prisma.petTaxiReminder.findUnique({
    where: { id: reminderId },
    select: {
      scheduledAt: true,
      petName: true,
      pickupLocation: true,
      fare: true,
      customer: { select: { lineUserId: true } },
      payments: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          amount: true,
          status: true,
          qrPayload: true,
          expiresAt: true,
          rejectReason: true,
          bankAccount: { select: { bankName: true, accountName: true, accountNumber: true } },
        },
      },
    },
  });
  if (!r || !r.customer?.lineUserId || r.customer.lineUserId !== identity.userId) {
    return { ok: false as const, error: "ไม่พบการจองนี้" };
  }
  return {
    ok: true as const,
    scheduledAt: r.scheduledAt.toISOString(),
    petName: r.petName,
    pickupLocation: r.pickupLocation,
    fare: parsePetTaxiFare(r.fare),
    payments: r.payments.map((p) => ({
      ...p,
      purpose: "BALANCE" as const,
      expiresAt: p.expiresAt?.toISOString() ?? null,
    })),
  };
}

/** ลูกค้าแนบสลิป — เปลี่ยนเป็น "รอตรวจสอบ" เท่านั้น พนักงานต้องกดยืนยันเองเสมอ */
export async function liffSubmitPetTaxiSlip(
  idToken: string,
  paymentId: string,
  slipUrls: string[]
): Promise<ActionResult> {
  const identity = await verifyLiffIdToken(idToken);
  if (!identity) {
    return { ok: false, error: "เซสชัน LINE หมดอายุ กรุณาเปิดหน้านี้ใหม่จากแอป LINE", code: "LIFF_AUTH_EXPIRED" };
  }
  const newSlips = Array.isArray(slipUrls)
    ? slipUrls.filter((u) => typeof u === "string" && u.startsWith("data:image/"))
    : [];
  if (newSlips.length === 0) return { ok: false, error: "กรุณาแนบรูปสลิป" };
  if (newSlips.length > MAX_SLIPS) return { ok: false, error: `แนบสลิปได้ไม่เกิน ${MAX_SLIPS} รูป` };

  const payment = await prisma.petTaxiPayment.findUnique({
    where: { id: paymentId },
    select: {
      status: true,
      slipUrl: true,
      reminder: { select: { customer: { select: { lineUserId: true } } } },
    },
  });
  const owner = payment?.reminder.customer?.lineUserId;
  if (!payment || !owner || owner !== identity.userId) return { ok: false, error: "ไม่พบรายการชำระเงินนี้" };

  // สลิปที่ถูกปฏิเสธมักเพราะยอดยังไม่ครบ — แนบใหม่ให้ต่อท้ายของเดิม พนักงานจะเห็นทุกรอบที่โอนมา
  const slips =
    payment.status === "REJECTED" ? [...parseSlipUrls(payment.slipUrl), ...newSlips].slice(-MAX_SLIPS) : newSlips;
  const updated = await prisma.petTaxiPayment.updateMany({
    where: { id: paymentId, status: { not: "VERIFIED" } },
    data: { slipUrl: encodeSlipUrls(slips), status: "SUBMITTED", submittedAt: new Date() },
  });
  if (updated.count === 0) return { ok: false, error: "รายการนี้ยืนยันแล้ว ไม่ต้องส่งสลิปซ้ำ" };
  revalidatePath("/calendar-pet-taxi");
  revalidatePath("/orders/pet-taxi");
  return { ok: true, message: "ส่งสลิปเรียบร้อย รอเจ้าหน้าที่ตรวจสอบ" };
}
