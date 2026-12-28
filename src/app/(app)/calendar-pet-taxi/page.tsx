import { prisma } from "@/lib/prisma";
import { toThaiDateStr, toThaiTimeStr, todayThaiStr, isValidDateStr, addDaysThai } from "@/lib/slots";
import { requireUser } from "@/lib/auth-helpers";
import { branchWhere, getBranchScope, requestedBranchParam } from "@/lib/branch";
import { BranchPageFilter } from "@/components/branch-page-filter";
import {
  PetTaxiBoard,
  type PetTaxiCustomerOption,
  type PetTaxiHoliday,
  type PetTaxiReminderItem,
} from "@/components/pet-taxi-board";

/**
 * ปฏิทิน Pet Taxi — จองคิวบริการรับ-ส่งสัตว์เลี้ยง (เป็นแค่การเตือนนัด ไม่มีออเดอร์/การเงิน)
 * ปฏิทินรายเดือน/รายสัปดาห์ด้านซ้าย · ช่วงเวลาของวันที่เลือกด้านขวา · popup จอง และ popup รายละเอียดน้อง
 */
export default async function CalendarPetTaxiPage(props: PageProps<"/calendar-pet-taxi">) {
  await requireUser();
  const sp = await props.searchParams;
  const scope = await getBranchScope(requestedBranchParam(sp));
  const today = todayThaiStr();
  const selectedDate = typeof sp.date === "string" && isValidDateStr(sp.date) ? sp.date : today;
  const monthStr =
    typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : selectedDate.slice(0, 7);
  const view: "month" | "week" = sp.view === "week" ? "week" : "month";

  // โหลดช่วงที่ครอบคลุมตารางเดือน (รวมวันของเดือนก่อน/ถัดไป) + สัปดาห์ของวันที่เลือก + วันที่เลือก
  const [y, m] = monthStr.split("-").map(Number);
  const firstOfMonth = `${monthStr}-01`;
  const leading = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const gridStart = addDaysThai(firstOfMonth, -leading);
  const gridEnd = addDaysThai(gridStart, Math.ceil((leading + daysInMonth) / 7) * 7);
  const weekStart = addDaysThai(selectedDate, -new Date(`${selectedDate}T00:00:00Z`).getUTCDay());
  const weekEnd = addDaysThai(weekStart, 7);
  const selEnd = addDaysThai(selectedDate, 1);
  const rangeStartStr = [gridStart, weekStart, selectedDate].sort()[0];
  const rangeEndStr = [gridEnd, weekEnd, selEnd].sort()[2];
  const rangeStart = new Date(`${rangeStartStr}T00:00:00+07:00`);
  const rangeEnd = new Date(`${rangeEndStr}T00:00:00+07:00`);

  const [rows, customerRows, holidayRows] = await Promise.all([
    prisma.petTaxiReminder.findMany({
      where: { ...branchWhere(scope), scheduledAt: { gte: rangeStart, lt: rangeEnd } },
      orderBy: [{ scheduledAt: "asc" }, { createdAt: "asc" }],
      include: {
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
      },
    }),
    prisma.customer.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        nickname: true,
        phone: true,
        address: true,
        pets: {
          orderBy: { name: "asc" },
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
      },
    }),
    prisma.holiday.findMany({
      where: { ...branchWhere(scope), date: { gte: rangeStart, lt: rangeEnd } },
      select: { date: true, title: true },
    }),
  ]);

  // สัตว์เลี้ยงทั้งหมดของแต่ละนัด (petIds) — แถวเก่าที่ยังไม่มี petIds ใช้ petId ตัวเดียว
  const rowPetIds = (r: (typeof rows)[number]) =>
    r.petIds.length > 0 ? [...new Set(r.petIds)] : r.petId ? [r.petId] : [];
  const allPetIds = [...new Set(rows.flatMap(rowPetIds))];
  const petRows =
    allPetIds.length > 0
      ? await prisma.pet.findMany({
          where: { id: { in: allPetIds } },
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
        })
      : [];
  const petById = new Map(petRows.map((x) => [x.id, x]));

  const toPet = (p: (typeof customerRows)[number]["pets"][number]) => ({
    id: p.id,
    name: p.name,
    species: p.species,
    breed: p.breed,
    gender: p.gender,
    birthDate: p.birthDate ? p.birthDate.toISOString().slice(0, 10) : null,
    photoUrl: p.photoUrls[0] ?? p.photoUrl ?? null,
  });

  const reminders: PetTaxiReminderItem[] = rows.map((r) => ({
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
      .filter((x): x is (typeof petRows)[number] => Boolean(x))
      .map(toPet),
  }));

  const customers: PetTaxiCustomerOption[] = customerRows.map((c) => ({
    id: c.id,
    name: c.name,
    nickname: c.nickname,
    phone: c.phone,
    address: c.address,
    pets: c.pets.map(toPet),
  }));

  const holidays: PetTaxiHoliday[] = holidayRows.map((h) => ({ date: toThaiDateStr(h.date), title: h.title }));

  return (
    <>
    <BranchPageFilter scope={scope} />
    <PetTaxiBoard
      monthStr={monthStr}
      selectedDate={selectedDate}
      today={today}
      view={view}
      reminders={reminders}
      customers={customers}
      holidays={holidays}
    />
    </>
  );
}
