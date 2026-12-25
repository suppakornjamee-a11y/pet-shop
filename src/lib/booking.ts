import type { OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import {
  SLOT_CAPACITY,
  TIME_SLOTS,
  buildSlotDate,
  isPastSlot,
  isValidDateStr,
  isValidTimeStr,
  thaiDayRange,
  toThaiTimeStr,
} from "@/lib/slots";

export type OrderForHold = {
  status: OrderStatus;
  queueHoldExpiresAt?: Date | null;
  payments: { status: PaymentStatus; expiresAt: Date | null }[];
};

/**
 * ออเดอร์นี้ "กันคิว" อยู่หรือไม่
 * - ชำระแล้ว/มัดจำแล้ว/กำลังทำ/เสร็จสิ้น → กันแน่นอน
 * - รอตรวจคิว + ยังไม่ครบกำหนด queueHoldExpiresAt (1 ชม. นับจากลูกค้าจอง) → กันชั่วคราว
 * - รอชำระ + มี payment ที่ยืนยันแล้ว/ส่งสลิปแล้ว/ยังไม่หมดอายุ → กันชั่วคราว
 * - ยกเลิก หรือไม่มี payment ไหนกันคิวอยู่เลย → ไม่กัน (คืนคิว)
 */
export function isSlotHolding(o: OrderForHold, now: Date = new Date()): boolean {
  // ยกเลิก / รอเลือกวันเวลาใหม่ (แอดมินแจ้งคิวไม่ว่าง) — ไม่กันคิว ให้คนอื่นจองช่วงนั้นได้
  if (o.status === "CANCELLED" || o.status === "RESCHEDULE_REQUIRED") return false;
  if (o.status === "PENDING_APPROVAL") {
    // รอเช็คคิว = ลูกค้าจองเองผ่าน LINE รอพนักงานยืนยัน ต้องกันคิวไว้ ไม่งั้นคนอื่นจองทับระหว่างรอ
    // แต่กันไว้ไม่เกิน 1 ชม. (queueHoldExpiresAt) — เลยกำหนดแล้วพนักงานยังไม่อนุมัติ/ปฏิเสธ ถือว่าไม่กันคิวอีกต่อไป
    // (ออเดอร์ที่พนักงานสร้างเอง ไม่มีกำหนดนี้ — queueHoldExpiresAt เป็น null จึงกันไว้ไม่มีกำหนดเหมือนเดิม)
    return !o.queueHoldExpiresAt || o.queueHoldExpiresAt.getTime() > now.getTime();
  }
  if (o.status === "PAID" || o.status === "DEPOSIT_PAID" || o.status === "IN_PROGRESS" || o.status === "COMPLETED") {
    return true;
  }
  // PENDING_PAYMENT
  if (o.payments.length === 0) return true; // เผื่อไม่มี payment เลย (ไม่ควรเกิด) — กันไว้ก่อน
  return o.payments.some((p) => {
    if (p.status === "REJECTED") return false;
    if (p.status === "PENDING" && p.expiresAt && p.expiresAt.getTime() < now.getTime()) {
      return false; // QR หมดอายุและยังไม่ได้จ่าย
    }
    return true; // VERIFIED, SUBMITTED, หรือ PENDING ที่ยังไม่หมดอายุ → กันชั่วคราว
  });
}

/**
 * เช็คว่า slot คิวส่วนกลางนี้ยังรับได้ไหม — ออเดอร์ที่ "กันคิว" อยู่ยังไม่ครบ SLOT_CAPACITY ตัว
 * แยกพูลคิวตาม queueType (BATH = จองอาบน้ำ, OTHER = จองบริการอื่นๆ, PET_TAXI = จองเพ็ทแท็กซี่) ไม่แย่งเวลากัน
 * ออเดอร์เก่าก่อนมีฟีเจอร์นี้ (queueType เป็น null) ถือเป็นพูล BATH
 */
export async function isSlotAvailable(
  dateStr: string,
  timeStr: string,
  excludeOrderId?: string,
  queueType: "BATH" | "OTHER" | "PET_TAXI" = "BATH",
  branchId?: string
): Promise<boolean> {
  if (!isValidDateStr(dateStr) || !isValidTimeStr(timeStr)) return false;
  const at = buildSlotDate(dateStr, timeStr);
  const orders = await prisma.order.findMany({
    where: {
      appointmentAt: at,
      ...(branchId ? { branchId } : {}),
      ...(queueType === "BATH" ? { OR: [{ queueType: "BATH" }, { queueType: null }] } : { queueType }),
      ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}),
    },
    select: {
      status: true,
      queueHoldExpiresAt: true,
      payments: { select: { status: true, expiresAt: true } },
    },
  });
  return orders.filter((o) => isSlotHolding(o)).length < SLOT_CAPACITY;
}

/**
 * ช่วงเวลาสำเร็จรูป "แรกของวันนั้น" ที่ยังจองได้ — ไม่ผ่านมาแล้ว และคิวที่กันไว้ยังไม่ครบ SLOT_CAPACITY
 * คืน null ถ้าเต็มหมดทั้งวัน
 *
 * ใช้เป็นเวลาตั้งต้นให้ปุ่มเปิดออเดอร์ในหน้าปฏิทิน เพราะ /orders/new บังคับว่าต้องมีทั้งวันและเวลา
 * ถึงจะเข้าฟอร์มได้ (ไม่งั้นเด้งกลับปฏิทิน) — พนักงานยังแก้เวลาในฟอร์มต่อได้เอง
 *
 * ดึงออเดอร์ของทั้งวันมาทีเดียวแล้วค่อยไล่เทียบ แทนที่จะเรียก isSlotAvailable ทีละช่วง
 * (ซึ่งจะกลายเป็น query เท่าจำนวนช่วงเวลา) แต่ยังตัดสิน "กันคิวอยู่ไหม" ด้วย isSlotHolding ตัวเดิม
 */
export async function firstOpenSlot(
  dateStr: string,
  queueType: "BATH" | "OTHER" | "PET_TAXI" = "BATH",
  branchId?: string
): Promise<string | null> {
  if (!isValidDateStr(dateStr)) return null;
  const { start, end } = thaiDayRange(dateStr);
  const orders = await prisma.order.findMany({
    where: {
      appointmentAt: { gte: start, lt: end },
      ...(branchId ? { branchId } : {}),
      ...(queueType === "BATH" ? { OR: [{ queueType: "BATH" }, { queueType: null }] } : { queueType }),
    },
    select: {
      appointmentAt: true,
      status: true,
      queueHoldExpiresAt: true,
      payments: { select: { status: true, expiresAt: true } },
    },
  });
  const taken = new Map<string, number>();
  for (const o of orders) {
    if (!isSlotHolding(o)) continue;
    const time = toThaiTimeStr(o.appointmentAt!);
    taken.set(time, (taken.get(time) ?? 0) + 1);
  }
  return (
    TIME_SLOTS.find((slot) => (taken.get(slot) ?? 0) < SLOT_CAPACITY && !isPastSlot(dateStr, slot)) ?? null
  );
}
