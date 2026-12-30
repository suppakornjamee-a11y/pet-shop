import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { parsePetTaxiFare, petTaxiPaymentInfo } from "@/lib/pet-taxi-fare";
import { toThaiDateStr, toThaiTimeStr } from "@/lib/slots";
import type { PetTaxiCustomerOption, PetTaxiPetInfo, PetTaxiReminderItem } from "@/components/pet-taxi-board";

/** ข้อมูลคิว Pet Taxi สำหรับหน้าปฏิทิน (/calendar-pet-taxi) และหน้าประวัติ (/orders/pet-taxi) */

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

type PetRow = Omit<PetTaxiPetInfo, "birthDate"> & { birthDate: Date | null; photoUrls: string[] };

const toPet = (p: PetRow): PetTaxiPetInfo => ({
  id: p.id,
  name: p.name,
  species: p.species,
  breed: p.breed,
  gender: p.gender,
  birthDate: p.birthDate ? p.birthDate.toISOString().slice(0, 10) : null,
  photoUrl: p.photoUrls[0] ?? p.photoUrl ?? null,
});

/** สัตว์เลี้ยงทั้งหมดของนัด (petIds) — แถวเก่าที่ยังไม่มี petIds ใช้ petId ตัวเดียว */
const rowPetIds = (r: { petIds: string[]; petId: string | null }) =>
  r.petIds.length > 0 ? [...new Set(r.petIds)] : r.petId ? [r.petId] : [];

export async function loadPetTaxiReminders(args: {
  where: Prisma.PetTaxiReminderWhereInput;
  orderBy: Prisma.PetTaxiReminderOrderByWithRelationInput[];
  take?: number;
}): Promise<PetTaxiReminderItem[]> {
  const rows = await prisma.petTaxiReminder.findMany({
    ...args,
    include: {
      pet: { select: petSelect },
      createdBy: { select: { name: true } },
      customer: { select: { nickname: true } },
      payments: { orderBy: { createdAt: "asc" }, select: { status: true, amount: true } },
    },
  });
  const petIds = [...new Set(rows.flatMap(rowPetIds))];
  const pets =
    petIds.length > 0 ? await prisma.pet.findMany({ where: { id: { in: petIds } }, select: petSelect }) : [];
  const petById = new Map(pets.map((x) => [x.id, toPet(x)]));

  return rows.map((r) => {
    const fare = parsePetTaxiFare(r.fare);
    return {
    id: r.id,
    date: toThaiDateStr(r.scheduledAt),
    time: toThaiTimeStr(r.scheduledAt),
    customerId: r.customerId,
    petId: r.petId,
    petIds: rowPetIds(r),
    customerName: r.customerName,
    customerNickname: r.customer?.nickname ?? null,
    petName: r.petName,
    phone: r.phone,
    pickupLocation: r.pickupLocation,
    note: r.note,
    done: r.done,
    createdByName: r.createdByName ?? r.createdBy?.name ?? null,
    pet: r.pet ? toPet(r.pet) : null,
    pets: rowPetIds(r)
      .map((id) => petById.get(id))
      .filter((x): x is PetTaxiPetInfo => Boolean(x)),
    fare,
    payment: petTaxiPaymentInfo(fare?.total ?? 0, r.payments),
    };
  });
}

/** ลูกค้าพร้อมสัตว์เลี้ยง สำหรับเลือกในฟอร์มจอง/แก้ไขคิว */
export async function loadPetTaxiCustomers(): Promise<PetTaxiCustomerOption[]> {
  const rows = await prisma.customer.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      nickname: true,
      phone: true,
      address: true,
      pets: { orderBy: { name: "asc" }, select: petSelect },
    },
  });
  return rows.map((c) => ({ ...c, pets: c.pets.map(toPet) }));
}
