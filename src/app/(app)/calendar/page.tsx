import Link from "next/link";
import { PawPrint } from "lucide-react";
import { prisma } from "@/lib/prisma";
import {
  toThaiDateStr,
  todayThaiStr,
  thaiMonthRange,
  isValidDateStr,
} from "@/lib/slots";
import { isSlotHolding } from "@/lib/booking";
import { requireUser } from "@/lib/auth-helpers";
import { branchWhere, getBranchScope, requestedBranchParam } from "@/lib/branch";
import { BranchPageFilter } from "@/components/branch-page-filter";
import { cn } from "@/lib/utils";
import { ServiceHistoryTabs } from "@/components/service-history-tabs";
import { CalendarDateJumpPicker } from "@/components/calendar-date-jump-picker";
import { CalendarSlotPanel } from "@/components/calendar-slot-panel";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";

export default async function CalendarPage(props: PageProps<"/calendar">) {
  await requireUser();
  const sp = await props.searchParams;
  const scope = await getBranchScope(requestedBranchParam(sp));
  const locale = await getLocale();
  const t = getDictionary(locale);
  const WEEKDAYS = t.common.weekdaysShort;
  const today = todayThaiStr();
  const monthStr =
    typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month)
      ? sp.month
      : today.slice(0, 7);
  const selectedDate =
    typeof sp.date === "string" && isValidDateStr(sp.date) ? sp.date : today;
  const customerId = typeof sp.customerId === "string" ? sp.customerId : undefined;
  const cq = customerId ? `&customerId=${customerId}` : "";

  const [y, m] = monthStr.split("-").map(Number);

  // จองในเดือนนี้ — เก็บเฉพาะที่ยัง "กันคิว" อยู่ (จ่ายแล้ว หรือรอชำระยังไม่หมดอายุ)
  // ดึงเท่าที่ isSlotHolding ต้องใช้ + วันนัด เพราะหน้านี้ใช้แค่ "นับจำนวนคิวต่อวัน" อย่างเดียว
  const rawBookings = await prisma.order.findMany({
    // เฉพาะพูลคิวอาบน้ำ (queueType null = ออเดอร์เก่าก่อนแยกพูล) — เดิมนับคิวบริการอื่นๆ ปนมาด้วย
    where: {
      ...branchWhere(scope),
      appointmentAt: { gte: thaiMonthRange(monthStr).start, lt: thaiMonthRange(monthStr).end },
      OR: [{ queueType: "BATH" }, { queueType: null }],
    },
    select: {
      appointmentAt: true,
      status: true,
      queueHoldExpiresAt: true,
      payments: { select: { status: true, expiresAt: true } },
    },
  });
  const bookings = rawBookings.filter((b) => isSlotHolding(b));

  const countByDay = new Map<string, number>();
  for (const b of bookings) {
    if (!b.appointmentAt) continue;
    const d = toThaiDateStr(b.appointmentAt);
    countByDay.set(d, (countByDay.get(d) ?? 0) + 1);
  }

  // grid ของเดือน (คำนวณแบบไม่ผูก timezone)
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const leadingBlank = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();


  const cells: (number | null)[] = [
    ...Array(leadingBlank).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <BranchPageFilter scope={scope} />
      <div><ServiceHistoryTabs kind="BATH" active="booking" /></div>

      {/* ตัวเลือกวันที่ชิดขวาเหนือการ์ดปฏิทิน */}
      <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-[1fr_380px]">
        <div className="flex justify-end">
          <CalendarDateJumpPicker value={selectedDate} basePath="/calendar" customerId={customerId} />
        </div>
        <div className="hidden lg:block" />
      </div>
      {/* ปฏิทินซ้าย · ช่วงเวลาของวันที่เลือกขวา (จอแคบเรียงบนล่าง) */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1fr_380px]">
        <div className="relative overflow-hidden rounded-3xl border border-[#F5DCE6] bg-white p-5 shadow-sm sm:p-6 dark:border-border dark:bg-card">
          <PawPrint
            aria-hidden
            className="pointer-events-none absolute -right-2 bottom-8 h-20 w-20 text-[#FBE3EC] dark:text-primary/10"
          />
          <div className="relative grid grid-cols-7 gap-y-2 text-center">
            {WEEKDAYS.map((w) => (
              <div key={w} className="pb-3 text-sm font-semibold text-foreground/80">
                {w}
              </div>
            ))}
            {cells.map((day, i) => {
              if (day === null) return <div key={`b${i}`} />;
              const dateStr = `${monthStr}-${String(day).padStart(2, "0")}`;
              const count = countByDay.get(dateStr) ?? 0;
              const isSelected = dateStr === selectedDate;
              const isToday = dateStr === today;
              const isPastDay = dateStr < today;

              return (
                <div key={dateStr} className="flex justify-center py-1">
                  <Link
                    href={`/calendar?month=${monthStr}&date=${dateStr}${cq}`}
                    title={count > 0 ? t.calendar.queueCountBadge(count) : undefined}
                    className={cn(
                      "flex h-14 w-14 flex-col items-center justify-center rounded-2xl text-base font-medium transition-colors sm:h-16 sm:w-16",
                      isSelected
                        ? "bg-[#E0457B] font-bold text-white shadow-md shadow-[#E0457B]/25"
                        : "hover:bg-[#FDE7EF] dark:hover:bg-muted",
                      !isSelected && isPastDay && "text-muted-foreground/40",
                      !isSelected && isToday && "ring-1 ring-[#E0457B]/40"
                    )}
                  >
                    <span className={cn(isToday && !isSelected && "font-bold text-[#E0457B]")}>{day}</span>
                    {count > 0 && (
                      <span
                        className={cn(
                          "mt-1 h-1.5 w-1.5 rounded-full",
                          isSelected ? "bg-white" : "bg-[#E0457B]"
                        )}
                      />
                    )}
                  </Link>
                </div>
              );
            })}
          </div>
          {/* คำอธิบายสัญลักษณ์ */}
          <div className="relative mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#E0457B]" />
              {t.calendar.hasBooking}
            </span>
          </div>
        </div>

        <CalendarSlotPanel dateStr={selectedDate} queueType="BATH" customerId={customerId} />
      </div>
    </div>
  );
}
