"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-helpers";
import { canMutateBranchRecord } from "@/lib/branch";
import { formatBaht, formatDateTime, formatTime } from "@/lib/format";
import { buildLiffDeepLink, sendLinePush } from "@/lib/line";
import { parsePetTaxiFare, petTaxiPaymentInfo, type PetTaxiFare, type PetTaxiPaymentInfo } from "@/lib/pet-taxi-fare";
import { newPetTaxiQr, petTaxiPromptPayAccount } from "@/lib/pet-taxi-payment";
import { localizeActionResult } from "@/lib/server-messages";
import type { PaymentStatus } from "@/generated/prisma/enums";
import type { ActionResult } from "./customers";

/**
 * ชำระเงินของการจอง Pet Taxi (ฝั่งพนักงาน) — ขั้นตอนเดียวกับโรงแรม: QR → ลูกค้าแนบสลิป → พนักงานยืนยัน/ปฏิเสธ
 * แต่เก็บแยกตาราง ไม่สร้างออเดอร์ และไม่นับในรายงาน
 */

export type PetTaxiPaymentRow = {
  id: string;
  purpose: "BALANCE";
  amount: number;
  status: PaymentStatus;
  qrPayload: string | null;
  expiresAt: string | null;
  slipUrl: string | null;
  rejectReason: string | null;
  bankAccount: { bankName: string; accountName: string; accountNumber: string } | null;
};
export type PetTaxiPaymentsResult =
  | { ok: false; error: string }
  | { ok: true; unchanged: true }
  | {
      ok: true;
      unchanged: false;
      /** ลายเซ็นของข้อมูลชุดนี้ — ส่งกลับมารอบหน้า ถ้าไม่มีอะไรเปลี่ยนจะได้ไม่ต้องโหลดรูปสลิปซ้ำ */
      signature: string;
      payments: PetTaxiPaymentRow[];
      info: PetTaxiPaymentInfo | null;
      lineLinked: boolean;
      /** ช่างอาบน้ำดูสถานะได้ แต่ออก QR/ตรวจสลิปไม่ได้ (เหมือนหน้าออเดอร์) */
      canManage: boolean;
    };

const NOT_FOUND = "ไม่พบนัดเรียกรถนี้";
const NO_PAYMENT = "ไม่พบรายการชำระเงิน";
const OTHER_BRANCH = "ไม่มีสิทธิ์แก้ไขออเดอร์ของสาขาอื่น";

function revalidate() {
  revalidatePath("/calendar-pet-taxi");
  revalidatePath("/orders/pet-taxi");
}

export async function getPetTaxiPayments(reminderId: string, known?: string | null): Promise<PetTaxiPaymentsResult> {
  const user = await getSessionUser();
  if (!user) return localizeActionResult({ ok: false as const, error: "กรุณาเข้าสู่ระบบใหม่" });
  const r = await prisma.petTaxiReminder.findUnique({
    where: { id: reminderId },
    select: {
      branchId: true,
      fare: true,
      customer: { select: { lineUserId: true } },
      payments: { orderBy: { createdAt: "asc" }, select: { id: true, status: true, amount: true, updatedAt: true } },
    },
  });
  if (!r) return localizeActionResult({ ok: false as const, error: NOT_FOUND });
  if (!canMutateBranchRecord(user, r.branchId)) return localizeActionResult({ ok: false as const, error: OTHER_BRANCH });
  const total = parsePetTaxiFare(r.fare)?.total ?? 0;
  const signature = [total, ...r.payments.map((p) => `${p.id}:${p.status}:${p.updatedAt.getTime()}`)].join("|");
  if (known && known === signature) return { ok: true, unchanged: true };

  const canManage = user.role !== "GROOMER";
  const rows = canManage
    ? await prisma.petTaxiPayment.findMany({
        where: { reminderId },
        orderBy: { createdAt: "asc" },
        include: { bankAccount: { select: { bankName: true, accountName: true, accountNumber: true } } },
      })
    : [];
  return {
    ok: true,
    unchanged: false,
    signature,
    info: petTaxiPaymentInfo(total, r.payments),
    lineLinked: Boolean(r.customer?.lineUserId),
    canManage,
    payments: rows.map((p) => ({
      id: p.id,
      purpose: "BALANCE" as const,
      amount: p.amount,
      status: p.status,
      qrPayload: p.qrPayload,
      expiresAt: p.expiresAt?.toISOString() ?? null,
      slipUrl: p.slipUrl,
      rejectReason: p.rejectReason,
      bankAccount: p.bankAccount,
    })),
  };
}

/** โหลดรายการชำระเงิน + ตรวจสิทธิ์จัดการเงินของการจองนี้ */
async function loadPayment(paymentId: string) {
  const user = await getSessionUser();
  if (!user) return { ok: false as const, error: "กรุณาเข้าสู่ระบบใหม่" };
  if (user.role === "GROOMER") return { ok: false as const, error: "ไม่มีสิทธิ์จัดการการชำระเงิน" };
  const payment = await prisma.petTaxiPayment.findUnique({
    where: { id: paymentId },
    select: { id: true, reminderId: true, status: true, amount: true, reminder: { select: { branchId: true } } },
  });
  if (!payment) return { ok: false as const, error: NO_PAYMENT };
  if (!canMutateBranchRecord(user, payment.reminder.branchId)) return { ok: false as const, error: OTHER_BRANCH };
  return { ok: true as const, user, payment };
}

