import Link from "next/link";
import { prisma } from "@/lib/prisma";
import type { OrderStatus } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/auth-helpers";
import { formatBaht, formatDate } from "@/lib/format";
import { getStatusBadgeInfo, type StatusBadgeInfo } from "@/lib/order-kind";
import { thaiDayRange, todayThaiStr, isValidDateStr } from "@/lib/slots";
import { HotelTabs } from "@/components/hotel-tabs";
import { DateFilter } from "@/components/date-filter";
import { PawPrint } from "@/components/dashboard-illustrations";
import { BoardingStatusTable, type BoardingStatusRow, type StatusTone } from "@/components/boarding-status-table";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { cn } from "@/lib/utils";

/** ชื่อห้องแบบสั้นสำหรับคอลัมน์บริการ เช่น "ห้อง A Size S คอกกระจก" → "ห้อง Size S" (เหมือนกล่องสรุปออเดอร์) */
function shortRoomName(name: string) {
  const stripped = name.replace(/^(?:ห้อง|Room)\s*[A-G]\s*/i, "").trim() || name;
  const base = stripped
    .replace(/\s*คอกกระจก\s*$/i, "")
    .replace(/\s*\([^)]*\)\s*$/g, "")
    .trim();
  const label = base || stripped;
  return label.startsWith("ห้อง") ? label : `ห้อง ${label}`;
}

function statusTone(info: StatusBadgeInfo): StatusTone {
  if (info.kind === "SLIP_SUBMITTED") return "sky";
  if (info.kind === "BATHING_IN_PROGRESS") return "orange";
  if (info.kind === "GROOMER_FINISHED" || info.kind === "SHOP_PAID") return "purple";
  if (info.kind === "AWAITING_PAYMENT") return "amber";
  switch (info.status) {
    case "PAID":
      return "green";
    case "PENDING_PAYMENT":
      return "amber";
    case "DEPOSIT_PAID":
      return "teal";
    case "IN_PROGRESS":
      return "blue";
    case "COMPLETED":
      return "purple";
    case "PENDING_APPROVAL":
      return "purple";
    case "RESCHEDULE_REQUIRED":
      return "fuchsia";
    case "CANCELLED":
      return "slate";
    default:
      return "slate";
  }
}

