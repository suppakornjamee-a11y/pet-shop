"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-helpers";
import { canMutateBranchRecord, requireWriteBranch } from "@/lib/branch";
import { localizeActionResult } from "@/lib/server-messages";
import { Prisma } from "@/generated/prisma/client";
import {
  PET_TAXI_MAX_AMOUNT,
  PET_TAXI_MAX_KM,
  computePetTaxiFare,
  parsePetTaxiFare,
  petTaxiPaymentInfo,
  type PetTaxiFare,
  type PetTaxiPaymentInfo,
} from "@/lib/pet-taxi-fare";
import { PetTaxiSlipPendingError, petTaxiPromptPayAccount, syncPetTaxiPayment } from "@/lib/pet-taxi-payment";
import { buildSlotDate, isValidDateStr, isValidTimeStr, toThaiDateStr, todayThaiStr, toThaiTimeStr } from "@/lib/slots";
import type { ActionResult } from "./customers";

/**
 * นัดคิวเรียกรถ Pet Taxi — ไม่สร้างออเดอร์ · ค่าใช้จ่ายและการชำระเงินแยกของตัวเอง (ดู actions/pet-taxi-payments.ts)
 * ทุกคนที่ล็อกอินและเปิดปฏิทินได้ (รวมช่าง) จัดการนัดได้
 */

/** ช่วงเวลาจอง Pet Taxi (ชั่วโมงละคิว) — 12:00-13:00 เป็นช่วงพัก */

const amount = z.number().int().min(0).max(PET_TAXI_MAX_AMOUNT, "จำนวนเงินมากเกินไป");
const tripSchema = z.object({
  time: z.string().refine(isValidTimeStr, "กรุณาเลือกเวลา"),
  km: z.number().positive("กรุณาใส่ระยะทาง").max(PET_TAXI_MAX_KM, "ระยะทางมากเกินไป"),
  toll: amount,
  traffic: amount,
});
/** ค่าใช้จ่าย — รับเฉพาะตัวเลขที่กรอก ค่ารถและยอดรวมเซิร์ฟเวอร์คิดเองเสมอ */
const fareSchema = z.object({ pickup: tripSchema.nullable(), dropoff: tripSchema.nullable(), mess: amount });

const reminderSchema = z.object({
  date: z.string().refine(isValidDateStr, "กรุณาเลือกวันที่"),
  time: z.string().refine(isValidTimeStr, "กรุณาเลือกเวลา"),
  customerId: z.string().trim().optional().nullable(),
  petId: z.string().trim().optional().nullable(),
  /** สัตว์เลี้ยงที่เลือก (เลือกได้มากกว่า 1 ตัว) — ถ้าไม่ส่งมา จะใช้ petId ตัวเดียวแบบเดิม */
  petIds: z.array(z.string().trim()).max(50, "เลือกสัตว์เลี้ยงมากเกินไป").optional().nullable(),
  customerName: z.string().trim().max(200, "ชื่อลูกค้ายาวเกินไป").optional().nullable(),
  petName: z.string().trim().max(200).optional().nullable(),
  phone: z.string().trim().max(50).optional().nullable(),
  pickupLocation: z.string().trim().max(500).optional().nullable(),
  note: z.string().trim().max(2000).optional().nullable(),
  /** null = ไม่คิดค่าใช้จ่าย · ไม่ส่งมา = คงของเดิม */
  fare: fareSchema.nullable().optional(),
});

export type PetTaxiReminderInput = z.input<typeof reminderSchema>;

export type PetTaxiSavedPet = {
  id: string;
  name: string;
  species: "DOG" | "CAT" | "SMALL_PET";
  breed: string | null;
  gender: "MALE" | "FEMALE" | "UNKNOWN";
  birthDate: string | null;
  photoUrl: string | null;
};

