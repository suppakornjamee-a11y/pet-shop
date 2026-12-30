"use server";

import { localizeActionResult } from "@/lib/server-messages";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth-helpers";
import { assertOrderBranchAccess, requireWriteBranch } from "@/lib/branch";
import { decrementBranchStock } from "@/lib/branch-stock";
import { isAdminLikeRole } from "@/lib/roles";
import { buildPromptPayPayload } from "@/lib/promptpay";
import { sendLinePush, buildLiffDeepLink } from "@/lib/line";
import {
  CAMERA_REMOVED_LOG,
  actualStayLog,
  CUSTOMER_CONFIRMED_LOG_SUFFIX,
  latestActualStay,
  QUEUE_REJECT_LOG_PREFIX,
  SCHEDULE_CHANGED_LOG,
} from "@/lib/order-log";
import { buildBookingConfirmedText } from "@/lib/booking-messages";
import { formatBaht, formatDateLong, formatDateTime, formatTime } from "@/lib/format";
import { roomDisplayName, roomUnitDisplayName } from "@/lib/room-label";
import { getOrderKind, isOrderFullyPaid, canCheckoutOrder, canStartOrder, isBeforeServiceDay } from "@/lib/order-kind";
import { buildOrderPlan, createOrderSchema, persistOrder, petFleaTickSnapshot } from "@/lib/order-plan";
import { countPastBoardingStays } from "@/lib/order-plan";
import { lockAndCheckRoomUnit, getBookedRoomUnitIds } from "@/lib/room-availability";
import {
  countPackageNightsUsedElsewhere,
  listCustomerPackages,
  lockAndCheckPackageUse,
  type BoardingPackageBalance,
} from "@/lib/boarding-package";
import { buildSlotDate, isValidDateStr, isValidTimeStr, toThaiDateStr } from "@/lib/slots";
import { REQUEST_PAYMENT_TTL_MS, syncBookingRequestForOrder, syncBookingRequestStatus } from "@/lib/booking-request";
import type { Role } from "@/generated/prisma/enums";
import type { ActionResult } from "./customers";

const EDIT_LOCK_MS = 2 * 24 * 60 * 60 * 1000; // 2 วัน

/** ออเดอร์ที่สร้างมาเกิน 2 วันแล้ว แก้ไข/เพิ่มรายการไม่ได้อีก ยกเว้น ADMIN */
function assertOrderEditable(
  order: { createdAt: Date },
  user: { role: Role }
): { ok: true } | { ok: false; error: string } {
  const isOld = Date.now() - order.createdAt.getTime() > EDIT_LOCK_MS;
  if (isOld && !isAdminLikeRole(user.role)) {
    return { ok: false, error: "ออเดอร์นี้สร้างมาเกิน 2 วันแล้ว แก้ไขได้เฉพาะผู้จัดการเท่านั้น" };
  }
  return { ok: true };
}

/**
 * ประกอบข้อความ "ใบเสร็จ" แบบไม่เป็นทางการ (ไม่มีเลขที่ใบกำกับภาษี/Tax ID — แค่สรุปรายการ+ยอดให้ลูกค้าดูย้อนหลังได้)
 * ส่งเป็นข้อความ LINE ธรรมดา ไม่ใช่รูปภาพ เพื่อไม่ต้องพึ่งระบบเรนเดอร์/โฮสต์รูปเพิ่ม
 */
function buildPaymentReceiptText(params: {
  orderCode: string;
  petName: string | null;
  items: { name: string; quantity: number; subtotal: number }[];
  extraCharges: { description: string; amount: number }[];
  holidaySurcharge: number;
  holidayLabel: string | null;
  total: number;
  paidLabel: string;
  paidAmount: number;
  remainingAmount: number;
}): string {
  const lines = [`🧾 สรุปรายการชำระเงิน`, `เลขที่การจอง ${params.orderCode}`];
  if (params.petName) lines.push(`น้อง ${params.petName}`);
  lines.push("");
  for (const it of params.items) {
    lines.push(`${it.name} x${it.quantity}  ${formatBaht(it.subtotal)}`);
  }
  for (const c of params.extraCharges) {
    lines.push(`${c.description} (ค่าใช้จ่ายเพิ่มเติม)  ${formatBaht(c.amount)}`);
  }
  if (params.holidaySurcharge > 0) {
    lines.push(
      `ค่าธรรมเนียมวันหยุด${params.holidayLabel ? ` (${params.holidayLabel})` : ""}  +${formatBaht(params.holidaySurcharge)}`
    );
  }
  lines.push(
    "",
    `ยอดรวมทั้งสิ้น: ${formatBaht(params.total)}`,
    `${params.paidLabel}: ${formatBaht(params.paidAmount)}`,
    params.remainingAmount > 0
      ? `คงเหลือ: ${formatBaht(params.remainingAmount)}`
      : `สถานะ: ชำระครบแล้ว ✅`,
    "",
    `ขอบคุณที่ใช้บริการค่ะ`
  );
  return lines.join("\n");
}

/** ส่งแจ้งเตือน LINE หาลูกค้า (เงียบๆ ไม่ throw ถ้าไม่ได้ผูกบัญชีหรือส่งไม่สำเร็จ) */
/** รีเฟรชทุกหน้าที่แสดงออเดอร์นี้ — รายละเอียด + ลิสต์ทั้งสามประเภท + ปฏิทิน + แดชบอร์ด */
function revalidateOrderViews(orderId: string) {
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders/bath");
  revalidatePath("/orders/other");
  revalidatePath("/orders/boarding");
  revalidatePath("/boarding");
  revalidatePath("/calendar");
  revalidatePath("/calendar-other");
  revalidatePath("/");
}

async function notifyCustomerLine(orderId: string, text: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { customer: { select: { lineUserId: true } } },
  });
  const lineUserId = order?.customer?.lineUserId;
  if (!lineUserId) return;
  try {
    await sendLinePush(lineUserId, text);
  } catch (e) {
    // ไม่ให้ error การแจ้งเตือนไปกระทบ flow หลัก (ยืนยันชำระเงิน/อัปเดตสถานะ) แต่ยัง log ไว้ดูสาเหตุได้
    console.error("[LINE] push notification failed:", e);
  }
}

const PAYMENT_TTL_MS = 15 * 60 * 1000; // 15 นาที

export async function createOrderImpl(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = createOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const data = parsed.data;

  const write = await requireWriteBranch();
  if (!write.ok) return write;

  const plan = await buildOrderPlan(data, undefined, write.branchId);
  if (!plan.ok) return plan;

  const result = await persistOrder(plan, data, {
    createdById: user.id,
    createdVia: "STAFF",
    branchId: write.branchId,
    branchCode: write.branch.code,
  });
  if (!result.ok) return result;

  const coveredByPackage = result.total === 0 && !!plan.boardingOptions?.packageUse;
  if (coveredByPackage) await markPaidByPackage(result.id, user.id);
  else await createInitialPayments(result.id, result.total, plan.depositAmount);

  revalidatePath("/orders/bath");
  revalidatePath("/orders/other");
  revalidatePath("/orders/boarding");
  revalidatePath("/boarding");
  revalidatePath(`/customers/${data.customerId}`);
  return {
    ok: true,
    id: result.id,
    message: coveredByPackage ? "สร้างออเดอร์เรียบร้อย ใช้สิทธิ์แพ็คเกจ ไม่ต้องชำระเงินเพิ่ม" : "สร้างออเดอร์เรียบร้อย",
  };
}

/** ออเดอร์ที่แพ็คเกจครอบคลุมทั้งหมด (ยอด 0 บาท) — ถือว่าชำระแล้วเลย ไม่ต้องสร้าง QR 0 บาท */
async function markPaidByPackage(orderId: string, userId: string) {
  await prisma.order.update({ where: { id: orderId }, data: { status: "PAID", updatedById: userId } });
}

export async function createOrder(input: unknown): Promise<ActionResult> {
  return localizeActionResult(await createOrderImpl(input));
}