export default async function BoardingOrdersPage(props: PageProps<"/orders/boarding">) {
  const searchParams = await props.searchParams;
  const status = typeof searchParams.status === "string" ? searchParams.status : "all";
  const date = typeof searchParams.date === "string" ? searchParams.date : undefined;

  const user = await requireUser();
  const locale = await getLocale();
  const t = getDictionary(locale);
  const en = locale === "en";

  const filters: { label: string; value: string }[] = [
    { label: t.orders.filterAll, value: "all" },
    { label: t.orders.filterAwaitingApproval, value: "PENDING_APPROVAL" },
    { label: t.orders.filterPending, value: "PENDING_PAYMENT" },
    { label: t.orders.filterPaid, value: "PAID" },
    { label: t.orders.filterInProgress, value: "IN_PROGRESS" },
    { label: t.orders.filterCompleted, value: "COMPLETED" },
    { label: t.orders.filterCancelled, value: "CANCELLED" },
  ];

  // ครั้งแรกที่เข้าหน้านี้ให้ดึงเฉพาะของวันนี้ก่อน
  const selectedDate = date && isValidDateStr(date) ? date : todayThaiStr();
  const { start, end } = thaiDayRange(selectedDate);

  const orders = await prisma.order.findMany({
    where: {
      orderType: "SERVICE", // กันบิลร้านอาหารหลุดมาปนในลิสต์งานบริการ
      // โรงแรมกรองตามช่วงวันเข้าพักที่ครอบคลุมวันที่เลือก (ตรงกับตารางหน้า /boarding)
      OR: [
        { checkInAt: { lt: end }, checkOutAt: { gt: start } },
        { checkInAt: { gte: start, lt: end } },
        { checkInAt: null, createdAt: { gte: start, lt: end } },
      ],
      // โรงแรมแยกด้วยการมีห้องพัก ไม่ใช่พูลคิว
      roomId: { not: null },
      ...(status !== "all" ? { status: status as OrderStatus } : {}),
    },
    include: {
      customer: true,
      pet: true,
      room: true,
      items: { select: { name: true, itemType: true } },
      payments: { select: { status: true, amount: true } },
      extraCharges: { select: { amount: true } },
      activityLogs: { select: { action: true, createdById: true } },
    },
    // ออเดอร์ใหม่ล่าสุดอยู่บนสุด
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  function statusLabel(info: StatusBadgeInfo): string {
    switch (info.kind) {
      case "SHOP_PAID":
        return t.orders.shopPaidBadge;
      case "SLIP_SUBMITTED":
        return t.orders.slipPendingReviewBadge;
      case "BATHING_IN_PROGRESS":
        return t.orders.bathingInProgressBadge;
      case "GROOMER_FINISHED":
        return t.orders.myWorkDoneBadge;
      case "AWAITING_PAYMENT":
        return `${t.orders.workDoneBadge} · ${t.orders.awaitingPaymentTag}`;
      default:
        return info.status === "PENDING_APPROVAL" ? t.orders.pendingReview : t.labels.orderStatus[info.status];
    }
  }

  const rows: BoardingStatusRow[] = orders.map((o) => {
    const info = getStatusBadgeInfo(o, user);
    const serviceNames = o.items.filter((i) => i.itemType === "SERVICE").map((i) => i.name);
    return {
      id: o.id,
      code: o.code,
      customerName: o.customer?.name ?? null,
      customerPhone: o.customer?.phone ?? null,
      petName: o.pet?.name ?? null,
      roomLabel: o.room ? shortRoomName(o.room.name) : en ? "Room" : "ห้องพัก",
      hasBath: serviceNames.some((n) => /อาบน้ำ|bath/i.test(n)),
      hasGrooming: serviceNames.some((n) => /ตัดขน|groom/i.test(n)),
      checkIn: o.checkInAt ? formatDate(o.checkInAt) : "-",
      checkOut: o.checkOutAt ? formatDate(o.checkOutAt) : "-",
      statusLabel: statusLabel(info),
      statusTone: statusTone(info),
      total: o.total,
      totalLabel: formatBaht(o.total),
    };
  });

  const basePath = "/orders/boarding";

  return (
    <div className="relative mx-auto max-w-[1400px]">
      {/* ลายอุ้งเท้าชมพูจาง ๆ ด้านบน (ไม่รับคลิก) */}
      <div aria-hidden className="pointer-events-none absolute -top-3 right-48 hidden h-16 w-72 select-none lg:block">
        <PawPrint className="absolute top-0 right-10 h-8 w-8 rotate-12 text-primary/15" />
        <PawPrint className="absolute top-8 right-32 h-5 w-5 -rotate-12 text-primary/10" />
      </div>

      {/* แท็บโรงแรม + ตัวเลือกวันที่ (ปฏิทิน พ.ศ.) */}
      <div className="relative mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <HotelTabs active="status" variant="pastel" />
        <div className="flex shrink-0 flex-wrap items-center gap-2 [&_button.rounded-lg]:h-10 [&_button.rounded-lg]:rounded-full [&_button.rounded-lg]:border-pink-100 [&_button.rounded-lg]:bg-white [&_button.rounded-lg]:px-4 [&_button.rounded-lg]:shadow-[0_2px_10px_rgba(236,72,153,0.06)]">
          <DateFilter
            value={selectedDate}
            basePath={basePath}
            keepParams={{ status: status !== "all" ? status : undefined }}
          />
        </div>
      </div>

      {/* ตัวกรองสถานะ */}
      <div className="mb-8 flex flex-wrap gap-2 md:mb-10">
        {filters.map((f) => {
          const active = status === f.value;
          return (
            <Link
              key={f.value}
              href={`${basePath}?${new URLSearchParams({
                ...(f.value !== "all" ? { status: f.value } : {}),
                date: selectedDate,
              }).toString()}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors",
                active
                  ? "border-transparent bg-gradient-to-r from-[#f05294] to-[#e1307c] font-semibold text-white shadow-sm"
                  : "border-pink-100/90 bg-white font-medium text-foreground/75 hover:bg-pink-50 hover:text-[#e1307c]"
              )}
            >
              {f.value === "all" && <PawPrint className="h-3.5 w-3.5" />}
              {f.label}
            </Link>
          );
        })}
      </div>

      {/* การ์ดตาราง + น้องหมาโกลเด้นและแมวลายสลิดโผล่พิงขอบบนฝั่งขวา */}
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/boarding-status-pets.png"
          alt=""
          aria-hidden
          className="pointer-events-none absolute right-8 bottom-full z-10 hidden w-[17rem] translate-y-[6px] select-none md:block lg:right-12 lg:w-[19rem]"
        />
        <PawPrint className="pointer-events-none absolute right-[19rem] bottom-full z-10 mb-8 hidden h-6 w-6 -rotate-12 text-primary/25 lg:block" />

        <div className="relative overflow-hidden rounded-3xl border border-pink-100/90 bg-white shadow-[0_4px_20px_rgba(236,72,153,0.06)]">
          <div className="flex items-center gap-3 bg-gradient-to-r from-[#fff1f6] via-[#fff7fa] to-white px-5 pt-5 pb-4 sm:px-6">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-pink-100/80 text-[#e1307c]">
              <PawPrint className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-foreground">
                {en ? "All Booking Statuses" : "สถานะการจองทั้งหมด"}
              </h1>
              <p className="text-sm text-muted-foreground">
                {en
                  ? "Check booking statuses and follow up on your bookings here"
                  : "ตรวจสอบสถานะการจองและติดตามรายการได้ที่นี่"}
              </p>
            </div>
          </div>

          <BoardingStatusTable rows={rows} fileDate={selectedDate} />
        </div>
      </div>
    </div>
  );
}