export type PetTaxiSavedReminder = {
  id: string;
  date: string;
  time: string;
  customerId: string | null;
  /** สัตว์เลี้ยงตัวแรก (เข้ากันได้กับโค้ดเดิม) */
  petId: string | null;
  /** สัตว์เลี้ยงทั้งหมดของนัดนี้ (ตามลำดับที่เลือก) */
  petIds: string[];
  customerName: string;
  /** นามสกุลลูกค้า (เก็บใน Customer.nickname) — ใช้แสดงชื่อเต็มพร้อมนามสกุล */
  customerNickname: string | null;
  petName: string | null;
  phone: string | null;
  pickupLocation: string | null;
  note: string | null;
  done: boolean;
  createdByName: string | null;
  /** สัตว์เลี้ยงตัวแรก (เข้ากันได้กับโค้ดเดิม) */
  pet: PetTaxiSavedPet | null;
  /** ข้อมูลสัตว์เลี้ยงทั้งหมดของนัดนี้ (เฉพาะตัวที่ยังอยู่ในระบบ) */
  pets: PetTaxiSavedPet[];
  fare: PetTaxiFare | null;
  payment: PetTaxiPaymentInfo | null;
};

export type PetTaxiSaveResult =
  | { ok: true; id: string; message?: string; reminder: PetTaxiSavedReminder }
  | { ok: false; error: string; code?: string };

const blankToNull = (v: string | null | undefined) => {
  const t = (v ?? "").trim();
  return t ? t : null;
};

/** รวม petIds + petId เป็นรายการไม่ซ้ำ (คงลำดับ) */
function normalizePetIds(petIds: string[] | null | undefined, petId: string | null | undefined): string[] {
  const list = (petIds ?? []).map((x) => x.trim()).filter(Boolean);
  const single = blankToNull(petId);
  if (list.length === 0 && single) list.push(single);
  return [...new Set(list)];
}

/** รายการสัตว์เลี้ยงของแถว — แถวเก่าที่ยังไม่มี petIds ใช้ petId ตัวเดียว */
function rowPetIds(r: { petIds: string[]; petId: string | null }): string[] {
  if (r.petIds.length > 0) return [...new Set(r.petIds)];
  return r.petId ? [r.petId] : [];
}

function revalidate() {
  revalidatePath("/calendar-pet-taxi");
  revalidatePath("/orders/pet-taxi");
}

type Resolved = {
  customerId: string | null;
  petId: string | null;
  petIds: string[];
  customerName: string;
  petName: string | null;
  phone: string | null;
  pickupLocation: string | null;
  note: string | null;
};

type Fallback = {
  customerId: string | null;
  petId: string | null;
  petIds: string[];
  customerName: string;
  petName: string | null;
};

/** ตรวจลูกค้า/สัตว์เลี้ยงที่เลือก แล้วทำ snapshot ชื่อ/เบอร์ไว้ในแถว */
async function resolveLinks(
  d: z.output<typeof reminderSchema>,
  fallback?: Fallback
): Promise<{ ok: true; data: Resolved } | { ok: false; error: string }> {
  let customerId = blankToNull(d.customerId);
  let petIds = normalizePetIds(d.petIds, d.petId);
  let customerName = blankToNull(d.customerName);
  let petName = blankToNull(d.petName);
  let phone = blankToNull(d.phone);

  if (petIds.length > 0) {
    const pets = await prisma.pet.findMany({
      where: { id: { in: petIds } },
      select: { id: true, name: true, customerId: true, customer: { select: { name: true, phone: true } } },
    });
    const byId = new Map(pets.map((x) => [x.id, x]));
    const ordered = petIds.map((id) => byId.get(id));
    if (ordered.some((x) => !x)) return { ok: false, error: "ไม่พบสัตว์เลี้ยงที่เลือก" };
    const found = ordered as NonNullable<(typeof ordered)[number]>[];
    const ownerId = customerId ?? found[0].customerId;
    if (found.some((x) => x.customerId !== ownerId)) {
      return { ok: false, error: "สัตว์เลี้ยงนี้ไม่ใช่ของลูกค้าที่เลือก" };
    }
    customerId = ownerId;
    petName = found.map((x) => x.name).join(", ");
    customerName = found[0].customer.name;
    phone = phone ?? found[0].customer.phone;
  } else if (customerId) {
    const c = await prisma.customer.findUnique({ where: { id: customerId }, select: { name: true, phone: true } });
    if (!c) return { ok: false, error: "ไม่พบลูกค้าที่เลือก" };
    customerName = c.name;
    phone = phone ?? c.phone;
  } else if (fallback) {
    // แก้ไขนัดเก่าที่ไม่ได้ผูกลูกค้าในระบบ — คงข้อมูลเดิมไว้
    customerId = fallback.customerId;
    petIds = rowPetIds(fallback);
    customerName = customerName ?? fallback.customerName;
    petName = petName ?? fallback.petName;
  }

  if (!customerName) return { ok: false, error: "กรุณาเลือกลูกค้า" };
  return {
    ok: true,
    data: {
      customerId,
      petId: petIds[0] ?? null,
      petIds,
      customerName,
      petName,
      phone,
      pickupLocation: blankToNull(d.pickupLocation),
      note: blankToNull(d.note),
    },
  };
}