export async function updateOrderImpl(orderId: string, input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = createOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const data = parsed.data;

  const existing = await prisma.order.findUnique({ where: { id: orderId } });
  if (!existing) return { ok: false, error: "ไม่พบออเดอร์" };
  const branchAccess = await assertOrderBranchAccess(user, existing);
  if (!branchAccess.ok) return branchAccess;
  if (existing.status !== "PENDING_PAYMENT") {
    return { ok: false, error: "แก้ไขได้เฉพาะออเดอร์ที่ยังรอชำระเงินเท่านั้น" };
  }
  const editable = assertOrderEditable(existing, user);
  if (!editable.ok) return editable;

  const plan = await buildOrderPlan(data, orderId, existing.branchId);
  if (!plan.ok) return plan;

  const total = plan.subtotal + plan.holidaySurcharge;
  const fleaTick = await petFleaTickSnapshot(data.petId);

  const sameTime = (a: Date | null, b: Date | null) => (a?.getTime() ?? null) === (b?.getTime() ?? null);
  const scheduleMoved = !sameTime(existing.appointmentAt, plan.appointmentAt) || !sameTime(existing.checkInAt, plan.checkInAt);

  let unitConflictError: string | null = null;
  await prisma.$transaction(async (tx) => {
    if (plan.roomUnitId && plan.room && plan.checkInAt && plan.checkOutAt) {
      unitConflictError = await lockAndCheckRoomUnit(tx, plan.room.id, plan.roomUnitId, plan.checkInAt, plan.checkOutAt, orderId);
      if (unitConflictError) return;
    }
    unitConflictError = await lockAndCheckPackageUse(tx, existing.customerId ?? "", plan.boardingOptions?.packageUse, orderId);
    if (unitConflictError) return;
    await tx.orderItem.deleteMany({ where: { orderId } });
    // สถานะยังเป็น PENDING_PAYMENT แน่นอน (เช็คไว้ข้างบน) จึงยังไม่มี payment ที่ VERIFIED
    await tx.payment.deleteMany({ where: { orderId, status: { not: "VERIFIED" } } });
    if (scheduleMoved) {
      await tx.orderActivityLog.create({ data: { orderId, action: SCHEDULE_CHANGED_LOG, createdById: user.id } });
    }
    await tx.order.update({
      where: { id: orderId },
      data: {
        petId: data.petId || null,
        roomId: plan.room?.id ?? null,
        roomUnitId: plan.roomUnitId,
        nights: plan.nights,
        appointmentAt: plan.appointmentAt,
        queueType: plan.appointmentAt ? data.queueType : null,
        checkInAt: plan.checkInAt,
        checkOutAt: plan.checkOutAt,
        nannyType: data.nannyType,
        cctvRequested: data.cctvRequested,
        boardingOptions: plan.boardingOptions ? (plan.boardingOptions as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
        depositAmount: plan.depositAmount,
        holidaySurcharge: plan.holidaySurcharge,
        holidayLabel: plan.holidayLabel,
        vaccineComplete: data.vaccineComplete,
        ...fleaTick,
        subtotal: plan.subtotal,
        total,
        note: data.note || null,
        updatedById: user.id,
        items: { create: plan.items },
      },
    });
  });
  if (unitConflictError) return { ok: false, error: unitConflictError };

  if (data.petId) {
    await prisma.pet.update({
      where: { id: data.petId },
      data: { vaccineComplete: data.vaccineComplete },
    });
  }

  if (total === 0 && plan.boardingOptions?.packageUse) await markPaidByPackage(orderId, user.id);
  else await createInitialPayments(orderId, total, plan.depositAmount);

  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders/bath");
  revalidatePath("/orders/other");
  revalidatePath("/orders/boarding");
  revalidatePath("/boarding");
  return { ok: true, id: orderId, message: "แก้ไขออเดอร์เรียบร้อย สร้าง QR ใหม่แล้ว (15 นาที)" };
}

export async function updateOrder(orderId: string, input: unknown): Promise<ActionResult> {
  return localizeActionResult(await updateOrderImpl(orderId, input));
}

async function defaultPromptPayAccount(branchId: string) {
  return (
    (await prisma.bankAccount.findFirst({
      where: { branchId, type: "PROMPTPAY", active: true, isDefault: true },
    })) ?? (await prisma.bankAccount.findFirst({ where: { branchId, type: "PROMPTPAY", active: true } }))
  );
}

async function insertPayment(
  orderId: string,
  amount: number,
  purpose: "DEPOSIT" | "BALANCE",
  ttlMs = PAYMENT_TTL_MS
) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { branchId: true } });
  const account = await defaultPromptPayAccount(order?.branchId ?? "");
  const qrPayload =
    account?.promptpayId ? buildPromptPayPayload(account.promptpayId, amount) : null;
  const expiresAt = new Date(Date.now() + ttlMs);

  return prisma.payment.create({
    data: {
      orderId,
      purpose,
      amount,
      method: "PROMPTPAY",
      status: "PENDING",
      bankAccountId: account?.id ?? null,
      qrPayload,
      expiresAt,
    },
  });
}

/** สร้าง payment แรกของออเดอร์ — ถ้ามีมัดจำ สร้างแค่ยอดมัดจำก่อน ถ้าไม่มีมัดจำ สร้างเต็มยอด */
export async function createInitialPaymentsImpl(
  orderId: string,
  total: number,
  depositAmount: number,
  ttlMs = PAYMENT_TTL_MS
) {
  if (depositAmount > 0) {
    return insertPayment(orderId, depositAmount, "DEPOSIT", ttlMs);
  }
  return insertPayment(orderId, total, "BALANCE", ttlMs);
}

export async function createInitialPayments(orderId: string, total: number, depositAmount: number, ttlMs = PAYMENT_TTL_MS) {
  return localizeActionResult(await createInitialPaymentsImpl(orderId, total, depositAmount, ttlMs));
}

/** เก็บส่วนที่เหลือ (หลังมัดจำยืนยันแล้ว) */
export async function createBalancePaymentImpl(orderId: string): Promise<ActionResult> {
  const user = await requireUser();
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { payments: true, extraCharges: true },
  });
  if (!order) return { ok: false, error: "ไม่พบออเดอร์" };
  const balanceAccess = await assertOrderBranchAccess(user, order);
  if (!balanceAccess.ok) return balanceAccess;
  // เก็บยอดคงเหลือได้ตั้งแต่เริ่มดำเนินการแล้ว (ให้พนักงานขอ QR ตอนลูกค้ามาจ่ายหน้างานได้ ไม่ต้องรอเช็คเอ้าท์ก่อน)
  // — ออเดอร์อาบน้ำต้องจ่ายครบก่อนถึงจะเช็คเอ้าท์ได้อยู่แล้ว ถ้าบังคับ COMPLETED ก่อนถึงจะสร้าง QR ได้จะกลายเป็นชนกันเอง
  if (order.status === "PENDING_PAYMENT") {
    return { ok: false, error: "ออเดอร์นี้ยังไม่ได้ชำระมัดจำ" };
  }
  if (order.status === "CANCELLED") {
    return { ok: false, error: "ออเดอร์นี้ถูกยกเลิกแล้ว" };
  }
  if (order.status !== "COMPLETED" && order.status !== "IN_PROGRESS") {
    return { ok: false, error: "ออเดอร์ต้องเริ่มดำเนินการก่อน จึงจะเก็บยอดคงเหลือได้" };
  }
  const hasOpenPayment = order.payments.some((p) => p.status !== "VERIFIED" && p.status !== "REJECTED");
  if (hasOpenPayment) {
    return { ok: false, error: "มีรายการชำระเงินที่ยังไม่เสร็จสิ้นอยู่แล้ว" };
  }
  const verifiedSum = order.payments
    .filter((p) => p.status === "VERIFIED")
    .reduce((sum, p) => sum + p.amount, 0);
  // รวมค่าเสียหายเพิ่มเติมเข้ากับยอดคงเหลือที่ต้องเก็บตอนจ่ายส่วนที่เหลือ
  const extraChargesSum = order.extraCharges.reduce((sum, c) => sum + c.amount, 0);
  const remaining = order.total + extraChargesSum - verifiedSum;
  if (remaining <= 0) {
    return { ok: false, error: "ไม่มียอดคงเหลือให้เก็บแล้ว" };
  }

  await insertPayment(orderId, remaining, "BALANCE");
  revalidatePath(`/orders/${orderId}`);

  // ส่งลิงก์จ่ายเงินให้ลูกค้าทาง LINE อัตโนมัติทุกครั้ง — กันกรณีลูกค้าไม่ได้อยู่หน้าร้าน/ปิดแอปไปแล้ว
  // ยังต้องมีทางกลับมาจ่ายเองได้โดยไม่ต้องรอพนักงานหาไลน์คุยทีละคน
  const link = buildLiffDeepLink(`/pay/${orderId}`);
  if (link) {
    void notifyCustomerLine(
      orderId,
      `ยอดชำระคงเหลือ ออเดอร์ ${order.code}\nยอดคงเหลือ ${formatBaht(remaining)}\nลิ้งค์ชำระเงิน ${link}`
    );
  }

  return { ok: true, message: "สร้าง QR ยอดคงเหลือเรียบร้อย" };
}

export async function createBalancePayment(orderId: string): Promise<ActionResult> {
  return localizeActionResult(await createBalancePaymentImpl(orderId));
}

export async function regeneratePaymentImpl(paymentId: string): Promise<ActionResult> {
  const user = await requireUser();
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { order: true },
  });
  if (!payment) return { ok: false, error: "ไม่พบรายการชำระเงิน" };
  const regenAccess = await assertOrderBranchAccess(user, payment.order);
  if (!regenAccess.ok) return regenAccess;
  if (payment.status === "VERIFIED") {
    return { ok: false, error: "รายการนี้ยืนยันแล้ว ไม่ต้องสร้าง QR ใหม่" };
  }
  // สร้าง QR ใหม่ได้ตราบใดที่ออเดอร์ไม่ได้ถูกยกเลิก (แม้งานจะเสร็จ/เช็คเอาท์ไปแล้ว ก็ยังเก็บยอดคงเหลือย้อนหลังได้)
  if (payment.order.status === "CANCELLED") {
    return { ok: false, error: "ออเดอร์นี้ถูกยกเลิกแล้ว" };
  }
  // ยังไม่ยืนยันคิว = ยังไม่รู้ว่ารับงานได้จริงไหม ห้ามออก QR ให้ลูกค้าจ่ายไปก่อน
  if (payment.order.status === "PENDING_APPROVAL") {
    return { ok: false, error: "ต้องยืนยันคิวก่อนจึงจะสร้าง QR ให้ลูกค้าชำระเงินได้" };
  }
  const account = await defaultPromptPayAccount(payment.order.branchId);
  const qrPayload =
    account?.promptpayId ? buildPromptPayPayload(account.promptpayId, payment.amount) : null;
  const expiresAt = new Date(Date.now() + PAYMENT_TTL_MS);
  await prisma.payment.update({
    where: { id: paymentId },
    data: {
      status: "PENDING",
      bankAccountId: account?.id ?? null,
      qrPayload,
      expiresAt,
      slipUrl: null,
      submittedAt: null,
      rejectReason: null,
    },
  });
  revalidatePath(`/orders/${payment.orderId}`);
  return { ok: true, message: "สร้าง QR ใหม่เรียบร้อย (มีเวลา 15 นาที)" };
}

