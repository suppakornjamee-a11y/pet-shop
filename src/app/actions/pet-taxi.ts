"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-helpers";
import { canMutateBranchRecord, requireWriteBranch } from "@/lib/branch";
import { localizeActionResult } from "@/lib/server-messages";
import { buildSlotDate, isValidDateStr, isValidTimeStr, toThaiDateStr, todayThaiStr, toThaiTimeStr } from "@/lib/slots";
import type { ActionResult } from "./customers";

/**
 * นัดคิวเรียกรถ Pet Taxi — เป็นแค่การเตือนนัด ไม่มีออเดอร์/การเงิน
 * ทุกคนที่ล็อกอินและเปิดปฏิทินได้ (รวมช่าง) จัดการนัดได้
 */

/** ช่วงเวลาจอง Pet Taxi (ชั่วโมงละคิว) — 12:00-13:00 เป็นช่วงพัก */

const reminderSchema = z.object({
  date: z.string().refine(isValidDateStr, "กรุณาเลือกวันที่"),
  time: z.string().refine(isValidTimeStr, "กรุณาเลือกเวลา"),
  customerId: z.string().trim().optional().nullable(),
  petId: z.string().trim().optional().nullable(),
  customerName: z.string().trim().max(200, "ชื่อลูกค้ายาวเกินไป").optional().nullable(),
  petName: z.string().trim().max(200).optional().nullable(),
  phone: z.string().trim().max(50).optional().nullable(),
  pickupLocation: z.string().trim().max(500).optional().nullable(),
  note: z.string().trim().max(2000).optional().nullable(),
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
  petId: string | null;
  customerName: string;
  /** นามสกุลลูกค้า (เก็บใน Customer.nickname) — ใช้แสดงชื่อเต็มพร้อมนามสกุล */
  customerNickname: string | null;
  petName: string | null;
  phone: string | null;
  pickupLocation: string | null;
  note: string | null;
  done: boolean;
  createdByName: string | null;
  pet: PetTaxiSavedPet | null;
};

export type PetTaxiSaveResult =
  | { ok: true; id: string; message?: string; reminder: PetTaxiSavedReminder }
  | { ok: false; error: string; code?: string };

const blankToNull = (v: string | null | undefined) => {
  const t = (v ?? "").trim();
  return t ? t : null;
};

function revalidate() {
  revalidatePath("/calendar-pet-taxi");
}

type Resolved = {
  customerId: string | null;
  petId: string | null;
  customerName: string;
  petName: string | null;
  phone: string | null;
  pickupLocation: string | null;
  note: string | null;
};

/** ตรวจลูกค้า/สัตว์เลี้ยงที่เลือก แล้วทำ snapshot ชื่อ/เบอร์ไว้ในแถว */
async function resolveLinks(
  d: z.output<typeof reminderSchema>,
  fallback?: { customerId: string | null; petId: string | null; customerName: string; petName: string | null }
): Promise<{ ok: true; data: Resolved } | { ok: false; error: string }> {
  let customerId = blankToNull(d.customerId);
  let petId = blankToNull(d.petId);
  let customerName = blankToNull(d.customerName);
  let petName = blankToNull(d.petName);
  let phone = blankToNull(d.phone);

  if (petId) {
    const pet = await prisma.pet.findUnique({
      where: { id: petId },
      select: { id: true, name: true, customerId: true, customer: { select: { name: true, phone: true } } },
    });
    if (!pet) return { ok: false, error: "ไม่พบสัตว์เลี้ยงที่เลือก" };
    if (customerId && pet.customerId !== customerId) return { ok: false, error: "สัตว์เลี้ยงนี้ไม่ใช่ของลูกค้าที่เลือก" };
    customerId = pet.customerId;
    petName = pet.name;
    customerName = pet.customer.name;
    phone = phone ?? pet.customer.phone;
  } else if (customerId) {
    const c = await prisma.customer.findUnique({ where: { id: customerId }, select: { name: true, phone: true } });
    if (!c) return { ok: false, error: "ไม่พบลูกค้าที่เลือก" };
    customerName = c.name;
    phone = phone ?? c.phone;
  } else if (fallback) {
    // แก้ไขนัดเก่าที่ไม่ได้ผูกลูกค้าในระบบ — คงข้อมูลเดิมไว้
    customerId = fallback.customerId;
    petId = fallback.petId;
    customerName = customerName ?? fallback.customerName;
    petName = petName ?? fallback.petName;
  }

  if (!customerName) return { ok: false, error: "กรุณาเลือกลูกค้า" };
  return {
    ok: true,
    data: {
      customerId,
      petId,
      customerName,
      petName,
      phone,
      pickupLocation: blankToNull(d.pickupLocation),
      note: blankToNull(d.note),
    },
  };
}

const savedInclude = {
  pet: {
    select: {
      id: true,
      name: true,
      species: true,
      breed: true,
      gender: true,
      birthDate: true,
      photoUrl: true,
      photoUrls: true,
    },
  },
  createdBy: { select: { name: true } },
  customer: { select: { nickname: true } },
} as const;

async function loadSaved(id: string): Promise<PetTaxiSavedReminder> {
  const r = await prisma.petTaxiReminder.findUniqueOrThrow({ where: { id }, include: savedInclude });
  return {
    id: r.id,
    date: toThaiDateStr(r.scheduledAt),
    time: toThaiTimeStr(r.scheduledAt),
    customerId: r.customerId,
    petId: r.petId,
    customerName: r.customerName,
    customerNickname: r.customer?.nickname ?? null,
    petName: r.petName,
    phone: r.phone,
    pickupLocation: r.pickupLocation,
    note: r.note,
    done: r.done,
    createdByName: r.createdByName ?? r.createdBy?.name ?? null,
    pet: r.pet
      ? {
          id: r.pet.id,
          name: r.pet.name,
          species: r.pet.species,
          breed: r.pet.breed,
          gender: r.pet.gender,
          birthDate: r.pet.birthDate ? r.pet.birthDate.toISOString().slice(0, 10) : null,
          photoUrl: r.pet.photoUrls[0] ?? r.pet.photoUrl ?? null,
        }
      : null,
  };
}

async function createPetTaxiReminderImpl(input: unknown): Promise<PetTaxiSaveResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "กรุณาเข้าสู่ระบบใหม่" };
  const parsed = reminderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (!blankToNull(d.customerId) && !blankToNull(d.petId)) return { ok: false, error: "กรุณาเลือกลูกค้า" };
  if (!blankToNull(d.petId)) return { ok: false, error: "กรุณาเลือกสัตว์เลี้ยง" };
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

  const row = await prisma.petTaxiReminder.create({
    data: {
      scheduledAt: buildSlotDate(d.date, d.time),
      ...resolved.data,
      branchId: write.branchId,
      createdById: user.id,
      createdByName,
    },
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
    select: { id: true, customerId: true, petId: true, customerName: true, petName: true, scheduledAt: true, branchId: true },
  });
  if (!existing) return { ok: false, error: "ไม่พบนัดเรียกรถนี้" };
  if (!canMutateBranchRecord(user, existing.branchId)) {
    return { ok: false, error: "ไม่มีสิทธิ์แก้ไขออเดอร์ของสาขาอื่น" };
  }
  // ย้ายนัดไปวันที่ผ่านมาแล้วไม่ได้ (แก้ไขนัดเก่าโดยคงวันเดิมไว้ได้)
  if (d.date < todayThaiStr() && d.date !== toThaiDateStr(existing.scheduledAt)) {
    return { ok: false, error: "ไม่สามารถจองคิวย้อนหลังได้ กรุณาเลือกวันนี้หรือวันถัดไป" };
  }
  const resolved = await resolveLinks(d, existing);
  if (!resolved.ok) return resolved;
  // ผู้บันทึกเดิม (createdBy) ไม่เปลี่ยนเมื่อแก้ไข
  await prisma.petTaxiReminder.update({
    where: { id },
    data: { scheduledAt: buildSlotDate(d.date, d.time), ...resolved.data },
  });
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
