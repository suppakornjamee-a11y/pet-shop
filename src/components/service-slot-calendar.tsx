import Link from "next/link";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { isSlotHolding } from "@/lib/booking";
import { calendarOrderStatusColor } from "@/lib/labels";
import { SLOT_CAPACITY, TIME_SLOTS, isPastSlot, thaiDayRange, toThaiDateStr, toThaiTimeStr, todayThaiStr } from "@/lib/slots";
import { rangeLabel, resolveRange, yearOptions } from "@/lib/calendar-range";
import { branchWhere, getBranchScope, requestedBranchParam, withBranchQuery } from "@/lib/branch";
import { cn } from "@/lib/utils";
import { BranchPageFilter } from "@/components/branch-page-filter";
import { ServiceHistoryTabs } from "@/components/service-history-tabs";
import { CalendarRangeToolbar, OrderStatusLegend } from "@/components/calendar-range-toolbar";
import { SlotGridTable, slotAddClass, slotChipClass, type SlotGridDay } from "@/components/slot-grid-table";
import { SpeciesIcon } from "@/components/species-icon";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";

/**
 * หน้าจองอาบน้ำ (/calendar) และจองบริการอื่นๆ (/calendar-other) — หน้าตาเหมือนหน้าจองที่พัก
 * แต่แถวเป็นช่วงเวลา (TIME_SLOTS) แทนห้อง: แต่ละช่องแสดงคิวที่ยังกันที่อยู่ (isSlotHolding ตัวเดียวกับตอนเช็คว่าจองได้ไหม)
 * และปุ่ม + ไปหน้าเปิดออเดอร์พร้อมวัน+เวลา เมื่อช่วงนั้นยังไม่เต็ม SLOT_CAPACITY และยังไม่ผ่านไป
 * ออเดอร์เก่าที่ queueType เป็น null นับเป็นพูลอาบน้ำ ส่วนเวลาที่ไม่อยู่ในช่วงสำเร็จรูป (เช่นลูกค้าจองเอง 10:30)
 * ต่อแถวเพิ่มตามเวลาจริง ไม่ให้คิวหายไปจากตาราง
 */