export async function regeneratePayment(paymentId: string): Promise<ActionResult> {
  return localizeActionResult(await regeneratePaymentImpl(paymentId));
}

/**
 * ส่งยอดชำระเงินของออเดอร์ไปที่ LINE ของลูกค้า — สำหรับลูกค้าที่ให้พนักงานคีย์การจองให้แทนการจองเองผ่าน LINE
 * ส่งได้เฉพาะลูกค้าที่ผูก LINE (lineUserId) ไว้ในระบบแล้ว · ข้อความเป็นแบบข้อความธรรมดาเหมือนการแจ้งเตือน LINE อื่นๆ ของร้าน
 * ถ้า QR ของรายการที่ค้างอยู่หมดอายุ (หรือยังไม่มี QR) จะต่ออายุให้อัตโนมัติ 15 นาที ลูกค้าจะได้เปิดหน้าชำระเงินใน LINE แล้วจ่ายได้ทันที
 */
export async function sendPaymentToLineActionImpl(orderId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (user.role === "GROOMER") return { ok: false, error: "ไม่มีสิทธิ์ส่งยอดชำระเงิน" };

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      customer: { select: { name: true, lineUserId: true } },
      pet: { select: { name: true } },
      room: { select: { name: true, category: { select: { name: true } } } },
      roomUnit: { select: { name: true } },
      items: { orderBy: { createdAt: "asc" } },
      extraCharges: { orderBy: { createdAt: "asc" } },
      payments: { orderBy: { createdAt: "asc" }, include: { bankAccount: true } },
    },
  });
  if (!order) return { ok: false, error: "ไม่พบออเดอร์" };
  const sendAccess = await assertOrderBranchAccess(user, order);
  if (!sendAccess.ok) return sendAccess;
  if (order.status === "CANCELLED") return { ok: false, error: "ออเดอร์นี้ถูกยกเลิกแล้ว" };
  if (order.status === "PENDING_APPROVAL" || order.status === "RESCHEDULE_REQUIRED") {
    return { ok: false, error: "ต้องยืนยันคิวก่อนจึงจะส่งยอดให้ลูกค้าชำระเงินได้" };
  }

  const lineUserId = order.customer?.lineUserId;
  if (!order.customer || !lineUserId) {
    return { ok: false, error: "ลูกค้ายังไม่ได้เชื่อมต่อ LINE ในระบบ" };
  }
  if (!process.env.LINE_CHANNEL_ACCESS_TOKEN) {
    return { ok: false, error: "ยังไม่ได้ตั้งค่าการเชื่อมต่อ LINE ของร้าน" };
  }

  // ใช้รายการชำระเงินล่าสุดแบบเดียวกับการ์ด "รายการชำระเงิน" ฝั่งพนักงาน
  const latest = order.payments[order.payments.length - 1] ?? null;
  if (!latest || latest.status === "VERIFIED") {
    return { ok: false, error: "ไม่มีรายการชำระเงินที่ค้างอยู่ให้ส่ง" };
  }
  if (latest.status === "SUBMITTED") {
    return { ok: false, error: "ลูกค้าแนบสลิปมาแล้ว รอตรวจสอบการชำระเงิน" };
  }

  let payment = latest;
  let refreshed = false;
  const expired = payment.expiresAt !== null && payment.expiresAt.getTime() <= Date.now();
  // สลิปที่ถูกปฏิเสธ ลูกค้าแนบใหม่ได้แม้ QR หมดอายุ จึงไม่ต้องแตะรายการ (กันล้างเหตุผลที่ปฏิเสธทิ้ง)
  if (payment.status !== "REJECTED" && (expired || payment.status === "EXPIRED" || !payment.qrPayload)) {
    const account = await defaultPromptPayAccount(order.branchId);
    const qrPayload = account?.promptpayId ? buildPromptPayPayload(account.promptpayId, payment.amount) : null;
    payment = await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: "PENDING",
        bankAccountId: account?.id ?? payment.bankAccountId,
        qrPayload,
        expiresAt: new Date(Date.now() + PAYMENT_TTL_MS),
      },
      include: { bankAccount: true },
    });
    refreshed = true;
  }

  const lines: string[] = ["💳 แจ้งยอดชำระเงิน", "เลขที่การจอง " + order.code];
  lines.push("คุณ" + order.customer.name);
  if (order.pet?.name) lines.push("น้อง " + order.pet.name);
  if (order.room) lines.push(
        "ห้อง: " +
          roomDisplayName(order.room.category.name, order.room.name) +
          (order.roomUnit ? " · " + roomUnitDisplayName(order.roomUnit.name) : "")
      );
  if (order.checkInAt && order.checkOutAt) {
    lines.push(
      "เช็คอิน: " + formatDateTime(order.checkInAt),
      "เช็คเอาท์: " + formatDateTime(order.checkOutAt) + (order.nights > 0 ? " (" + order.nights + " คืน)" : "")
    );
  } else if (order.appointmentAt) {
    lines.push("วัน-เวลานัด: " + formatDateTime(order.appointmentAt));
  }
  lines.push("");
  for (const it of order.items) {
    lines.push(it.name + (it.quantity > 1 ? " x" + it.quantity : "") + "  " + formatBaht(it.subtotal));
  }
  if (order.discount > 0) lines.push("ส่วนลด  -" + formatBaht(order.discount));
  if (order.holidaySurcharge > 0) {
    lines.push("ค่าธรรมเนียมวันหยุด" + (order.holidayLabel ? " (" + order.holidayLabel + ")" : "") + "  +" + formatBaht(order.holidaySurcharge));
  }
  for (const c of order.extraCharges) {
    lines.push(c.description + " (ค่าใช้จ่ายเพิ่มเติม)  " + formatBaht(c.amount));
  }
  const extraSum = order.extraCharges.reduce((sum, c) => sum + c.amount, 0);
  if (extraSum > 0 || order.depositAmount > 0) {
    lines.push("ยอดรวมทั้งสิ้น: " + formatBaht(order.total + extraSum));
  }
  const verifiedSum = order.payments.filter((p) => p.status === "VERIFIED").reduce((sum, p) => sum + p.amount, 0);
  if (verifiedSum > 0) lines.push("ชำระแล้ว: " + formatBaht(verifiedSum));
  lines.push(
    "",
    (payment.purpose === "DEPOSIT" ? "ยอดมัดจำที่ต้องชำระ: " : verifiedSum > 0 ? "ยอดคงเหลือที่ต้องชำระ: " : "ยอดที่ต้องชำระ: ") +
      formatBaht(payment.amount)
  );

  const account = payment.bankAccount;
  if (account) {
    lines.push("", "ชำระผ่านพร้อมเพย์ / โอนเงิน");
    if (account.promptpayId) lines.push("พร้อมเพย์: " + account.promptpayId);
    lines.push("ชื่อบัญชี: " + account.accountName);
    if (account.bankName) lines.push("ธนาคาร: " + account.bankName);
    lines.push("เลขบัญชี: " + account.accountNumber);
  }

  const link = buildLiffDeepLink("/pay/" + order.id);
  if (link) {
    lines.push("", "กดลิงก์เพื่อดู QR และแนบสลิปการโอน:", link);
  } else {
    lines.push("", "โอนแล้วกรุณาส่งสลิปกลับมาทางแชทนี้ได้เลยค่ะ");
  }
  if (payment.status !== "REJECTED" && payment.expiresAt) {
    lines.push("QR ใช้ได้ถึง " + formatTime(payment.expiresAt) + " น.");
  }
  lines.push("", "ขอบคุณที่ใช้บริการค่ะ");

  try {
    await sendLinePush(lineUserId, lines.join("\n"));
  } catch (e) {
    console.error("[LINE] send payment failed:", e);
    return { ok: false, error: "ส่งยอดไปทางไลน์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง" };
  }

  await prisma.orderActivityLog.create({
    data: {
      orderId: order.id,
      action: "ส่งยอดชำระเงิน " + formatBaht(payment.amount) + " ไปทาง LINE" + (refreshed ? " (ต่ออายุ QR 15 นาที)" : ""),
      createdById: user.id,
    },
  });
  revalidatePath("/orders/" + order.id);
  return {
    ok: true,
    message: refreshed ? "ส่งยอดไปทางไลน์เรียบร้อยแล้ว (ต่ออายุ QR ให้ 15 นาที)" : "ส่งยอดไปทางไลน์เรียบร้อยแล้ว",
  };
}