const petSelect = {
  id: true,
  name: true,
  species: true,
  breed: true,
  gender: true,
  birthDate: true,
  photoUrl: true,
  photoUrls: true,
} as const;

const savedInclude = {
  pet: { select: petSelect },
  createdBy: { select: { name: true } },
  customer: { select: { nickname: true } },
  payments: { orderBy: { createdAt: "asc" }, select: { status: true, amount: true } },
} as const;

type PetRow = {
  id: string;
  name: string;
  species: "DOG" | "CAT" | "SMALL_PET";
  breed: string | null;
  gender: "MALE" | "FEMALE" | "UNKNOWN";
  birthDate: Date | null;
  photoUrl: string | null;
  photoUrls: string[];
};

const toSavedPet = (p: PetRow): PetTaxiSavedPet => ({
  id: p.id,
  name: p.name,
  species: p.species,
  breed: p.breed,
  gender: p.gender,
  birthDate: p.birthDate ? p.birthDate.toISOString().slice(0, 10) : null,
  photoUrl: p.photoUrls[0] ?? p.photoUrl ?? null,
});

async function loadSaved(id: string): Promise<PetTaxiSavedReminder> {
  const r = await prisma.petTaxiReminder.findUniqueOrThrow({ where: { id }, include: savedInclude });
  const ids = rowPetIds(r);
  const rows =
    ids.length > 0 ? await prisma.pet.findMany({ where: { id: { in: ids } }, select: petSelect }) : [];
  const byId = new Map(rows.map((x) => [x.id, x]));
  const pets = ids.map((pid) => byId.get(pid)).filter((x): x is PetRow => Boolean(x)).map(toSavedPet);
  const fare = parsePetTaxiFare(r.fare);
  return {
    id: r.id,
    date: toThaiDateStr(r.scheduledAt),
    time: toThaiTimeStr(r.scheduledAt),
    customerId: r.customerId,
    petId: r.petId,
    petIds: ids,
    customerName: r.customerName,
    customerNickname: r.customer?.nickname ?? null,
    petName: r.petName,
    phone: r.phone,
    pickupLocation: r.pickupLocation,
    note: r.note,
    done: r.done,
    createdByName: r.createdByName ?? r.createdBy?.name ?? null,
    pet: pets[0] ?? (r.pet ? toSavedPet(r.pet) : null),
    pets,
    fare,
    payment: petTaxiPaymentInfo(fare?.total ?? 0, r.payments),
  };
}

