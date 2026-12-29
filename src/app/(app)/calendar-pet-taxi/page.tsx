import { prisma } from "@/lib/prisma";
import { toThaiDateStr, todayThaiStr, thaiDayRange } from "@/lib/slots";
import { rangeLabel, resolveRange, yearOptions } from "@/lib/calendar-range";
import { getLocale } from "@/i18n/get-locale";
import { requireUser } from "@/lib/auth-helpers";
import { branchWhere, getBranchScope, requestedBranchParam } from "@/lib/branch";
import { BranchPageFilter } from "@/components/branch-page-filter";
import { PetTaxiBoard, type PetTaxiHoliday } from "@/components/pet-taxi-board";
import { loadPetTaxiCustomers, loadPetTaxiReminders } from "@/lib/pet-taxi-data";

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

  const [reminders, customers, holidayRows, yearRows] = await Promise.all([
    loadPetTaxiReminders({
      where: { ...branchWhere(scope), scheduledAt: { gte: rangeStart, lt: rangeEnd } },
      orderBy: [{ scheduledAt: "asc" }, { createdAt: "asc" }],
    }),
    loadPetTaxiCustomers(),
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
