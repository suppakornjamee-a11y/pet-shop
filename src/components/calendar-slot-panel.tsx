import Link from "next/link";
import { CalendarDays, Clock } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth-helpers";
import { branchWhere, getBranchScope } from "@/lib/branch";
import { isSlotHolding } from "@/lib/booking";
import { getStatusBadgeInfo } from "@/lib/order-kind";
import { SLOT_CAPACITY, TIME_SLOTS, isPastSlot, thaiDayRange, toThaiTimeStr } from "@/lib/slots";
import { cn } from "@/lib/utils";
import { SpeciesIcon } from "@/components/species-icon";
import { OrderStatusBadges } from "@/components/order-status-badges";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";

/**
 * แผงช่วงเวลาของวันที่เลือก (ฝั่งขวาของหน้าปฏิทิน) — ทุกช่วงบอกว่ารับไปแล้วกี่ตัวจาก SLOT_CAPACITY
 * และใครจองอยู่บ้าง กดชื่อไปหน้ารายละเอียดออเดอร์
 *
 * ใช้ร่วมกันทั้งหน้าจองอาบน้ำและจองบริการอื่นๆ ต่างแค่พูลคิว — ออเดอร์เก่าที่ queueType เป็น null
 * นับเป็นพูลอาบน้ำ (ตรงกับ isSlotAvailable) ส่วนเวลาที่ไม่อยู่ในช่วงสำเร็จรูป (เช่นลูกค้าจองเอง 10:30)
 * ต่อแถวเพิ่มเข้าไปตามเวลาจริง ไม่ให้คิวหายไปจากหน้าจอ
 *
 * ป้ายสถานะ (ว่าง / จองแล้ว n/cap / เต็ม n/cap) อยู่ติดกับเวลาทางซ้าย ส่วนปุ่ม + ทางขวาพาไป
 * /orders/new พร้อมวัน+เวลาของแถวนั้น (และพูลคิว/ลูกค้าเดิม) — ซ่อนปุ่ม + เมื่อช่วงนั้นเต็มหรือผ่านไปแล้ว
 * (แสดงให้ทุก role เหมือนปุ่ม เปิดออเดอร์ ด้านบน ซึ่งไม่ได้ซ่อนตาม role)
 */