/** คิดยอดจากตัวเลขที่กรอก — เที่ยวหลัก (ไปรับ หรือไปส่งเมื่อมีเที่ยวเดียว) ใช้เวลาเดียวกับการจองเสมอ */
function resolveFare(d: z.output<typeof reminderSchema>): PetTaxiFare | null {
  if (!d.fare) return null;
  const { pickup, dropoff, mess } = d.fare;
  return computePetTaxiFare({
    pickup: pickup && { ...pickup, time: d.time },
    dropoff: dropoff && (pickup ? dropoff : { ...dropoff, time: d.time }),
    mess,
  });
}

const fareColumn = (fare: PetTaxiFare | null) =>
  fare ? (fare as unknown as Prisma.InputJsonValue) : Prisma.DbNull;

async function createPetTaxiReminderImpl(input: unknown): Promise<PetTaxiSaveResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "กรุณาเข้าสู่ระบบใหม่" };
  const parsed = reminderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (!blankToNull(d.customerId) && !blankToNull(d.petId) && normalizePetIds(d.petIds, null).length === 0) {
    return { ok: false, error: "กรุณาเลือกลูกค้า" };
  }
  if (normalizePetIds(d.petIds, d.petId).length === 0) return { ok: false, error: "กรุณาเลือกสัตว์เลี้ยง" };
  const resolved = await resolveLinks(d);
  if (!resolved.ok) return resolved;
  if (d.date < todayThaiStr()) return { ok: false, error: "ไม่สามารถจองคิวย้อนหลังได้ กรุณาเลือกวันนี้หรือวันถัดไป" };

  const staff = await prisma.user.findUnique({
    where: { id: user.id },
    select: { name: true, email: true, username: true },
  });
  const createdByName =
    staff?.name?.trim() || user.name?.trim() || staff?.email || user.email || staff?.username || null;

  const write = await requireWriteBranch();
  if (!write.ok) return write;

  const fare = resolveFare(d);
  const account = fare ? await petTaxiPromptPayAccount(write.branchId) : null;
  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.petTaxiReminder.create({
      data: {
        scheduledAt: buildSlotDate(d.date, d.time),
        ...resolved.data,
        branchId: write.branchId,
        createdById: user.id,
        createdByName,
        fare: fareColumn(fare),
      },
    });
    // มีค่าใช้จ่าย = ออก QR ให้ลูกค้าชำระทันทีพร้อมการจอง
    if (fare) await syncPetTaxiPayment(tx, created.id, fare.total, account);
    return created;
  });
  revalidate();
  return { ok: true, id: row.id, message: "บันทึกการจอง Pet Taxi แล้ว", reminder: await loadSaved(row.id) };
}

