import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { OrderStatus } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/auth-helpers";
import { branchDisplayName, branchWhere, getBranchScope } from "@/lib/branch";
import { BranchPageFilter } from "@/components/branch-page-filter";
import { formatBaht, formatDateTime } from "@/lib/format";
import { getStatusBadgeInfo, type StatusBadgeInfo } from "@/lib/order-kind";
import { thaiDayRange, todayThaiStr, isValidDateStr } from "@/lib/slots";
import { ServiceHistoryTabs } from "@/components/service-history-tabs";
import { DateFilter } from "@/components/date-filter";
import { PawPrint } from "@/components/dashboard-illustrations";
import type { StatusTone } from "@/components/boarding-status-table";
import { ServiceHistoryTable, type ServiceHistoryRow } from "@/components/service-history-table";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { cn } from "@/lib/utils";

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

/** หน้าประวัติการจองอาบน้ำ (/orders/bath) และประวัติการจองบริการ (/orders/other)
 * — โครง/สไตล์เดียวกับหน้าสถานะการจองโรงแรม (/orders/boarding)
 * กรองตามวันที่สร้างออเดอร์เหมือนลิสต์เดิมของสองหน้านี้ */
export async function ServiceHistoryList({
  queueType,
  basePath,
  status,
  date,
}: {
  queueType: "BATH" | "OTHER";
  basePath: string;
  status: string;
  /** วันที่ที่เลือก (YYYY-MM-DD) — ไม่ส่งมา = วันนี้ */
  date?: string;
}) {
  const user = await requireUser();
  const scope = await getBranchScope();
  const validStatuses = new Set<string>(Object.values(OrderStatus));
  const activeStatus: OrderStatus | "all" = validStatuses.has(status) ? (status as OrderStatus) : "all";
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
      ...branchWhere(scope),
      orderType: "SERVICE", // กันบิลร้านอาหารหลุดมาปนในลิสต์งานบริการ
      createdAt: { gte: start, lt: end },
      roomId: null,
      appointmentAt: { not: null },
      ...(queueType === "BATH"
        ? { OR: [{ queueType: "BATH" as const }, { queueType: null }] }
        : { queueType }),
      ...(activeStatus !== "all" ? { status: activeStatus } : {}),
    },
    include: {
      customer: true,
      pet: true,
      branch: { select: { name: true, nameEn: true, code: true } },
      items: { select: { name: true, itemType: true }, orderBy: { createdAt: "asc" } },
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

  const rows: ServiceHistoryRow[] = orders.map((o) => {
    const info = getStatusBadgeInfo(o, user);
    return {
      id: o.id,
      code: o.code,
      branchLabel:
        scope.isManager && !scope.filterBranchId
          ? branchDisplayName(o.branch, locale)
          : undefined,
      customerName: o.customer?.name ?? null,
      customerPhone: o.customer?.phone ?? null,
      petName: o.pet?.name ?? null,
      services: o.items
        .filter((i) => i.itemType !== "ROOM")
        .map((i) => ({ name: i.name, kind: i.itemType === "PRODUCT" ? ("PRODUCT" as const) : ("SERVICE" as const) })),
      appointment: o.appointmentAt ? formatDateTime(o.appointmentAt, locale) : "-",
      created: formatDateTime(o.createdAt, locale),
      statusLabel: statusLabel(info),
      statusTone: statusTone(info),
      total: o.total,
      totalLabel: formatBaht(o.total),
    };
  });

  return (
    <div className="relative mx-auto max-w-[1400px]">
      {/* ลายอุ้งเท้าชมพูจาง ๆ ด้านบน (ไม่รับคลิก) */}
      <div aria-hidden className="pointer-events-none absolute -top-3 right-48 hidden h-16 w-72 select-none lg:block">
        <PawPrint className="absolute top-0 right-10 h-8 w-8 rotate-12 text-primary/15" />
        <PawPrint className="absolute top-8 right-32 h-5 w-5 -rotate-12 text-primary/10" />
      </div>

      {/* แท็บจอง/ประวัติการจอง + ตัวเลือกวันที่ (ปฏิทิน พ.ศ.) */}
      <BranchPageFilter scope={scope} />
      <div className="relative mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ServiceHistoryTabs kind={queueType} active="history" />
        <div className="flex shrink-0 flex-wrap items-center gap-2 [&_button.rounded-lg]:h-10 [&_button.rounded-lg]:rounded-full [&_button.rounded-lg]:border-pink-100 [&_button.rounded-lg]:bg-white dark:[&_button.rounded-lg]:border-border dark:[&_button.rounded-lg]:bg-card [&_button.rounded-lg]:min-w-[210px] [&_button.rounded-lg]:px-5 [&_button.rounded-lg]:shadow-[0_2px_10px_rgba(236,72,153,0.06)]">
          <DateFilter
            value={selectedDate}
            basePath={basePath}
            keepParams={{ status: activeStatus !== "all" ? activeStatus : undefined }}
          />
        </div>
      </div>

      {/* ตัวกรองสถานะ */}
      <div className="mb-6 flex flex-wrap gap-2">
        {filters.map((f) => {
          const active = activeStatus === f.value;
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
                  : "border-pink-100/90 bg-white font-medium text-foreground/75 hover:bg-pink-50 hover:text-[#e1307c] dark:border-border dark:bg-card dark:hover:bg-pink-500/15 dark:hover:text-pink-300"
              )}
            >
              {f.label}
            </Link>
          );
        })}
      </div>

      {/* การ์ดตารางประวัติการจอง */}
      <div className="relative">
        <div className="relative overflow-hidden rounded-3xl border border-pink-100/90 bg-white shadow-[0_4px_20px_rgba(236,72,153,0.06)] dark:border-border dark:bg-card">
          <ServiceHistoryTable
            rows={rows}
            kind={queueType}
            fileDate={selectedDate}
            title={queueType === "BATH" ? t.orders.titleBath : t.orders.titleOther}
            subtitle={
              queueType === "BATH"
                ? en
                  ? "Check bath booking statuses and follow up on your bookings here"
                  : "ตรวจสอบสถานะการจองอาบน้ำและติดตามรายการได้ที่นี่"
                : en
                    ? "Check service booking statuses and follow up on your bookings here"
                    : "ตรวจสอบสถานะการจองบริการและติดตามรายการได้ที่นี่"
            }
          />
        </div>
      </div>
    </div>
  );
}