export async function CalendarSlotPanel({
  dateStr,
  queueType,
  customerId,
}: {
  dateStr: string;
  queueType: "BATH" | "OTHER";
  customerId?: string;
}) {
  const user = await requireUser();
  const locale = await getLocale();
  const t = getDictionary(locale);
  const { start, end } = thaiDayRange(dateStr);
  const scope = await getBranchScope();

  const rows = await prisma.order.findMany({
    where: {
      ...branchWhere(scope),
      appointmentAt: { gte: start, lt: end },
      ...(queueType === "BATH"
        ? { OR: [{ queueType: "BATH" as const }, { queueType: null }] }
        : { queueType }),
    },
    select: {
      id: true,
      appointmentAt: true,
      status: true,
      queueHoldExpiresAt: true,
      orderType: true,
      roomId: true,
      queueType: true,
      total: true,
      customer: { select: { name: true } },
      pet: { select: { name: true, species: true } },
      payments: { select: { status: true, amount: true, expiresAt: true } },
      extraCharges: { select: { amount: true } },
      activityLogs: {
        orderBy: { createdAt: "desc" },
        select: { action: true, createdById: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  // เอาเฉพาะคิวที่ยังกันที่อยู่จริง — ใช้ isSlotHolding ตัวเดียวกับตอนเช็คว่าจองได้ไหม ตัวเลขจึงตรงกันเสมอ
  const bookings = rows.filter((o) => isSlotHolding(o));
  const byTime = new Map<string, typeof bookings>();
  for (const b of bookings) {
    const time = toThaiTimeStr(b.appointmentAt!);
    byTime.set(time, [...(byTime.get(time) ?? []), b]);
  }
  const times = [...new Set<string>([...TIME_SLOTS, ...byTime.keys()])].sort();

  const newOrderHref = (time: string) =>
    `/orders/new?date=${dateStr}&time=${encodeURIComponent(time)}${
      queueType !== "BATH" ? "&queueType=" + queueType : ""
    }${customerId ? `&customerId=${encodeURIComponent(customerId)}` : ""}`;

  const intlLocale = locale === "th" ? "th-TH" : "en-US";
  const selectedLabel = new Intl.DateTimeFormat(intlLocale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${dateStr}T00:00:00Z`));

  return (
    <div className="space-y-3.5 rounded-3xl border border-[#F6DCE6] bg-[#FFF6F9] p-4 dark:border-border dark:bg-card/60">
      {/* วันที่เลือก */}
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-xs dark:bg-card">
        <div className="flex items-center gap-3">
          <CalendarDays className="h-6 w-6 shrink-0 text-[#E0457B]" />
          <div>
            <p className="text-xs text-muted-foreground">{t.calendar.selectedDate}</p>
            <p className="text-lg font-bold">{selectedLabel}</p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-[#FDE7EF] px-3 py-1 text-xs font-semibold text-[#E0457B] dark:bg-primary/15 dark:text-primary">
          {t.calendar.queueCountBadge(bookings.length)}
        </span>
      </div>

      {/* ช่วงเวลา (คงช่วงเวลาเดิมของหน้านี้) */}
      <div className="rounded-2xl bg-white p-4 shadow-xs dark:bg-card">
        <div className="mb-3 flex items-center gap-2">
          <Clock className="h-5 w-5 text-foreground/70" />
          <p className="font-semibold">{t.calendar.slotsTitle}</p>
        </div>
        <div className="space-y-2">
          {times.map((time) => {
            const list = byTime.get(time) ?? [];
            const full = list.length >= SLOT_CAPACITY;
            const past = isPastSlot(dateStr, time);
            const showAdd = !full && !past;

            return (
              <div
                key={time}
                className={cn(
                  "rounded-2xl bg-[#FFF9FB] px-3.5 py-2.5 dark:bg-muted/40",
                  list.length === 0 && past && "opacity-60"
                )}
              >
                <div className="flex min-h-7 items-center justify-between gap-2">
                  <span className="inline-flex min-w-0 flex-wrap items-center gap-2">
                    <span className="text-sm font-medium tabular-nums">{time}</span>
                    {list.length > 0 && (
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums",
                          full
                            ? "border-rose-200/70 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
                            : "border-amber-200/70 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300"
                        )}
                      >
                        {full
                          ? t.calendar.slotFull(list.length, SLOT_CAPACITY)
                          : t.calendar.slotTaken(list.length, SLOT_CAPACITY)}
                      </span>
                    )}
                  </span>
                  {showAdd ? (
                    <Link
                      href={newOrderHref(time)}
                      aria-label={`${t.calendar.openOrder} ${time}`}
                      title={`${t.calendar.openOrder} ${time}`}
                      className="shrink-0 rounded-full border border-[#E0457B] bg-white px-5 py-1 text-xs font-semibold text-[#E0457B] transition-colors hover:bg-[#E0457B] hover:text-white focus-visible:ring-2 focus-visible:ring-[#E0457B]/40 focus-visible:outline-none dark:bg-transparent"
                    >
                      {t.calendar.book}
                    </Link>
                  ) : (
                    <span
                      aria-disabled="true"
                      className="shrink-0 cursor-not-allowed rounded-full border border-slate-200 bg-slate-100 px-5 py-1 text-xs font-semibold text-slate-400 dark:border-border dark:bg-muted dark:text-muted-foreground"
                    >
                      {t.calendar.book}
                    </span>
                  )}
                </div>

                {list.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {list.map((b) => (
                      <Link
                        key={b.id}
                        href={`/orders/${b.id}`}
                        className="flex items-center gap-2 rounded-xl bg-[#FDE7EF]/60 px-2.5 py-1.5 text-sm transition-colors hover:bg-[#F9D3E1] dark:bg-primary/10 dark:hover:bg-primary/20"
                      >
                        {b.pet && <SpeciesIcon species={b.pet.species} className="h-3.5 w-3.5 shrink-0" />}
                        <span className="min-w-0 flex-1 truncate">
                          {b.customer?.name ?? t.common.walkInCustomer}
                          {b.pet && <span className="text-muted-foreground"> · {b.pet.name}</span>}
                        </span>
                        <OrderStatusBadges info={getStatusBadgeInfo(b, user)} t={t} size="xs" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