export async function regeneratePetTaxiPayment(paymentId: string): Promise<ActionResult> {
  const found = await loadPayment(paymentId);
  if (!found.ok) return localizeActionResult(found);
  const account = await petTaxiPromptPayAccount(found.payment.reminder.branchId);
  // ลูกค้าอาจแนบสลิปหรือมีคนยืนยันไปแล้วระหว่างที่หน้าจอนี้เปิดค้าง — ห้ามล้างสลิปทิ้ง
  const updated = await prisma.petTaxiPayment.updateMany({
    where: { id: paymentId, status: { notIn: ["VERIFIED", "SUBMITTED"] } },
    data: newPetTaxiQr(account, found.payment.amount),
  });
  if (updated.count === 0) {
    return localizeActionResult({ ok: false as const, error: "ลูกค้าแนบสลิปมาแล้ว รอตรวจสอบการชำระเงิน" });
  }
  revalidate();
  return localizeActionResult({ ok: true as const, message: "สร้าง QR ใหม่เรียบร้อย (มีเวลา 15 นาที)" });
}

export async function verifyPetTaxiPayment(paymentId: string): Promise<ActionResult> {
  const found = await loadPayment(paymentId);
  if (!found.ok) return localizeActionResult(found);
  const { user, payment } = found;
  const staff = await prisma.user.findUnique({ where: { id: user.id }, select: { name: true } });
  // เงื่อนไขอยู่ในคำสั่งอัปเดตเอง — สองคนกดยืนยันพร้อมกัน คนที่สองจะไม่ส่งข้อความซ้ำ
  const claimed = await prisma.petTaxiPayment.updateMany({
    where: { id: paymentId, status: { not: "VERIFIED" } },
    data: {
      status: "VERIFIED",
      verifiedAt: new Date(),
      verifiedById: user.id,
      verifiedByName: staff?.name ?? user.name ?? null,
      rejectReason: null,
    },
  });
  if (claimed.count === 0) return localizeActionResult({ ok: false as const, error: "ชำระเงินนี้ยืนยันไปแล้ว" });
  revalidate();
  void notifyPaid(payment.reminderId, payment.amount);
  return localizeActionResult({ ok: true as const, message: "ยืนยันการชำระเงินเรียบร้อย" });
}

export async function rejectPetTaxiPayment(paymentId: string, reason: string): Promise<ActionResult> {
  const found = await loadPayment(paymentId);
  if (!found.ok) return localizeActionResult(found);
  const note = reason.trim().slice(0, 500);
  if (!note) return localizeActionResult({ ok: false as const, error: "กรุณาระบุเหตุผลที่ปฏิเสธสลิป" });
  const updated = await prisma.petTaxiPayment.updateMany({
    where: { id: paymentId, status: { not: "VERIFIED" } },
    data: { status: "REJECTED", rejectReason: note },
  });
  if (updated.count === 0) return localizeActionResult({ ok: false as const, error: "ชำระเงินนี้ยืนยันไปแล้ว" });
  revalidate();
  return localizeActionResult({ ok: true as const, message: "ปฏิเสธสลิปแล้ว" });
}

const reminderSelect = {
  scheduledAt: true,
  customerName: true,
  petName: true,
  branchId: true,
  fare: true,
  customer: { select: { lineUserId: true } },
} as const;

function fareLines(fare: PetTaxiFare | null): string[] {
  if (!fare) return [];
  const lines: string[] = [];
  for (const [label, trip] of [["ไปรับ", fare.pickup], ["ไปส่ง", fare.dropoff]] as const) {
    if (!trip) continue;
    lines.push(`${label} ${trip.time} น. (${trip.km} กม.)  ${formatBaht(trip.distanceFare)}`);
    if (trip.toll > 0) lines.push(`ทางด่วน (${label})  ${formatBaht(trip.toll)}`);
    if (trip.traffic > 0) lines.push(`รถติด (${label})  ${formatBaht(trip.traffic)}`);
  }
  if (fare.mess > 0) lines.push(`ค่าทำความสะอาดรถ  ${formatBaht(fare.mess)}`);
  return lines;
}

/** แจ้งลูกค้าทาง LINE ว่าได้รับเงินแล้ว (เหมือนโรงแรม) — ส่งไม่สำเร็จไม่กระทบการยืนยัน */
async function notifyPaid(reminderId: string, amount: number) {
  try {
    const r = await prisma.petTaxiReminder.findUnique({ where: { id: reminderId }, select: reminderSelect });
    if (!r?.customer?.lineUserId) return;
    await sendLinePush(
      r.customer.lineUserId,
      [
        "✅ ได้รับชำระเงินค่า Pet Taxi แล้ว",
        ...(r.petName ? [`สัตว์เลี้ยง: ${r.petName}`] : []),
        `วัน-เวลานัด: ${formatDateTime(r.scheduledAt)}`,
        ...fareLines(parsePetTaxiFare(r.fare)),
        `ชำระแล้ว: ${formatBaht(amount)}`,
        "",
        "ขอบคุณที่ใช้บริการค่ะ",
      ].join("\n")
    );
  } catch (e) {
    console.error("[LINE] pet taxi receipt failed:", e);
  }
}