export async function sendPaymentToLineAction(orderId: string): Promise<ActionResult> {
  return localizeActionResult(await sendPaymentToLineActionImpl(orderId));
}

export async function verifyPaymentImpl(paymentId: string): Promise<ActionResult> {
  const user = await requireUser();

  const lookup = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: { orderId: true, order: { select: { branchId: true } } },
  });
  if (!lookup) return { ok: false, error: "ไม่พบรายการชำระเงิน" };
  const verifyAccess = await assertOrderBranchAccess(user, lookup.order);
  if (!verifyAccess.ok) return verifyAccess;
  const orderId = lookup.orderId;

  const result = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      include: { order: { include: { items: true, payments: true, extraCharges: true, pet: true } } },
    });
    if (!payment) return { ok: false as const, error: "ไม่พบรายการชำระเงิน" };
    if (payment.status === "VERIFIED") {
      return { ok: false as const, error: "ชำระเงินนี้ยืนยันไปแล้ว" };
    }
    // ยังไม่ยืนยันคิว = ลูกค้ายังเปิดหน้าชำระเงินไม่ได้ ยังไงก็ยังไม่มีเงินเข้ามาให้ยืนยัน
    // (ฝั่ง UI ซ่อนปุ่มไว้แล้ว ด่านนี้กันกรณีหน้าจอค้างอยู่ตั้งแต่ก่อนกดยืนยันคิวแล้วเผลอกด)
    if (payment.order.status === "PENDING_APPROVAL") {
      return { ok: false as const, error: "ต้องยืนยันคิวก่อนจึงจะยืนยันการชำระเงินได้" };
    }

    // ยึดสิทธิ์ยืนยันด้วยเงื่อนไขในคำสั่งอัปเดตเอง (ไม่ใช่แค่เช็คสถานะที่อ่านมาก่อนหน้า) — ถ้ามีสองคนกดยืนยัน
    // รายการเดียวกันพร้อมกัน คนที่สองจะอัปเดตไม่ได้สักแถว จึงไม่ตัดสต็อก/ส่งข้อความซ้ำ
    const claimed = await tx.payment.updateMany({
      where: { id: paymentId, status: { not: "VERIFIED" } },
      data: { status: "VERIFIED", verifiedAt: new Date(), verifiedById: user.id, rejectReason: null },
    });
    if (claimed.count === 0) return { ok: false as const, error: "ชำระเงินนี้ยืนยันไปแล้ว" };

    const order = payment.order;
    // ยอดที่ยืนยันแล้ว "ก่อน" รายการนี้ (order.payments เป็นข้อมูลก่อน update ด้านบน)
    const previouslyVerifiedSum = order.payments
      .filter((p) => p.status === "VERIFIED")
      .reduce((sum, p) => sum + p.amount, 0);
    const verifiedSum = previouslyVerifiedSum + payment.amount;
    const wasFullyPaidBefore = previouslyVerifiedSum >= order.total;
    const nowFullyPaid = verifiedSum >= order.total;
    // ชำระครบยอด "ครั้งแรก" ไหม — เช็คจากยอดเงินจริง ไม่ใช่สถานะงาน เพราะงานอาจเสร็จ/เช็คเอาท์ไปแล้วก่อนจะมาจ่ายส่วนที่เหลือย้อนหลังได้
    const justFullyPaid = !wasFullyPaidBefore && nowFullyPaid;
    // สถานะงานที่เดินหน้าไปไกลกว่า "ชำระแล้ว" แล้ว ไม่ควรถอยสถานะกลับ
    const statusAlreadyAdvanced = (["PAID", "IN_PROGRESS", "COMPLETED"] as string[]).includes(order.status);
    // มัดจำสำเร็จ "ครั้งแรก" ไหม — เช็คจากสถานะออเดอร์ก่อนหน้า กันแจ้งซ้ำถ้ายืนยันซ้ำ/มีรายการมัดจำมากกว่า 1 ครั้ง
    const justDepositPaid =
      !nowFullyPaid && !statusAlreadyAdvanced && payment.purpose === "DEPOSIT" && order.status !== "DEPOSIT_PAID";

    if (nowFullyPaid && !statusAlreadyAdvanced) {
      await tx.order.update({ where: { id: order.id }, data: { status: "PAID", updatedById: user.id } });
    } else if (!nowFullyPaid && !statusAlreadyAdvanced && payment.purpose === "DEPOSIT") {
      await tx.order.update({ where: { id: order.id }, data: { status: "DEPOSIT_PAID", updatedById: user.id } });
    }

    if (justFullyPaid) {
      // ตัดสต็อกสินค้า (เฉพาะตอนชำระครบยอดครั้งแรกเท่านั้น ไม่ว่าสถานะงานจะไปถึงไหนแล้วก็ตาม)
      for (const it of order.items) {
        if (it.itemType === "PRODUCT" && it.refId) {
          await decrementBranchStock(tx, {
            productId: it.refId,
            branchId: order.branchId,
            quantity: it.quantity,
            reason: `ขายในออเดอร์ ${order.code}`,
            createdById: user.id,
          });
        }
      }
    }

    return {
      ok: true as const,
      justFullyPaid,
      justDepositPaid,
      orderCode: order.code,
      petName: order.pet?.name ?? null,
      // ใช้ตัดสินว่าจะส่งข้อความ "ยืนยันการจอง" (คิวอาบน้ำที่จองผ่านคำขอจองใน LINE) หรือใบเสร็จมัดจำตามปกติ
      isRequestBath: !!order.bookingRequestId && !order.roomId && order.queueType === "BATH",
      bookingRequestId: order.bookingRequestId,
      appointmentAt: order.appointmentAt,
      orderTotal: order.total,
      depositAmount: payment.amount,
      verifiedSum,
      remainingAmount: Math.max(0, order.total - verifiedSum),
      items: order.items.map((it) => ({ name: it.name, quantity: it.quantity, subtotal: it.subtotal })),
      extraCharges: order.extraCharges.map((c) => ({ description: c.description, amount: c.amount })),
      holidaySurcharge: order.holidaySurcharge,
      holidayLabel: order.holidayLabel,
    };
  });

  revalidatePath(`/orders/${orderId}`);
  if (!result.ok) return result;
  await syncBookingRequestForOrder(orderId);
  revalidatePath("/orders/bath");
  revalidatePath("/orders/other");
  revalidatePath("/orders/boarding");
  revalidatePath("/boarding");

  if (result.justFullyPaid) {
    void notifyCustomerLine(
      orderId,
      buildPaymentReceiptText({
        orderCode: result.orderCode,
        petName: result.petName,
        items: result.items,
        extraCharges: result.extraCharges,
        holidaySurcharge: result.holidaySurcharge,
        holidayLabel: result.holidayLabel,
        total: result.orderTotal,
        paidLabel: "ชำระแล้ว",
        paidAmount: result.verifiedSum,
        remainingAmount: result.remainingAmount,
      })
    );
  } else if (result.justDepositPaid && result.isRequestBath && result.appointmentAt) {
    // คำขอจองจาก LINE: รับมัดจำ = ยืนยันการจองแล้ว — ข้อความตามที่ร้านกำหนด
    void notifyCustomerLine(
      orderId,
      buildBookingConfirmedText({
        petName: result.petName,
        date: formatDateLong(result.appointmentAt),
        time: formatTime(result.appointmentAt),
        depositAmount: result.depositAmount,
        link: result.bookingRequestId
          ? buildLiffDeepLink(`/requests/${result.bookingRequestId}?order=${orderId}`)
          : null,
      })
    );
  } else if (result.justDepositPaid) {
    void notifyCustomerLine(
      orderId,
      buildPaymentReceiptText({
        orderCode: result.orderCode,
        petName: result.petName,
        items: result.items,
        extraCharges: result.extraCharges,
        holidaySurcharge: result.holidaySurcharge,
        holidayLabel: result.holidayLabel,
        total: result.orderTotal,
        paidLabel: "ชำระมัดจำ",
        paidAmount: result.depositAmount,
        remainingAmount: result.remainingAmount,
      })
    );
  }
  return { ok: true, message: "ยืนยันการชำระเงินเรียบร้อย" };
}

export async function verifyPayment(paymentId: string): Promise<ActionResult> {
  return localizeActionResult(await verifyPaymentImpl(paymentId));
}

export async function rejectPaymentImpl(paymentId: string, reason: string): Promise<ActionResult> {
  const user = await requireUser();
  // เหตุผลนี้ไปขึ้นบนหน้าชำระเงินของลูกค้าตรงๆ — ห้ามว่าง ไม่งั้นลูกค้าไม่รู้ว่าต้องแก้อะไรก่อนแนบใหม่
  const note = reason.trim();
  if (!note) return { ok: false, error: "กรุณาระบุเหตุผลที่ปฏิเสธสลิป" };

  const existingPayment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { order: { select: { branchId: true } } },
  });
  if (!existingPayment) return { ok: false, error: "ไม่พบรายการชำระเงิน" };
  const rejectPayAccess = await assertOrderBranchAccess(user, existingPayment.order);
  if (!rejectPayAccess.ok) return rejectPayAccess;

  const payment = await prisma.payment.update({
    where: { id: paymentId },
    data: { status: "REJECTED", rejectReason: note },
  });

  // ไม่ส่งข้อความ LINE แล้ว — หน้าชำระเงินของลูกค้าถามสถานะเองเป็นรอบ พอสลิปถูกปฏิเสธ
  // หน้าจอจะขึ้นเหตุผลพร้อมช่องแนบสลิปใหม่ให้เอง

  await syncBookingRequestForOrder(payment.orderId);
  revalidateOrderViews(payment.orderId);
  return { ok: true, message: "ปฏิเสธสลิปแล้ว" };
}