async function updatePetTaxiReminderImpl(id: string, input: unknown): Promise<PetTaxiSaveResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "กรุณาเข้าสู่ระบบใหม่" };
  const parsed = reminderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  const existing = await prisma.petTaxiReminder.findUnique({
    where: { id },
    select: {
      id: true,
      customerId: true,
      petId: true,
      petIds: true,
      customerName: true,
      petName: true,
      scheduledAt: true,
      branchId: true,
    },
  });
  if (!existing) return { ok: false, error: "ไม่พบนัดเรียกรถนี้" };
  if (!canMutateBranchRecord(user, existing.branchId)) {
    return { ok: false, error: "ไม่มีสิทธิ์แก้ไขออเดอร์ของสาขาอื่น" };
  }
  // นัดของวันที่ผ่านมาแล้วแก้ไขไม่ได้ (ปรับสถานะเรียกรถแล้วได้ผ่าน togglePetTaxiReminderDone)
  if (toThaiDateStr(existing.scheduledAt) < todayThaiStr()) {
    return { ok: false, error: "ไม่สามารถแก้ไขการจองของวันที่ผ่านมาแล้วได้" };
  }
  // ย้ายนัดไปวันที่ผ่านมาแล้วไม่ได้
  if (d.date < todayThaiStr()) {
    return { ok: false, error: "ไม่สามารถจองคิวย้อนหลังได้ กรุณาเลือกวันนี้หรือวันถัดไป" };
  }
  // นัดที่ผูกลูกค้าในระบบต้องมีสัตว์เลี้ยงอย่างน้อย 1 ตัว (เหมือนตอนสร้าง)
  const legacy = !blankToNull(d.customerId) && !existing.customerId;
  if (!legacy && normalizePetIds(d.petIds, d.petId).length === 0) {
    return { ok: false, error: "กรุณาเลือกสัตว์เลี้ยง" };
  }
  const resolved = await resolveLinks(d, existing);
  if (!resolved.ok) return resolved;
  // ผู้บันทึกเดิม (createdBy) ไม่เปลี่ยนเมื่อแก้ไข
  const data = { scheduledAt: buildSlotDate(d.date, d.time), ...resolved.data };
  if (d.fare === undefined) {
    await prisma.petTaxiReminder.update({ where: { id }, data });
  } else {
    const fare = resolveFare(d);
    const account = await petTaxiPromptPayAccount(existing.branchId);
    try {
      await prisma.$transaction(async (tx) => {
        await tx.petTaxiReminder.update({ where: { id }, data: { ...data, fare: fareColumn(fare) } });
        await syncPetTaxiPayment(tx, id, fare?.total ?? 0, account);
      });
    } catch (e) {
      if (e instanceof PetTaxiSlipPendingError) {
        return { ok: false, error: "ลูกค้าแนบสลิปมาแล้ว กรุณายืนยันหรือปฏิเสธสลิปก่อนแก้ค่าใช้จ่าย" };
      }
      throw e;
    }
  }
  revalidate();
  return { ok: true, id, message: "บันทึกการจอง Pet Taxi แล้ว", reminder: await loadSaved(id) };
}

async function togglePetTaxiReminderDoneImpl(id: string, done: boolean): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "กรุณาเข้าสู่ระบบใหม่" };
  const existing = await prisma.petTaxiReminder.findUnique({ where: { id }, select: { id: true, branchId: true } });
  if (!existing) return { ok: false, error: "ไม่พบนัดเรียกรถนี้" };
  if (!canMutateBranchRecord(user, existing.branchId)) {
    return { ok: false, error: "ไม่มีสิทธิ์แก้ไขออเดอร์ของสาขาอื่น" };
  }
  await prisma.petTaxiReminder.update({ where: { id }, data: { done: Boolean(done) } });
  revalidate();
  return { ok: true, id };
}

async function deletePetTaxiReminderImpl(id: string): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "กรุณาเข้าสู่ระบบใหม่" };
  const existing = await prisma.petTaxiReminder.findUnique({ where: { id }, select: { id: true, branchId: true } });
  if (!existing) return { ok: false, error: "ไม่พบนัดเรียกรถนี้" };
  if (!canMutateBranchRecord(user, existing.branchId)) {
    return { ok: false, error: "ไม่มีสิทธิ์แก้ไขออเดอร์ของสาขาอื่น" };
  }
  await prisma.petTaxiReminder.delete({ where: { id } });
  revalidate();
  return { ok: true, id, message: "ยกเลิกการจอง Pet Taxi แล้ว" };
}

export async function createPetTaxiReminder(input: PetTaxiReminderInput): Promise<PetTaxiSaveResult> {
  return localizeActionResult(await createPetTaxiReminderImpl(input));
}

export async function updatePetTaxiReminder(id: string, input: PetTaxiReminderInput): Promise<PetTaxiSaveResult> {
  return localizeActionResult(await updatePetTaxiReminderImpl(id, input));
}

export async function togglePetTaxiReminderDone(id: string, done: boolean): Promise<ActionResult> {
  return localizeActionResult(await togglePetTaxiReminderDoneImpl(id, done));
}

export async function deletePetTaxiReminder(id: string): Promise<ActionResult> {
  return localizeActionResult(await deletePetTaxiReminderImpl(id));
}