/** ส่งยอด + ลิงก์หน้าชำระเงินไปที่ LINE ของลูกค้า — QR หมดอายุแล้วต่ออายุให้อัตโนมัติ */
export async function sendPetTaxiPaymentToLine(paymentId: string): Promise<ActionResult> {
  const found = await loadPayment(paymentId);
  if (!found.ok) return localizeActionResult(found);
  const fail = (error: string) => localizeActionResult({ ok: false as const, error });
  const r = await prisma.petTaxiReminder.findUnique({
    where: { id: found.payment.reminderId },
    select: reminderSelect,
  });
  if (!r) return fail(NOT_FOUND);
  const lineUserId = r.customer?.lineUserId;
  if (!lineUserId) return fail("ลูกค้ายังไม่ได้เชื่อมต่อ LINE ในระบบ");
  if (!process.env.LINE_CHANNEL_ACCESS_TOKEN) return fail("ยังไม่ได้ตั้งค่าการเชื่อมต่อ LINE ของร้าน");

  let payment = await prisma.petTaxiPayment.findUnique({ where: { id: paymentId }, include: { bankAccount: true } });
  if (!payment) return fail(NO_PAYMENT);
  if (payment.status === "VERIFIED") return fail("ไม่มีรายการชำระเงินที่ค้างอยู่ให้ส่ง");
  if (payment.status === "SUBMITTED") return fail("ลูกค้าแนบสลิปมาแล้ว รอตรวจสอบการชำระเงิน");

  let refreshed = false;
  const expired = payment.expiresAt !== null && payment.expiresAt.getTime() <= Date.now();
  // สลิปที่ถูกปฏิเสธ ลูกค้าแนบใหม่ได้แม้ QR หมดอายุ จึงไม่แตะรายการ (กันล้างเหตุผลที่ปฏิเสธทิ้ง)
  if (payment.status !== "REJECTED" && (expired || payment.status === "EXPIRED" || !payment.qrPayload)) {
    const account = await petTaxiPromptPayAccount(r.branchId);
    const updated = await prisma.petTaxiPayment.updateMany({
      where: { id: paymentId, status: { notIn: ["VERIFIED", "SUBMITTED"] } },
      data: newPetTaxiQr(account, payment.amount),
    });
    if (updated.count === 0) return fail("ลูกค้าแนบสลิปมาแล้ว รอตรวจสอบการชำระเงิน");
    payment = (await prisma.petTaxiPayment.findUnique({ where: { id: paymentId }, include: { bankAccount: true } }))!;
    refreshed = true;
  }

  const lines = [
    "💳 แจ้งยอดชำระเงิน Pet Taxi",
    "คุณ" + r.customerName,
    ...(r.petName ? ["สัตว์เลี้ยง: " + r.petName] : []),
    "วัน-เวลานัด: " + formatDateTime(r.scheduledAt),
    "",
    ...fareLines(parsePetTaxiFare(r.fare)),
    "",
    "ยอดที่ต้องชำระ: " + formatBaht(payment.amount),
  ];
  const account = payment.bankAccount;
  if (account) {
    lines.push("", "ชำระผ่านพร้อมเพย์ / โอนเงิน");
    if (account.promptpayId) lines.push("พร้อมเพย์: " + account.promptpayId);
    lines.push("ชื่อบัญชี: " + account.accountName);
    if (account.bankName) lines.push("ธนาคาร: " + account.bankName);
    lines.push("เลขบัญชี: " + account.accountNumber);
  }
  const link = buildLiffDeepLink("/pay-taxi/" + found.payment.reminderId);
  if (link) lines.push("", "กดลิงก์เพื่อดู QR และแนบสลิปการโอน:", link);
  else lines.push("", "โอนแล้วกรุณาส่งสลิปกลับมาทางแชทนี้ได้เลยค่ะ");
  if (payment.status !== "REJECTED" && payment.expiresAt) lines.push("QR ใช้ได้ถึง " + formatTime(payment.expiresAt) + " น.");
  lines.push("", "ขอบคุณที่ใช้บริการค่ะ");

  try {
    await sendLinePush(lineUserId, lines.join("\n"));
  } catch (e) {
    console.error("[LINE] send pet taxi payment failed:", e);
    return fail("ส่งยอดไปทางไลน์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
  }
  if (refreshed) revalidate();
  return localizeActionResult({
    ok: true as const,
    message: refreshed ? "ส่งยอดไปทางไลน์เรียบร้อยแล้ว (ต่ออายุ QR ให้ 15 นาที)" : "ส่งยอดไปทางไลน์เรียบร้อยแล้ว",
  });
}