export async function rejectPayment(paymentId: string, reason: string): Promise<ActionResult> {
  return localizeActionResult(await rejectPaymentImpl(paymentId, reason));
}

const statusSchema = z.enum([
  "PENDING_APPROVAL",
  "PENDING_PAYMENT",
  "DEPOSIT_PAID",
  "PAID",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
]);

/**
 * อนุมัติคิวที่ลูกค้าจองเองผ่าน LINE — ปลดล็อกให้ไปหน้าชำระเงินได้
 *
 * ต้องมีขั้นนี้เพราะระบบเช็คได้แค่ว่า slot/ห้องว่างตามตาราง แต่หน้างานจริงยังมีเงื่อนไขที่ระบบไม่รู้
 * (ช่างลาไหม สัตว์ตัวนี้เข้ากับตัวอื่นในคอกได้ไหม) พนักงานจึงต้องเป็นคนกดยืนยันเอง
 */
export async function approveOrderQueueImpl(orderId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (user.role === "GROOMER") {
    return { ok: false, error: "ยืนยันคิวได้เฉพาะพนักงานหรือผู้จัดการเท่านั้น" };
  }

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) return { ok: false, error: "ไม่พบออเดอร์" };
  const approveAccess = await assertOrderBranchAccess(user, order);
  if (!approveAccess.ok) return approveAccess;
  if (order.status !== "PENDING_APPROVAL") {
    return { ok: false, error: "ออเดอร์นี้ยืนยันคิวไปแล้ว" };
  }

  await prisma.$transaction([
    prisma.order.update({
      where: { id: orderId },
      // กันคิว 1 ชม. ใช้แค่ระหว่างรอขั้นนี้ — อนุมัติแล้วตัดทิ้ง (ขั้นถัดไปกันคิวด้วย Payment.expiresAt จริงแทน)
      data: { status: "PENDING_PAYMENT", queueHoldExpiresAt: null, updatedById: user.id },
    }),
    prisma.orderActivityLog.create({
      data: { orderId, action: "ยืนยันคิว", createdById: user.id },
    }),
  ]);

  // ไม่ต้องส่งลิงก์ชำระเงินทาง LINE สำหรับออเดอร์เดี่ยว — หน้าจองของลูกค้าคอยถามสถานะเองอยู่
  // พอพนักงานกดยืนยันคิว หน้าจอจะพาไปขั้นชำระเงินต่อให้เอง
  // ออเดอร์ในคำขอจอง (ตะกร้า) ยังไม่มี QR — ออกให้ตอนอนุมัติ (ทีละรายการ) แล้วส่งลิงก์ชำระทาง LINE
  // เพราะลูกค้าส่งคำขอแล้วมักปิดแอปไป ไม่ได้เปิดหน้าค้างรอ
  if (order.bookingRequestId) {
    const payment = await createInitialPayments(order.id, order.total, order.depositAmount, REQUEST_PAYMENT_TTL_MS);
    await syncBookingRequestStatus(order.bookingRequestId);
    const pet = await prisma.order.findUnique({ where: { id: orderId }, select: { pet: { select: { name: true } } } });
    const link = buildLiffDeepLink(`/requests/${order.bookingRequestId}?order=${orderId}`);
    await notifyCustomerLine(
      orderId,
      `✅ คิวว่างแล้วค่ะ${pet?.pet ? `
น้อง${pet.pet.name}` : ""}
ยอดชำระ : ${formatBaht(payment.amount)}${link ? `
ชำระเงินที่ : ${link}` : ""}`
    );
  }

  revalidateOrderViews(orderId);
  return { ok: true, message: "ยืนยันคิวแล้ว" };
}

export async function approveOrderQueue(orderId: string): Promise<ActionResult> {
  return localizeActionResult(await approveOrderQueueImpl(orderId));
}

/**
 * แกนหลักของ "ปฏิเสธคิว" — ใช้ทั้งตอนพนักงานกดเอง (rejectOrderQueue) และตอนระบบตีกลับอัตโนมัติเพราะ
 * เกินเวลากันคิว 1 ชม. แล้วไม่มีใครอนุมัติ/ปฏิเสธ (expireStaleQueueHolds) — updatedById = null เมื่อระบบทำเอง
 */
async function rejectQueueInternal(
  order: { id: string; bookingRequestId: string | null },
  note: string,
  updatedById: string | null
) {
  // ออเดอร์ในคำขอจอง: ไม่ยกเลิก — ให้ลูกค้าเลือกวันเวลาใหม่ของรายการนี้แล้วส่งกลับ (สัตว์/บริการคงเดิม ไม่กันคิว)
  if (order.bookingRequestId) {
    await prisma.$transaction([
      prisma.order.update({
        where: { id: order.id },
        data: { status: "RESCHEDULE_REQUIRED", queueHoldExpiresAt: null, updatedById },
      }),
      prisma.orderActivityLog.create({
        data: { orderId: order.id, action: `${QUEUE_REJECT_LOG_PREFIX}${note}`, createdById: updatedById },
      }),
      prisma.bookingRequest.update({ where: { id: order.bookingRequestId }, data: { rescheduleReason: note } }),
    ]);
    await syncBookingRequestStatus(order.bookingRequestId);
    const link = buildLiffDeepLink(`/requests/${order.bookingRequestId}?order=${order.id}`);
    await notifyCustomerLine(order.id, `คิวที่เลือกไม่ว่างค่ะ
เหตุผล : ${note}${link ? `
เลือกวันเวลาใหม่ที่ : ${link}` : ""}`);
    revalidateOrderViews(order.id);
    return;
  }

  await prisma.$transaction([
    prisma.order.update({
      where: { id: order.id },
      data: { status: "CANCELLED", queueHoldExpiresAt: null, updatedById },
    }),
    prisma.orderActivityLog.create({
      data: { orderId: order.id, action: `${QUEUE_REJECT_LOG_PREFIX}${note}`, createdById: updatedById },
    }),
  ]);

  // ไม่ส่งข้อความ LINE แล้ว — หน้าจองของลูกค้าถามสถานะเองเป็นรอบ พอเจอว่าถูกปฏิเสธจะเด้ง popup
  // พร้อมเหตุผลนี้ และพาไปเลือกวันเวลาใหม่ให้เอง (อ่านเหตุผลกลับจาก activity log ด้วย prefix เดียวกัน)

  revalidateOrderViews(order.id);
}

/** ปฏิเสธคิวที่ลูกค้าจองมา — ยกเลิกออเดอร์ เหตุผลไปขึ้นเป็น popup บนหน้าจองของลูกค้า */
export async function rejectOrderQueueImpl(orderId: string, reason: string): Promise<ActionResult> {
  const user = await requireUser();
  if (user.role === "GROOMER") {
    return { ok: false, error: "ยืนยันคิวได้เฉพาะพนักงานหรือผู้จัดการเท่านั้น" };
  }

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) return { ok: false, error: "ไม่พบออเดอร์" };
  const rejectAccess = await assertOrderBranchAccess(user, order);
  if (!rejectAccess.ok) return rejectAccess;
  if (order.status !== "PENDING_APPROVAL") {
    return { ok: false, error: "ออเดอร์นี้ไม่ได้อยู่ระหว่างรอเช็คคิว" };
  }

  // เหตุผลนี้ไปขึ้นบนหน้าจอลูกค้าตรงๆ — ปล่อยว่างไม่ได้ (ฝั่ง UI ก็บังคับกรอกอยู่แล้ว
  // ด่านนี้กันกรณีเรียกมาจากที่อื่นหรือหน้าจอค้างเวอร์ชันเก่า)
  const note = reason.trim();
  if (!note) return { ok: false, error: "กรุณาระบุเหตุผลที่ปฏิเสธคิว" };

  await rejectQueueInternal(order, note, user.id);
  return { ok: true, message: order.bookingRequestId ? "แจ้งลูกค้าให้เลือกวันเวลาใหม่แล้ว" : "ปฏิเสธคิวแล้ว" };
}

export async function rejectOrderQueue(orderId: string, reason: string): Promise<ActionResult> {
  return localizeActionResult(await rejectOrderQueueImpl(orderId, reason));
}

const STALE_QUEUE_HOLD_REASON = "หมดเวลารอพนักงานยืนยันคิว (เกิน 1 ชั่วโมง) ระบบเปิดช่วงเวลานี้ให้ลูกค้าคนอื่นจองแทนแล้ว";

/**
 * ตีกลับคำขอที่ "กันคิว" มาเกิน 1 ชม. แล้วไม่มีใครอนุมัติ/ปฏิเสธ ให้เป็น "ต้องเลือกวันใหม่" (หรือยกเลิกถ้าเป็น
 * ออเดอร์เดี่ยวนอกคำขอจอง) อัตโนมัติ — ไม่ปล่อยให้ช่วงเวลานั้นถูกกันไว้ไม่มีกำหนดจนลูกค้าคนอื่นจองไม่ได้เลย
 *
 * เรียกจาก cron รายวัน (ตาข่ายกันพลาดสุดท้าย) และจากจุดที่พนักงาน/ลูกค้าอ่านคิวบ่อยๆ (เช่น getOpenSlots)
 * เพื่อให้สถานะอัปเดตเร็วกว่ารอบ cron เยอะ — เรียกซ้ำได้เสมอ ไม่มีผลข้างเคียงถ้าไม่มีออเดอร์ไหนหมดเวลา
 */
