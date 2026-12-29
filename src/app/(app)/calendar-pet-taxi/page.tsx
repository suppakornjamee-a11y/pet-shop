import { prisma } from "@/lib/prisma";
import { toThaiDateStr, toThaiTimeStr, todayThaiStr, thaiDayRange } from "@/lib/slots";
import { rangeLabel, resolveRange, yearOptions } from "@/lib/calendar-range";
import { getLocale } from "@/i18n/get-locale";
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
 * หน้าตาแบบหน้าจองที่พัก: ตารางช่วงเวลา × วันที่ (14 วัน / ทั้งเดือน) · popup จอง และ popup รายละเอียดน้อง
 */
export default async function CalendarPetTaxiPage(props: PageProps<"/calendar-pet-taxi">) {
  await requireUser();
  const sp = await props.searchParams;
  const scope = await getBranchScope(requestedBranchParam(sp));
  const locale = await getLocale();
  const today = todayThaiStr();
  // ?view=week / ?date= / ?month= ของลิงก์เดิมยังใช้ได้ (week → 14 วัน)
  const { view, start, dateRange, prevStart, nextStart, year, month } = resolveRange(sp, today);
  const rangeStart = thaiDayRange(dateRange[0]).start;
  const rangeEnd = thaiDayRange(dateRange[dateRange.length - 1]).end;

  const [rows, customerRows, holidayRows, yearRows] = await Promise.all([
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
    // เดือนที่มีนัดในปีที่เลือก (จุดใต้ชื่อเดือนในแถบเดือน)
    prisma.petTaxiReminder.findMany({
      where: {
        ...branchWhere(scope),
        scheduledAt: { gte: thaiDayRange(`${year}-01-01`).start, lt: thaiDayRange(`${year + 1}-01-01`).start },
      },
      select: { scheduledAt: true },
    }),
  ]);
  const monthsWithBookings = [...new Set(yearRows.map((r) => Number(toThaiDateStr(r.scheduledAt).slice(5, 7))))].sort(
    (a, b) => a - b
  );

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
      today={today}
      view={view}
      start={start}
      dateRange={dateRange}
      prevStart={prevStart}
      nextStart={nextStart}
      year={year}
      month={month}
      yearOptions={yearOptions(today, year)}
      monthsWithBookings={monthsWithBookings}
      rangeLabel={rangeLabel(dateRange, locale)}
      reminders={reminders}
      customers={customers}
      holidays={holidays}
    />
    </>
  );
}