export async function ServiceSlotCalendar({
  queueType,
  searchParams: sp,
}: {
  queueType: "BATH" | "OTHER";
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const scope = await getBranchScope(requestedBranchParam(sp));
  const locale = await getLocale();
  const t = getDictionary(locale);
  const today = todayThaiStr();
  const { view, start, dateRange, prevStart, nextStart, year, month } = resolveRange(sp, today);
  const customerId = typeof sp.customerId === "string" ? sp.customerId : undefined;
  const basePath = queueType === "BATH" ? "/calendar" : "/calendar-other";
  const extraQuery = customerId ? `&customerId=${encodeURIComponent(customerId)}` : "";

  const queueWhere =
    queueType === "BATH" ? { OR: [{ queueType: "BATH" as const }, { queueType: null }] } : { queueType };
  const holdSelect = {
    appointmentAt: true,
    status: true,
    queueHoldExpiresAt: true,
    payments: { select: { status: true, expiresAt: true } },
  } as const;

  const [rows, yearRows] = await Promise.all([
    prisma.order.findMany({
      where: {
        ...branchWhere(scope),
        appointmentAt: { gte: thaiDayRange(dateRange[0]).start, lt: thaiDayRange(dateRange[dateRange.length - 1]).end },
        ...queueWhere,
      },
      select: {
        ...holdSelect,
        id: true,
        customer: { select: { name: true } },
        pet: { select: { name: true, species: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    // เดือนที่มีคิวในปีที่เลือก (จุดใต้ชื่อเดือนในแถบเดือน)
    prisma.order.findMany({
      where: {
        ...branchWhere(scope),
        appointmentAt: { gte: thaiDayRange(`${year}-01-01`).start, lt: thaiDayRange(`${year + 1}-01-01`).start },
        ...queueWhere,
      },
      select: holdSelect,
    }),
  ]);

  const monthsWithBookings = [
    ...new Set(
      yearRows.filter((o) => o.appointmentAt && isSlotHolding(o)).map((o) => Number(toThaiDateStr(o.appointmentAt!).slice(5, 7)))
    ),
  ].sort((a, b) => a - b);

  // คิวที่ยังกันที่อยู่ จัดกลุ่มตาม วัน|เวลา
  const bookings = rows.filter((o) => o.appointmentAt && isSlotHolding(o));
  const byCell = new Map<string, typeof bookings>();
  const species = new Map<string, { dog: number; cat: number }>();
  const offPresetTimes = new Set<string>();
  for (const b of bookings) {
    const date = toThaiDateStr(b.appointmentAt!);
    const time = toThaiTimeStr(b.appointmentAt!);
    const key = `${date}|${time}`;
    byCell.set(key, [...(byCell.get(key) ?? []), b]);
    if (!(TIME_SLOTS as readonly string[]).includes(time)) offPresetTimes.add(time);
    const c = species.get(date) ?? { dog: 0, cat: 0 };
    if (b.pet?.species === "DOG") c.dog++;
    if (b.pet?.species === "CAT") c.cat++;
    species.set(date, c);
  }
  const times = [...new Set<string>([...TIME_SLOTS, ...offPresetTimes])].sort();

  const days: SlotGridDay[] = dateRange.map((d) => {
    const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
    const c = species.get(d);
    return {
      dateStr: d,
      day: Number(d.slice(8, 10)),
      weekday: t.common.weekdaysShort[dow],
      isToday: d === today,
      isWeekend: dow === 0 || dow === 6,
      sub: c ? (
        <>
          {c.dog > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <SpeciesIcon species="DOG" className="h-2.5 w-2.5" /> {c.dog}
            </span>
          )}
          {c.cat > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <SpeciesIcon species="CAT" className="h-2.5 w-2.5" /> {c.cat}
            </span>
          )}
        </>
      ) : null,
    };
  });

  const newOrderHref = (date: string, time: string) =>
    withBranchQuery(
      `/orders/new?date=${date}&time=${encodeURIComponent(time)}${queueType !== "BATH" ? `&queueType=${queueType}` : ""}${extraQuery}`,
      scope.filterValue
    );

  return (
    <div className="relative mx-auto max-w-[1800px]">
      <BranchPageFilter scope={scope} />
      <CalendarRangeToolbar
        locale={locale}
        basePath={basePath}
        extraQuery={extraQuery}
        tabs={<ServiceHistoryTabs kind={queueType} active="booking" />}
        view={view}
        start={start}
        today={today}
        year={year}
        month={month}
        yearOptions={yearOptions(today, year)}
        monthsWithBookings={monthsWithBookings}
        prevStart={prevStart}
        nextStart={nextStart}
        rangeLabel={rangeLabel(dateRange, locale)}
      />

      <div className="mt-3 flex justify-end">
        <OrderStatusLegend locale={locale} />
      </div>

      <SlotGridTable
        timeHeader={t.calendar.slotsTitle}
        todayLabel={t.calendar.todayLabel}
        monthMode={view === "month"}
        days={days}
        rows={times.map((time) => ({ key: time, label: time }))}
        renderCell={(d, time) => {
          const list = byCell.get(`${d.dateStr}|${time}`) ?? [];
          const canAdd = list.length < SLOT_CAPACITY && !isPastSlot(d.dateStr, time);
          return (
            <>
              {list.map((b) => {
                const customer = b.customer?.name ?? t.common.walkInCustomer;
                return (
                  <Link
                    key={b.id}
                    href={`/orders/${b.id}`}
                    title={[customer, b.pet?.name, t.labels.orderStatus[b.status]].filter(Boolean).join(" · ")}
                    className={cn(slotChipClass, "h-auto min-h-7 flex-col gap-0 py-1", calendarOrderStatusColor[b.status])}
                  >
                    {/* ไอคอนหมา/แมวอยู่เหนือชื่อ ไม่ใช่ข้างหน้า ชื่อสัตว์จะได้มีที่แสดงเต็ม */}
                    {b.pet && <SpeciesIcon species={b.pet.species} className="h-3.5 w-3.5 shrink-0" />}
                    <span className="max-w-full truncate font-bold">{b.pet?.name ?? customer}</span>
                  </Link>
                );
              })}
              {canAdd && (
                <Link
                  href={newOrderHref(d.dateStr, time)}
                  aria-label={`${t.calendar.openOrder} ${d.dateStr} ${time}`}
                  className={slotAddClass}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Link>
              )}
            </>
          );
        }}
      />
    </div>
  );
}