export async function expireStaleQueueHolds({ dryRun = false }: { dryRun?: boolean } = {}): Promise<string[]> {
  const stale = await prisma.order.findMany({
    where: { status: "PENDING_APPROVAL", queueHoldExpiresAt: { lt: new Date() } },
    select: { id: true, code: true, bookingRequestId: true },
  });
  if (!dryRun) {
    for (const order of stale) {
      await rejectQueueInternal(order, STALE_QUEUE_HOLD_REASON, null);
    }
  }
  return stale.map((o) => o.code);
}

export type UpdateOrderStatusResult = ActionResult & { cctvReminder?: boolean };

/** วัน-เวลาเช็คอิน/เช็คเอาท์จริงที่พนักงานเลือกในกล่องเล็กก่อนกดบันทึก (เวลาไทย) */
export type StayTimeInput = { date: string; time: string };
const stayTimeSchema = z.object({ date: z.string().refine(isValidDateStr), time: z.string().refine(isValidTimeStr) });
/** เผื่อนาฬิกาเครื่องพนักงานเดินเร็วกว่าเซิร์ฟเวอร์เล็กน้อย */
const STAY_TIME_FUTURE_TOLERANCE_MS = 5 * 60_000;

export async function updateOrderStatusImpl(
  orderId: string,
  status: string,
  stayTime?: StayTimeInput
): Promise<UpdateOrderStatusResult> {
  const user = await requireUser();
  const parsed = statusSchema.safeParse(status);
  if (!parsed.success) return { ok: false, error: "สถานะไม่ถูกต้อง" };
  const target = parsed.data;

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { payments: true, extraCharges: true, pet: { select: { name: true } } },
  });
  if (!order) return { ok: false, error: "ไม่พบออเดอร์" };
  const statusAccess = await assertOrderBranchAccess(user, order);
  if (!statusAccess.ok) return statusAccess;

  const orderKind = getOrderKind(order);
  const fullyPaid = isOrderFullyPaid(order);

  if (target === "IN_PROGRESS" && !canStartOrder(orderKind, user.role)) {
    return {
      ok: false,
      error:
        orderKind === "BOARDING"
          ? "จัดการสถานะออเดอร์ฝากเลี้ยงได้เฉพาะผู้จัดการเท่านั้น"
          : "เริ่มดำเนินการงานอาบน้ำได้เฉพาะช่างอาบน้ำหรือผู้จัดการเท่านั้น",
    };
  }
  if (target === "COMPLETED" && !canCheckoutOrder(orderKind, user.role)) {
    return {
      ok: false,
      error:
        orderKind === "BOARDING"
          ? "จัดการสถานะออเดอร์ฝากเลี้ยงได้เฉพาะผู้จัดการเท่านั้น"
          : "เช็คเอ้าท์ได้เฉพาะพนักงานหรือผู้จัดการเท่านั้น",
    };
  }
  // ยังไม่ถึงวันใช้บริการ ทุกตำแหน่ง (ช่างทุก level และผู้จัดการ) เริ่มงานหรือปิดงานล่วงหน้าไม่ได้
  // กันกดผิดใบ เช่นคิวพรุ่งนี้ของน้องชื่อซ้ำ — ยกเลิกออเดอร์ยังทำได้ตามปกติ
  if ((target === "IN_PROGRESS" || target === "COMPLETED") && isBeforeServiceDay(order)) {
    return { ok: false, error: "ยังไม่ถึงวันใช้บริการ จึงยังดำเนินการไม่ได้" };
  }
  if (orderKind === "BOARDING" && target === "IN_PROGRESS" && !fullyPaid) {
    return { ok: false, error: "ออเดอร์ฝากเลี้ยงต้องชำระเงินเต็มจำนวนก่อนเริ่มดำเนินการ" };
  }
  if (orderKind === "BATH" && target === "COMPLETED" && !fullyPaid) {
    return { ok: false, error: "ต้องชำระเงินให้ครบก่อนเช็คเอ้าท์" };
  }
  // orderKind === "OTHER": ไม่จำกัดเพิ่ม เหมือนเดิม
  if (target === "CANCELLED" && orderKind === "BOARDING" && order.customerId) {
    const usedNights = await countPackageNightsUsedElsewhere(orderId, order.customerId);
    if (usedNights > 0) {
      return {
        ok: false,
        error: `แพ็คเกจในออเดอร์นี้ถูกใช้ไปแล้ว ${usedNights} คืน กรุณายกเลิกออเดอร์ที่ใช้แพ็คเกจก่อน`,
      };
    }
  }

  // ออเดอร์ห้องพัก: ลงวัน-เวลาเช็คอิน/เช็คเอาท์จริง — ไม่แตะเวลาที่จองไว้ (ปฏิทินกับการคิดเงินใช้เวลาจอง)
  let stayLog: string | null = null;
  if (stayTime && orderKind === "BOARDING" && (target === "IN_PROGRESS" || target === "COMPLETED")) {
    const picked = stayTimeSchema.safeParse(stayTime);
    const at = picked.success ? buildSlotDate(picked.data.date, picked.data.time) : null;
    if (!picked.success || !at || Number.isNaN(at.getTime())) {
      return { ok: false, error: "กรุณาเลือกวันที่และเวลาให้ครบ" };
    }
    if (at.getTime() > Date.now() + STAY_TIME_FUTURE_TOLERANCE_MS) {
      return { ok: false, error: "เลือกวันที่และเวลาล่วงหน้าไม่ได้" };
    }
    if (order.checkInAt && picked.data.date < toThaiDateStr(order.checkInAt)) {
      return { ok: false, error: "วันที่ต้องไม่ก่อนวันเช็คอินที่จองไว้" };
    }
    if (target === "COMPLETED") {
      const logs = await prisma.orderActivityLog.findMany({
        where: { orderId },
        orderBy: { createdAt: "desc" },
        select: { action: true },
      });
      const checkedInAt = latestActualStay(logs, "IN");
      if (checkedInAt && at.getTime() <= checkedInAt.getTime()) {
        return { ok: false, error: "เวลาเช็คเอาท์ต้องอยู่หลังเวลาเช็คอิน" };
      }
    }
    stayLog = actualStayLog(target === "COMPLETED" ? "OUT" : "IN", picked.data.date, picked.data.time);
  }

  const alreadyInProgress = order.status === "IN_PROGRESS";

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.order.update({
      where: { id: orderId },
      data: { status: target, updatedById: user.id },
    });
    if (stayLog) await tx.orderActivityLog.create({ data: { orderId, action: stayLog, createdById: user.id } });
    return row;
  });

  let joinedOnly = false;
  if (target === "IN_PROGRESS" && orderKind === "BATH") {
    const actor = isAdminLikeRole(user.role) ? "ผู้จัดการ" : "ช่าง";
    await prisma.orderActivityLog.create({
      data: { orderId, action: `${actor} ${user.name} เริ่มดำเนินการ`, createdById: user.id },
    });
    // ออเดอร์นี้ IN_PROGRESS อยู่แล้ว (ช่างคนอื่นกดไว้ก่อน) — แค่บันทึกว่าเข้าร่วมงานเพิ่ม ไม่ใช่การเริ่มงานครั้งแรก
    joinedOnly = alreadyInProgress;
  }

  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders/bath");
  revalidatePath("/orders/other");
  revalidatePath("/orders/boarding");
  revalidatePath("/boarding");

  if (target === "COMPLETED") {
    void notifyCustomerLine(
      orderId,
      `✅ บริการเสร็จเรียบร้อย\nเลขจอง : ${updated.code}\n${
        order.pet ? `สามารถมารับน้อง${order.pet.name} ได้เลยค่ะ` : "สามารถมารับได้เลยค่ะ"
      }`
    );
  }

  if (order.bookingRequestId) await syncBookingRequestForOrder(orderId);

  const cctvReminder = target === "COMPLETED" && orderKind === "BOARDING" && order.cctvRequested;
  const message = joinedOnly ? `บันทึกแล้ว: ${user.name} เข้าร่วมงานนี้ด้วย` : "อัปเดตสถานะเรียบร้อย";

  return { ok: true, message, ...(cctvReminder ? { cctvReminder: true } : {}) };
}

export async function updateOrderStatus(
  orderId: string,
  status: string,
  stayTime?: StayTimeInput
): Promise<UpdateOrderStatusResult> {
  return localizeActionResult(await updateOrderStatusImpl(orderId, status, stayTime));
}

