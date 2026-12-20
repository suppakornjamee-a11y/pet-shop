import Link from "next/link";
import { ReceiptText } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { OrderStatus } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/auth-helpers";
import { formatBaht, formatDateTime } from "@/lib/format";
import { getStatusBadgeInfo } from "@/lib/order-kind";
import { thaiDayRange, todayThaiStr, isValidDateStr } from "@/lib/slots";
import { PageHeader } from "@/components/page-header";
import { HotelTabs } from "@/components/hotel-tabs";
import { OrderStatusBadges } from "@/components/order-status-badges";
import { DateFilter } from "@/components/date-filter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";

export async function OrdersList({
  queueType,
  basePath,
  status,
  date,
  hotelTabs,
}: {
  queueType: "BATH" | "OTHER" | "BOARDING";
  basePath: string;
  status: string;
  /** วันที่ที่เลือก (YYYY-MM-DD) — ไม่ส่งมา = วันนี้ */
  date?: string;
  /** Show the hotel tab bar (Booking Status active) instead of the page title, inside the same centered container as /boarding */
  hotelTabs?: boolean;
}) {
  const user = await requireUser();
  const validStatuses = new Set<string>(Object.values(OrderStatus));
  const activeStatus: OrderStatus | "all" = validStatuses.has(status) ? (status as OrderStatus) : "all";
  const locale = await getLocale();
  const t = getDictionary(locale);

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

  // โรงแรมแยกด้วยการมีห้องพัก ไม่ใช่พูลคิว (ออเดอร์โรงแรมไม่มี appointmentAt แต่ใช้ checkInAt/checkOutAt)
  const kindWhere =
    queueType === "BOARDING"
      ? { roomId: { not: null } }
      : {
          roomId: null,
          appointmentAt: { not: null },
          ...(queueType === "BATH"
            ? { OR: [{ queueType: "BATH" as const }, { queueType: null }] }
            : { queueType: "OTHER" as const }),
        };

  // โรงแรมกรองตามช่วงวันเข้าพักที่ครอบคลุมวันที่เลือก (ตรงกับตารางหน้า /boarding)
  // ส่วนคิวอาบน้ำ/บริการอื่นยังกรองตามวันที่สร้างออเดอร์เหมือนเดิม
  const dateWhere =
    queueType === "BOARDING"
      ? {
          OR: [
            { checkInAt: { lt: end }, checkOutAt: { gt: start } },
            { checkInAt: { gte: start, lt: end } },
            { checkInAt: null, createdAt: { gte: start, lt: end } },
          ],
        }
      : { createdAt: { gte: start, lt: end } };

  const orders = await prisma.order.findMany({
    where: {
      orderType: "SERVICE", // กันบิลร้านอาหารหลุดมาปนในลิสต์งานบริการ
      ...dateWhere,
      ...kindWhere,
      ...(activeStatus !== "all" ? { status: activeStatus } : {}),
    },
    include: {
      customer: true,
      pet: true,
      payments: { select: { status: true, amount: true } },
      extraCharges: { select: { amount: true } },
      activityLogs: { select: { action: true, createdById: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const title =
    queueType === "BATH"
      ? t.orders.titleBath
      : queueType === "OTHER"
        ? t.orders.titleOther
        : t.orders.titleBoarding;

  return (
    <div className={hotelTabs ? "mx-auto max-w-[1400px]" : undefined}>
      {hotelTabs ? (
        <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <HotelTabs active="status" />
          <div className="flex shrink-0 flex-wrap gap-2">
            <DateFilter
              value={selectedDate}
              basePath={basePath}
              keepParams={{ status: status !== "all" ? status : undefined }}
            />
          </div>
        </div>
      ) : (
      <PageHeader
        title={title}
        action={
          <DateFilter
            value={selectedDate}
            basePath={basePath}
            keepParams={{ status: status !== "all" ? status : undefined }}
          />
        }
      />
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        {filters.map((f) => (
          <Button
            key={f.value}
            render={
              <Link
                href={`${basePath}?${new URLSearchParams({
                  ...(f.value !== "all" ? { status: f.value } : {}),
                  date: selectedDate,
                }).toString()}`}
              />
            }
            nativeButton={false}
            size="sm"
            variant={activeStatus === f.value ? "default" : "outline"}
          >
            {f.label}
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className="p-0">
          {orders.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-16 text-center text-muted-foreground">
              <ReceiptText className="h-10 w-10 opacity-40" />
              {t.orders.empty}
            </div>
          ) : (
            <div className="divide-y">
              {orders.map((o) => (
                <Link
                  key={o.id}
                  href={`/orders/${o.id}`}
                  className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-accent/50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{o.code}</span>
                      <OrderStatusBadges info={getStatusBadgeInfo(o, user)} t={t} size="xs" />
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {[
                        o.customer && t.orders.customerLine(o.customer.name),
                        o.pet && t.orders.petLine(o.pet.name),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                    {/* วันที่จองคิว = วันที่ลูกค้าจะมาใช้บริการ (โรงแรมคือวันเช็คอิน) แยกจากวันที่ทำรายการ */}
                    {(o.appointmentAt ?? o.checkInAt) && (
                      <div className="truncate text-xs text-muted-foreground">
                        {t.orders.serviceDateLabel}: {formatDateTime((o.appointmentAt ?? o.checkInAt)!, locale)}
                      </div>
                    )}
                    <div className="truncate text-xs text-muted-foreground">
                      {t.orders.createdDateLabel}: {formatDateTime(o.createdAt, locale)}
                    </div>
                  </div>
                  <div className="shrink-0 font-semibold">{formatBaht(o.total)}</div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