/** พนักงานยืนยันว่ายกเลิกการแชร์กล้องของห้องแล้วหลังเช็คเอ้าท์ — รายการเตือนจะหายไปของทุกคน */
async function markCameraRemovedImpl(orderId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (user.role === "GROOMER") return { ok: false, error: "ไม่มีสิทธิ์จัดการกล้องของออเดอร์นี้" };
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      branchId: true,
      status: true,
      cctvRequested: true,
      activityLogs: { where: { action: CAMERA_REMOVED_LOG }, select: { id: true }, take: 1 },
    },
  });
  if (!order) return { ok: false, error: "ไม่พบออเดอร์" };
  const access = await assertOrderBranchAccess(user, order);
  if (!access.ok) return access;
  if (!order.cctvRequested || order.status !== "COMPLETED") {
    return { ok: false, error: "ออเดอร์นี้ไม่มีกล้องที่ต้องลบ" };
  }
  // มีคนกดไปก่อนแล้ว (เปิดค้างไว้หลายเครื่อง) — ไม่ต้องบันทึกซ้ำ
  if (order.activityLogs.length === 0) {
    await prisma.orderActivityLog.create({
      data: { orderId, action: CAMERA_REMOVED_LOG, createdById: user.id },
    });
  }
  revalidatePath("/");
  revalidatePath(`/orders/${orderId}`);
  return { ok: true, message: "บันทึกแล้วว่าลบกล้องเรียบร้อย" };
}

export async function markCameraRemoved(orderId: string): Promise<ActionResult> {
  return localizeActionResult(await markCameraRemovedImpl(orderId));
}

/**
 * ช่าง (หรือแอดมิน) กดว่าทำส่วนของตัวเองในงานอาบน้ำนี้เสร็จแล้ว — แค่บันทึก log ไม่เปลี่ยนสถานะออเดอร์
 * (สถานะจะเป็น COMPLETED จริงก็ต่อเมื่อพนักงาน/แอดมินกดเช็คเอ้าท์ตอนลูกค้าชำระเงินครบแล้วเท่านั้น)
 */
export async function markGroomerFinishedImpl(orderId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (user.role !== "GROOMER" && !isAdminLikeRole(user.role)) {
    return { ok: false, error: "เฉพาะช่างอาบน้ำหรือผู้จัดการเท่านั้น" };
  }
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) return { ok: false, error: "ไม่พบออเดอร์" };
  const groomerAccess = await assertOrderBranchAccess(user, order);
  if (!groomerAccess.ok) return groomerAccess;
  if (getOrderKind(order) !== "BATH") return { ok: false, error: "ใช้ได้เฉพาะออเดอร์อาบน้ำ" };
  if (order.status !== "IN_PROGRESS") return { ok: false, error: "ออเดอร์นี้ยังไม่ได้เริ่มดำเนินการ" };
  if (isBeforeServiceDay(order)) return { ok: false, error: "ยังไม่ถึงวันใช้บริการ จึงยังดำเนินการไม่ได้" };

  const actor = isAdminLikeRole(user.role) ? "ผู้จัดการ" : "ช่าง";
  await prisma.orderActivityLog.create({
    data: { orderId, action: `${actor} ${user.name} ทำรายการเสร็จสิ้น`, createdById: user.id },
  });

  revalidatePath(`/orders/${orderId}`);
  return { ok: true, message: `บันทึกแล้ว: ${user.name} ทำรายการเสร็จสิ้น` };
}

export async function markGroomerFinished(orderId: string): Promise<ActionResult> {
  return localizeActionResult(await markGroomerFinishedImpl(orderId));
}

/**
 * ถ้ามี QR ยอดคงเหลือที่ยัง PENDING อยู่ ให้คำนวณยอดใหม่จากยอดออเดอร์ + ค่าเสียหายเพิ่มเติมล่าสุด
 * แล้วอัปเดต QR ให้ตรง — ป้องกันไม่ให้ QR ค้างยอดเก่าเมื่อมีการแก้ไขรายการ/ค่าเสียหายหลังสร้าง QR ไปแล้ว
 */
async function syncPendingBalancePayment(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { payments: true, extraCharges: true },
  });
  if (!order) return;
  const pending = order.payments.find((p) => p.purpose === "BALANCE" && p.status === "PENDING");
  if (!pending) return;

  const verifiedSum = order.payments
    .filter((p) => p.status === "VERIFIED")
    .reduce((sum, p) => sum + p.amount, 0);
  const extraChargesSum = order.extraCharges.reduce((sum, c) => sum + c.amount, 0);
  const correctAmount = order.total + extraChargesSum - verifiedSum;

  if (correctAmount === pending.amount) return;
  if (correctAmount <= 0) {
    // แก้ไขรายการจนไม่มียอดคงเหลือต้องเก็บแล้ว — ลบ QR ที่ยังไม่มีใครจ่ายทิ้งไปเลย (ไม่ใช้สถานะ REJECTED
    // เพราะนั่นสงวนไว้สำหรับกรณีแอดมินปฏิเสธสลิปที่ลูกค้าส่งมาจริง ซึ่งต้องกด "สร้าง QR ใหม่" เพื่อลองอีกครั้งได้)
    await prisma.payment.delete({ where: { id: pending.id } });
    return;
  }

  const account = await defaultPromptPayAccount(order.branchId);
  const qrPayload = account?.promptpayId ? buildPromptPayPayload(account.promptpayId, correctAmount) : null;
  await prisma.payment.update({
    where: { id: pending.id },
    data: {
      amount: correctAmount,
      qrPayload,
      bankAccountId: account?.id ?? pending.bankAccountId,
      expiresAt: new Date(Date.now() + PAYMENT_TTL_MS),
    },
  });
}

/**
 * เช็คว่าออเดอร์นี้ยังมียอดค้างชำระอยู่ไหม — ชำระครบแล้วแก้ไขรายการ/ค่าเสียหายเพิ่มเติมไม่ได้อีก
 * เพราะยอดที่จ่ายไปแล้วจะไม่ถูกเรียกเก็บเพิ่มอัตโนมัติ (ไม่มี pending QR ให้ sync ต่อ)
 */
async function assertOrderNotFullyPaid(orderId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { payments: true, extraCharges: true },
  });
  if (!order) return { ok: false, error: "ไม่พบออเดอร์" };
  const verifiedSum = order.payments
    .filter((p) => p.status === "VERIFIED")
    .reduce((sum, p) => sum + p.amount, 0);
  const amountOwed = order.total + order.extraCharges.reduce((sum, c) => sum + c.amount, 0);
  if (amountOwed > 0 && verifiedSum >= amountOwed) {
    return { ok: false, error: "ออเดอร์นี้ชำระเงินครบถ้วนแล้ว แก้ไขรายการไม่ได้อีก" };
  }
  return { ok: true };
}

/**
 * ค่าเสียหายเพิ่มเติม (เช่น อาบน้ำแล้วโดนกัดต้องพาไปทำแผล) — เห็นเฉพาะฝั่งหลังบ้าน
 * บันทึกแยกไว้เป็นข้อมูลอ้างอิง ไม่รวมเข้ายอดออเดอร์/QR หลัก แต่จะรวมเข้ายอดคงเหลือตอนเก็บเงินส่วนที่เหลือ
 */
const extraChargeSchema = z.object({
  amount: z.coerce.number().int().min(1, "กรุณากรอกยอดเงิน"),
  description: z.string().min(1, "กรุณากรอกรายละเอียด"),
  // เพิ่ม/แก้ค่าใช้จ่ายระหว่างทำงานต้องบันทึกว่าลูกค้ารับทราบและยินยอมแล้ว
  customerConfirmed: z.literal(true, { message: "กรุณายืนยันว่าลูกค้ารับทราบและยินยอมรายการนี้แล้ว" }),
});

export async function addExtraChargeImpl(orderId: string, input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = extraChargeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const extraOrder = await prisma.order.findUnique({ where: { id: orderId }, select: { branchId: true } });
  const extraAccess = await assertOrderBranchAccess(user, extraOrder);
  if (!extraAccess.ok) return extraAccess;
  const notFullyPaid = await assertOrderNotFullyPaid(orderId);
  if (!notFullyPaid.ok) return notFullyPaid;

  const charge = { amount: parsed.data.amount, description: parsed.data.description };
  await prisma.$transaction([
    prisma.orderExtraCharge.create({
      data: { orderId, ...charge, createdById: user.id },
    }),
    prisma.orderActivityLog.create({
      data: {
        orderId,
        action: `เพิ่มค่าเสียหายเพิ่มเติม: ${charge.description} (${formatBaht(charge.amount)})${CUSTOMER_CONFIRMED_LOG_SUFFIX}`,
        createdById: user.id,
      },
    }),
  ]);
  await syncPendingBalancePayment(orderId);
  revalidatePath(`/orders/${orderId}`);
  return { ok: true, message: "บันทึกค่าเสียหายเพิ่มเติมเรียบร้อย" };
}

export async function addExtraCharge(orderId: string, input: unknown): Promise<ActionResult> {
  return localizeActionResult(await addExtraChargeImpl(orderId, input));
}

export async function updateExtraChargeImpl(id: string, input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = extraChargeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const existing = await prisma.orderExtraCharge.findUnique({
    where: { id },
    include: { order: { select: { branchId: true } } },
  });
  if (!existing) return { ok: false, error: "ไม่พบรายการนี้" };
  const updateChargeAccess = await assertOrderBranchAccess(user, existing.order);
  if (!updateChargeAccess.ok) return updateChargeAccess;
  const notFullyPaid = await assertOrderNotFullyPaid(existing.orderId);
  if (!notFullyPaid.ok) return notFullyPaid;

  const fields = { amount: parsed.data.amount, description: parsed.data.description };
  const [charge] = await prisma.$transaction([
    prisma.orderExtraCharge.update({ where: { id }, data: fields }),
    prisma.orderActivityLog.create({
      data: {
        orderId: existing.orderId,
        action: `แก้ไขค่าเสียหายเพิ่มเติม: ${fields.description} (${formatBaht(fields.amount)})${CUSTOMER_CONFIRMED_LOG_SUFFIX}`,
        createdById: user.id,
      },
    }),
  ]);
  await syncPendingBalancePayment(charge.orderId);
  revalidatePath(`/orders/${charge.orderId}`);
  return { ok: true, message: "แก้ไขค่าเสียหายเพิ่มเติมเรียบร้อย" };
}

export async function updateExtraCharge(id: string, input: unknown): Promise<ActionResult> {
  return localizeActionResult(await updateExtraChargeImpl(id, input));
}

export async function deleteExtraChargeImpl(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const existing = await prisma.orderExtraCharge.findUnique({
    where: { id },
    include: { order: { select: { branchId: true } } },
  });
  if (!existing) return { ok: false, error: "ไม่พบรายการนี้" };
  const deleteChargeAccess = await assertOrderBranchAccess(user, existing.order);
  if (!deleteChargeAccess.ok) return deleteChargeAccess;
  const notFullyPaid = await assertOrderNotFullyPaid(existing.orderId);
  if (!notFullyPaid.ok) return notFullyPaid;

  const [charge] = await prisma.$transaction([
    prisma.orderExtraCharge.delete({ where: { id } }),
    prisma.orderActivityLog.create({
      data: {
        orderId: existing.orderId,
        action: `ลบค่าเสียหายเพิ่มเติม: ${existing.description} (${formatBaht(existing.amount)})`,
        createdById: user.id,
      },
    }),
  ]);
  await syncPendingBalancePayment(charge.orderId);
  revalidatePath(`/orders/${charge.orderId}`);
  return { ok: true, message: "ลบรายการเรียบร้อย" };
}

export async function deleteExtraCharge(id: string): Promise<ActionResult> {
  return localizeActionResult(await deleteExtraChargeImpl(id));
}

/**
 * เพิ่มบริการเข้าออเดอร์ที่มีอยู่แล้วระหว่างทำงาน (เช่น ช่างเจอว่าต้องตัดขนพันกันเพิ่ม)
 * ไม่ยุ่งกับ payment ที่มีอยู่แล้ว — ยอดที่เพิ่มจะไปรวมอยู่ในยอดคงเหลือตอนเก็บเงินส่วนที่เหลือ
 * บันทึก log ไว้ทุกครั้งว่าใครเพิ่มอะไร เมื่อไหร่
 */
export async function addOrderItemImpl(
  orderId: string,
  serviceId: string,
  customerConfirmed: boolean
): Promise<ActionResult> {
  const user = await requireUser();
  if (customerConfirmed !== true) return { ok: false, error: "กรุณายืนยันว่าลูกค้ารับทราบและยินยอมรายการนี้แล้ว" };
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) return { ok: false, error: "ไม่พบออเดอร์" };
  const addItemAccess = await assertOrderBranchAccess(user, order);
  if (!addItemAccess.ok) return addItemAccess;
  if (order.status === "CANCELLED") return { ok: false, error: "ออเดอร์นี้ถูกยกเลิกแล้ว" };
  const editable = assertOrderEditable(order, user);
  if (!editable.ok) return editable;

  const service = await prisma.service.findUnique({ where: { id: serviceId } });
  if (!service || !service.active) return { ok: false, error: "ไม่พบบริการนี้" };

  await prisma.$transaction([
    prisma.orderItem.create({
      data: {
        orderId,
        itemType: "SERVICE",
        refId: service.id,
        name: service.name,
        unitPrice: service.price,
        quantity: 1,
        subtotal: service.price,
      },
    }),
    prisma.order.update({
      where: { id: orderId },
      data: {
        subtotal: { increment: service.price },
        total: { increment: service.price },
        updatedById: user.id,
      },
    }),
    prisma.orderActivityLog.create({
      data: {
        orderId,
        action: `เพิ่มบริการ: ${service.name} (${formatBaht(service.price)})${CUSTOMER_CONFIRMED_LOG_SUFFIX}`,
        createdById: user.id,
      },
    }),
  ]);

  await syncPendingBalancePayment(orderId);
  revalidatePath(`/orders/${orderId}`);
  return { ok: true, message: "เพิ่มบริการเรียบร้อย" };
}

export async function addOrderItem(orderId: string, serviceId: string, customerConfirmed: boolean): Promise<ActionResult> {
  return localizeActionResult(await addOrderItemImpl(orderId, serviceId, customerConfirmed));
}

/** ลบรายการออกจากออเดอร์ — ต้องเหลืออย่างน้อย 1 รายการเสมอ */
export async function removeOrderItemImpl(itemId: string): Promise<ActionResult> {
  const user = await requireUser();
  const item = await prisma.orderItem.findUnique({ where: { id: itemId }, include: { order: true } });
  if (!item) return { ok: false, error: "ไม่พบรายการนี้" };
  const removeAccess = await assertOrderBranchAccess(user, item.order);
  if (!removeAccess.ok) return removeAccess;
  if (item.order.status === "CANCELLED") return { ok: false, error: "ออเดอร์นี้ถูกยกเลิกแล้ว" };
  const editable = assertOrderEditable(item.order, user);
  if (!editable.ok) return editable;

  const itemCount = await prisma.orderItem.count({ where: { orderId: item.orderId } });
  if (itemCount <= 1) {
    return { ok: false, error: "ออเดอร์ต้องมีอย่างน้อย 1 รายการ ลบรายการสุดท้ายไม่ได้" };
  }

  await prisma.$transaction([
    prisma.orderItem.delete({ where: { id: itemId } }),
    prisma.order.update({
      where: { id: item.orderId },
      data: {
        subtotal: { decrement: item.subtotal },
        total: { decrement: item.subtotal },
        updatedById: user.id,
      },
    }),
    prisma.orderActivityLog.create({
      data: {
        orderId: item.orderId,
        action: `ลบรายการ: ${item.name} (${formatBaht(item.subtotal)})`,
        createdById: user.id,
      },
    }),
  ]);

  await syncPendingBalancePayment(item.orderId);
  revalidatePath(`/orders/${item.orderId}`);
  return { ok: true, message: "ลบรายการเรียบร้อย" };
}

export async function removeOrderItem(itemId: string): Promise<ActionResult> {
  return localizeActionResult(await removeOrderItemImpl(itemId));
}

/**
 * ห้องย่อยของห้องนี้ที่ถูกจองแล้ว (ทับช่วงเช็คอิน–เช็คเอาท์ที่ระบุ) — ใช้ในฟอร์มสร้าง/แก้ไขออเดอร์
 * เพื่อปิดตัวเลือกห้องที่ไม่ว่าง ตรรกะเดียวกับที่ server ใช้กันจองซ้ำตอนบันทึก
 */
export async function getBookedRoomUnitIdsActionImpl(
  roomId: string,
  checkInDate: string,
  checkInTime: string,
  checkOutDate: string,
  checkOutTime: string,
  excludeOrderId?: string
): Promise<string[]> {
  await requireUser();
  if (
    !roomId ||
    !isValidDateStr(checkInDate) ||
    !isValidTimeStr(checkInTime) ||
    !isValidDateStr(checkOutDate) ||
    !isValidTimeStr(checkOutTime)
  ) {
    return [];
  }
  const checkInAt = buildSlotDate(checkInDate, checkInTime);
  const checkOutAt = buildSlotDate(checkOutDate, checkOutTime);
  if (checkOutAt.getTime() <= checkInAt.getTime()) return [];
  return getBookedRoomUnitIds(roomId, checkInAt, checkOutAt, excludeOrderId || undefined);
}

export async function getBookedRoomUnitIdsAction(roomId: string, checkInDate: string, checkInTime: string, checkOutDate: string, checkOutTime: string, excludeOrderId?: string): Promise<string[]> {
  return localizeActionResult(await getBookedRoomUnitIdsActionImpl(roomId, checkInDate, checkInTime, checkOutDate, checkOutTime, excludeOrderId));
}

/** จำนวนครั้งที่ลูกค้าเคยเข้าพักโรงแรมที่ชำระเงินครบแล้ว (ไม่นับที่ยกเลิก) — ใช้แสดง/ตรวจสิทธิ์แพ็คเกจ 5 ฟรี 1 ในฟอร์มสร้างออเดอร์ */
export async function getCustomerBoardingStayCountAction(
  customerId: string,
  excludeOrderId?: string
): Promise<number> {
  await requireUser();
  if (!customerId) return 0;
  return countPastBoardingStays(customerId, excludeOrderId);
}

/** แพ็คเกจฝากค้างคืนที่ลูกค้ามีอยู่ พร้อมคืนคงเหลือ — ใช้ในฟอร์มสร้าง/แก้ไขออเดอร์ */
export async function getCustomerBoardingPackagesAction(
  customerId: string,
  excludeOrderId?: string
): Promise<BoardingPackageBalance[]> {
  await requireUser();
  if (!customerId) return [];
  return listCustomerPackages(customerId, excludeOrderId);
}
