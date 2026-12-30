import { Fragment } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Cake, CalendarClock, CalendarDays, ChevronRight, Pill, Receipt, ReceiptText, VideoOff } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";
import { formatDate, formatBaht, formatDateTime, formatTime } from "@/lib/format";
import { getStatusBadgeInfo, getOrderKind } from "@/lib/order-kind";
import { getLocale } from "@/i18n/get-locale";
import { getDictionary } from "@/i18n/get-dictionary";
import type { Dictionary } from "@/i18n/dictionaries/th";
import type { Locale } from "@/i18n/config";
import { PageHeader } from "@/components/page-header";
import { OrderStatusBadges } from "@/components/order-status-badges";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DashboardDatePicker } from "@/components/dashboard-date-picker";
import { PawPrint, Sparkle } from "@/components/dashboard-illustrations";
import { Sticker } from "@/components/sticker";
import { PetFace } from "@/components/pet-face";
import { CameraRemovedButton } from "@/components/camera-removed-button";
import { roomSentenceLabel } from "@/lib/room-label";
import { requireStaffUser } from "@/lib/auth-helpers";
import { branchWhere, getBranchScope, requestedBranchParam } from "@/lib/branch";
import { BranchPageFilter } from "@/components/branch-page-filter";
import { loadStaffAlerts, type StaffAlert } from "@/lib/staff-alerts";
import { isValidDateStr, thaiDayRange, toThaiDateStr } from "@/lib/slots";
import { normalizeBoardingOptions } from "@/lib/boarding-pricing";
import type { Species } from "@/generated/prisma/enums";

/** ข้อความ/ไอคอนของแต่ละรายการแจ้งเตือนบนการ์ด "แจ้งเตือน" */
function alertView(t: Dictionary, it: StaffAlert, locale: Locale) {
  switch (it.kind) {
    case "CAMERA":
      return {
        icon: VideoOff,
        iconBg: "bg-rose-100 dark:bg-rose-950",
        iconColor: "text-rose-600",
        label: t.notifications.cameraLabel,
        title: [it.petName, roomSentenceLabel(it.roomName, it.unitName, locale)].filter(Boolean).join(" · "),
        detail: t.notifications.cameraCheckedOut(formatDateTime(new Date(it.checkedOutAt), locale)),
      };
    case "FLEA_TICK":
      return {
        icon: Pill,
        iconBg: "bg-amber-100 dark:bg-amber-950",
        iconColor: "text-amber-600",
        label: t.notifications.fleaLabel,
        title:
          it.overdueDays === 0
            ? t.notifications.fleaDueToday(it.petName ?? "")
            : t.notifications.fleaOverdue(it.petName ?? "", it.overdueDays),
        detail: [it.customerName, t.notifications.fleaDueOn(formatDate(`${it.dueDate}T00:00:00+07:00`, locale))]
          .filter(Boolean)
          .join(" · "),
      };
    case "BIRTHDAY":
      return {
        icon: Cake,
        iconBg: "bg-pink-100 dark:bg-pink-950",
        iconColor: "text-pink-500",
        label: t.notifications.birthdayLabel,
        title: t.notifications.birthdayToday(it.petName ?? ""),
        detail: it.customerName,
      };
    case "SLIP":
    case "QUEUE": {
      const isSlip = it.kind === "SLIP";
      return {
        icon: isSlip ? Receipt : CalendarClock,
        iconBg: isSlip ? "bg-emerald-100 dark:bg-emerald-950" : "bg-pink-100 dark:bg-pink-950",
        iconColor: isSlip ? "text-emerald-600" : "text-primary",
        label: isSlip ? t.notifications.slipLabel : t.notifications.queueLabel,
        title: [it.customerName || t.common.walkInCustomer, it.petName].filter(Boolean).join(" · "),
        detail: `${it.code} · ${formatDateTime(new Date(it.at), locale)}`,
      };
    }
  }
}

const SCHEDULE_LIMIT = 4;
const UPCOMING_LIMIT = 3;

type EventKind = "checkin" | "checkout" | "bath" | "other";

const CATEGORY_STYLE = {
  hotel: {
    dot: "bg-pink-400",
    badge: "bg-pink-100 text-pink-600 dark:bg-pink-950 dark:text-pink-300",
  },
  grooming: {
    dot: "bg-purple-400",
    badge: "bg-purple-100 text-purple-600 dark:bg-purple-950 dark:text-purple-300",
  },
  other: {
    dot: "bg-orange-300",
    badge: "bg-orange-100 text-orange-600 dark:bg-orange-950 dark:text-orange-300",
  },
};

/** ชื่อเหตุการณ์ (หัวแถว) + หมวด (ป้ายสี) ของแต่ละรายการในตารางงาน/การจองที่จะถึง */
function eventInfo(t: Dictionary, kind: EventKind) {
  switch (kind) {
    case "checkin":
      return { title: t.dashboard.statCheckInsToday, category: t.dashboard.categoryHotel, ...CATEGORY_STYLE.hotel };
    case "checkout":
      return { title: t.dashboard.statCheckOutsToday, category: t.dashboard.categoryHotel, ...CATEGORY_STYLE.hotel };
    case "bath":
      return {
        title: t.dashboard.statGroomingQueueToday,
        category: t.dashboard.statGroomingQueueToday,
        ...CATEGORY_STYLE.grooming,
      };
    case "other":
      return { title: t.dashboard.kindOtherService, category: t.dashboard.kindOtherService, ...CATEGORY_STYLE.other };
  }
}

function petPhoto(pet: { photoUrl: string | null; photoUrls: string[] } | null) {
  return pet?.photoUrls[0] ?? pet?.photoUrl ?? null;
}

/** ข้อมูลที่ใช้นับจำนวนสัตว์ในการ์ดเช็คอิน/เช็คเอ้าท์ */
const STAY_PETS_SELECT = { boardingOptions: true, pet: { select: { species: true } } } as const;
type StayPetsOrder = { boardingOptions: unknown; pet: { species: Species } | null };

export default async function DashboardPage(props: PageProps<"/">) {
  const user = await requireStaffUser();
  const locale = await getLocale();
  const t = getDictionary(locale);
  const searchParams = await props.searchParams;
  const scope = await getBranchScope(requestedBranchParam(searchParams));
  const scoped = branchWhere(scope);
  const dateParam = typeof searchParams.date === "string" ? searchParams.date : undefined;
  // "วันนี้" และขอบวันต้องนับตามเวลาไทย — เดิมใช้เวลาของเครื่อง บน Vercel (UTC) วันใหม่จึงเริ่มตอน 07:00
  // งานช่วงเที่ยงคืนถึงเจ็ดโมงเช้าไปโผล่ในวันก่อนหน้า และหน้าแรกยังเปิดเป็นเมื่อวานจนถึง 07:00
  const todayStr = toThaiDateStr(new Date());
  const selectedDateStr = dateParam && isValidDateStr(dateParam) ? dateParam : todayStr;
  const { start: startOfDay, end: endOfDay } = thaiDayRange(selectedDateStr);
  const isToday = selectedDateStr === todayStr;
  const showAllSchedule = searchParams.schedule === "all";
  const showAllUpcoming = searchParams.upcoming === "all";

  // กดการ์ด/ชิปสถิติเพื่อกรองรายการออเดอร์ด้านล่าง — เก็บไว้ใน query string จะได้แชร์/รีเฟรชแล้วไม่หาย
  const dayRange = { gte: startOfDay, lt: endOfDay };
  const notCancelled = { not: "CANCELLED" as const };
  const STAT_FILTERS = {
    checkin: { ...scoped, checkInAt: dayRange, status: notCancelled },
    checkout: { ...scoped, checkOutAt: dayRange, status: notCancelled },
    grooming: {
      ...scoped,
      appointmentAt: dayRange,
      OR: [{ queueType: "BATH" as const }, { queueType: null }],
      status: notCancelled,
    },
    cafe: { ...scoped, orderType: "SHOP" as const, createdAt: dayRange, status: notCancelled },
  };
  const rawFilter = typeof searchParams.f === "string" ? searchParams.f : undefined;
  const activeFilter = (
    rawFilter && rawFilter in STAT_FILTERS ? rawFilter : null
  ) as keyof typeof STAT_FILTERS | null;

  function buildHref(
    next: { f?: keyof typeof STAT_FILTERS | null; schedule?: boolean; upcoming?: boolean },
    hash = ""
  ) {
    const params = new URLSearchParams({ date: selectedDateStr });
    const f = next.f === undefined ? activeFilter : next.f;
    if (f) params.set("f", f);
    if (next.schedule ?? showAllSchedule) params.set("schedule", "all");
    if (next.upcoming ?? showAllUpcoming) params.set("upcoming", "all");
    return `/?${params.toString()}${hash}`;
  }

  /** กดตัวกรองที่เลือกอยู่ซ้ำเพื่อยกเลิก แล้วเลื่อนลงไปที่รายการออเดอร์ */
  function filterHref(key: keyof typeof STAT_FILTERS) {
    return buildHref({ f: activeFilter === key ? null : key }, "#day-orders");
  }

  const futureWhere = { ...scoped, status: notCancelled };
  const [
    dayOrderList,
    checkInOrders,
    checkOutOrders,
    groomingQueueToday,
    cafeBillsToday,
    todayEventOrders,
    upcomingBoarding,
    upcomingQueue,
    staffAlerts,
  ] = await Promise.all([
    prisma.order.findMany({
      where: activeFilter ? STAT_FILTERS[activeFilter] : { ...scoped, createdAt: dayRange },
      // กรองอยู่แล้วอยากเห็นครบ ไม่ใช่แค่ 10 รายการล่าสุดเหมือนตอนดูรวม
      take: activeFilter ? 50 : 10,
      orderBy: { createdAt: "desc" },
      include: {
        customer: true,
        pet: true,
        payments: { select: { status: true, amount: true } },
        extraCharges: { select: { amount: true } },
        activityLogs: { select: { action: true, createdById: true } },
      },
    }),
    prisma.order.findMany({ where: STAT_FILTERS.checkin, select: STAY_PETS_SELECT }),
    prisma.order.findMany({ where: STAT_FILTERS.checkout, select: STAY_PETS_SELECT }),
    prisma.order.count({ where: STAT_FILTERS.grooming }),
    // บิลร้านอาหาร/คาเฟ่ที่เปิดในวันนั้น (ไม่นับบิลที่ถูกยกเลิก)
    prisma.order.count({ where: STAT_FILTERS.cafe }),
    // เหตุการณ์ของวันที่เลือก (เช็คอิน/เช็คเอ้าท์/คิวอาบน้ำ-ตัดขน-บริการอื่น) — ใช้ประกอบ "ตารางงานวันนี้"
    prisma.order.findMany({
      where: {
        ...scoped,
        status: notCancelled,
        OR: [{ checkInAt: dayRange }, { checkOutAt: dayRange }, { appointmentAt: dayRange }],
      },
      include: { customer: true, pet: true },
      take: 100,
    }),
    // การจองที่จะถึง: ดึงแยกเช็คอินโรงแรมกับคิว แต่ละฝั่งเรียงจากใกล้สุด แล้วค่อยรวมเรียงอีกที
    prisma.order.findMany({
      where: { ...futureWhere, checkInAt: { gte: endOfDay } },
      include: { customer: true, pet: true },
      orderBy: { checkInAt: "asc" },
      take: 20,
    }),
    prisma.order.findMany({
      where: { ...futureWhere, appointmentAt: { gte: endOfDay } },
      include: { customer: true, pet: true },
      orderBy: { appointmentAt: "asc" },
      take: 20,
    }),
    loadStaffAlerts(user, scope.filterBranchId),
  ]);
  const alerts = staffAlerts.items;
  const checkInsToday = checkInOrders.length;
  const checkOutsToday = checkOutOrders.length;

  // นับเป็นรายตัวแยกหมา/แมว — รวมตัวที่ 2 ขึ้นไปที่พักห้องเดียวกัน (เก็บเป็น id ไว้ใน boardingOptions.extraPets)
  const extraPetIdsOf = (o: StayPetsOrder) =>
    o.boardingOptions ? normalizeBoardingOptions(o.boardingOptions).extraPets.map((e) => e.petId) : [];
  const sharedPetIds = [...new Set([...checkInOrders, ...checkOutOrders].flatMap(extraPetIdsOf))];
  const sharedPets = sharedPetIds.length
    ? await prisma.pet.findMany({ where: { id: { in: sharedPetIds } }, select: { id: true, species: true } })
    : [];
  const speciesById = new Map(sharedPets.map((p) => [p.id, p.species]));
  const countBySpecies = (orders: StayPetsOrder[]) => {
    const n = { DOG: 0, CAT: 0, SMALL_PET: 0 };
    for (const o of orders) {
      if (o.pet) n[o.pet.species]++;
      for (const id of extraPetIdsOf(o)) {
        const species = speciesById.get(id);
        if (species) n[species]++;
      }
    }
    return [
      { species: "DOG" as const, label: t.dashboard.heroDogs, value: n.DOG },
      { species: "CAT" as const, label: t.dashboard.heroCats, value: n.CAT },
      // กระต่ายมีไม่บ่อย — แสดงเฉพาะวันที่มี จะได้ไม่หายไปจากยอด
      ...(n.SMALL_PET > 0 ? [{ species: "SMALL_PET" as const, label: t.dashboard.heroRabbits, value: n.SMALL_PET }] : []),
    ];
  };

  const dateLabel = formatDate(startOfDay, locale);
  const shortDay = new Intl.DateTimeFormat(locale === "th" ? "th-TH" : "en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Bangkok",
  });

  const heroStats = [
    {
      key: "checkin" as const,
      title: isToday ? t.dashboard.heroCheckInToday : t.dashboard.statCheckInsToday,
      counts: countBySpecies(checkInOrders),
      sticker: "check-in" as const,
    },
    {
      key: "checkout" as const,
      title: isToday ? t.dashboard.heroCheckOutToday : t.dashboard.statCheckOutsToday,
      counts: countBySpecies(checkOutOrders),
      sticker: "check-out" as const,
    },
  ];

  const filterChips = [
    { key: "checkin" as const, label: t.dashboard.statCheckInsToday, value: checkInsToday },
    { key: "checkout" as const, label: t.dashboard.statCheckOutsToday, value: checkOutsToday },
    { key: "grooming" as const, label: t.dashboard.statGroomingQueueToday, value: groomingQueueToday },
    { key: "cafe" as const, label: t.dashboard.statCafeToday, value: cafeBillsToday },
  ];

  const quickActions = [
    {
      href: "/boarding",
      label: t.nav.boardingCalendar,
      sticker: "hotel" as const,
      bg: "from-[#FAD0DF] to-[#F5B0C9]",
    },
    {
      href: "/calendar",
      label: t.nav.queueCalendar,
      sticker: "grooming" as const,
      bg: "from-[#F4DAF7] to-[#E8BCEF]",
    },
    {
      href: "/calendar-pet-taxi",
      label: t.dashboard.quickPetTaxi,
      sticker: "pet-taxi" as const,
      bg: "from-[#FBD8E4] to-[#F7C0D4]",
    },
    {
      href: "/shop",
      label: t.dashboard.quickCafeShop,
      sticker: "pet-shop" as const,
      bg: "from-[#FDE7EE] to-[#F9D0DD]",
    },
  ];

  // รวมเหตุการณ์ของวันที่เลือกเป็นไทม์ไลน์เดียว เรียงตามเวลา
  type ScheduleEvent = { id: string; time: Date; kind: EventKind; name: string };
  const todayEvents: ScheduleEvent[] = [];
  const inDay = (d: Date | null): d is Date => d !== null && d >= startOfDay && d < endOfDay;
  for (const o of todayEventOrders) {
    const name = o.pet?.name ?? o.customer?.name ?? t.common.walkInCustomer;
    if (inDay(o.checkInAt)) todayEvents.push({ id: `${o.id}-in`, time: o.checkInAt, kind: "checkin", name });
    if (inDay(o.checkOutAt)) todayEvents.push({ id: `${o.id}-out`, time: o.checkOutAt, kind: "checkout", name });
    if (inDay(o.appointmentAt)) {
      todayEvents.push({
        id: `${o.id}-apt`,
        time: o.appointmentAt,
        kind: o.queueType === "OTHER" || o.queueType === "PET_TAXI" ? "other" : "bath",
        name,
      });
    }
  }
  todayEvents.sort((a, b) => a.time.getTime() - b.time.getTime());
  const scheduleList = showAllSchedule ? todayEvents : todayEvents.slice(0, SCHEDULE_LIMIT);

  const upcomingAll = [...upcomingBoarding, ...upcomingQueue]
    .map((o) => {
      const orderKind = getOrderKind(o);
      const kind: EventKind =
        orderKind === "BOARDING" ? "checkin" : orderKind === "OTHER" ? "other" : "bath";
      return {
        orderId: o.id,
        time: (orderKind === "BOARDING" ? o.checkInAt : o.appointmentAt) ?? o.createdAt,
        kind,
        name: o.pet?.name ?? o.customer?.name ?? t.common.walkInCustomer,
        photo: petPhoto(o.pet),
      };
    })
    // ออเดอร์เดียวอาจโผล่ทั้งสองฝั่งได้ถ้ามีทั้งวันเช็คอินและวันคิว — เก็บไว้รายการเดียว
    .filter((b, i, arr) => arr.findIndex((x) => x.orderId === b.orderId) === i)
    .sort((a, b) => a.time.getTime() - b.time.getTime());
  const upcomingList = showAllUpcoming ? upcomingAll : upcomingAll.slice(0, UPCOMING_LIMIT);

  const chipClass = (active: boolean) =>
    cn(
      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
      active
        ? "border-primary bg-primary text-primary-foreground"
        : "border-pink-200 bg-card hover:bg-accent/30 dark:border-border"
    );

  return (
    <div>
      <BranchPageFilter scope={scope} />
      <PageHeader
        title={t.dashboard.title}
        description={isToday ? t.dashboard.overviewToday : t.dashboard.overviewOn(dateLabel)}
        action={
          <DashboardDatePicker
            value={selectedDateStr}
            label={new Intl.DateTimeFormat(locale === "th" ? "th-TH" : "en-US", {
              weekday: "short",
              day: "numeric",
              month: "short",
              year: "numeric",
              timeZone: "Asia/Bangkok",
            }).format(startOfDay)}
          />
        }
      />

      {/* การ์ดหลัก: เช็คอิน / เช็คเอ้าท์ — กดแล้วกรองรายการออเดอร์ด้านล่าง */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {heroStats.map((s) => {
          const active = activeFilter === s.key;
          return (
            <Link
              key={s.key}
              href={filterHref(s.key)}
              aria-pressed={active}
              className={cn(
                "group relative flex items-center gap-4 overflow-hidden rounded-3xl border border-pink-200/80 bg-gradient-to-br from-[#FDECF3] to-[#FBE1EC] px-6 py-6 md:max-xl:px-5 md:max-xl:py-4 shadow-[0_6px_24px_-12px_rgb(236_72_153/0.35)] transition-shadow hover:shadow-[0_10px_28px_-12px_rgb(236_72_153/0.55)] dark:border-border dark:from-card dark:to-card",
                active && "ring-2 ring-primary"
              )}
            >
              <Sticker name={s.sticker} className="h-28 w-32 md:max-xl:h-24 md:max-xl:w-28" />
              <div className="min-w-0 flex-1">
                {/* ห้ามตัดบรรทัด — คำทับศัพท์อย่าง "เช็คเอ้าท์" ไม่มีในพจนานุกรมตัดคำ เบราว์เซอร์จะตัดกลางคำ */}
                <div className="text-lg leading-snug font-semibold whitespace-nowrap sm:text-xl">{s.title}</div>
                {/* หน้าสัตว์ + จำนวน + ชื่อชนิด — ย่อลงบนมือถือ/แท็บเล็ตแนวตั้ง/จอที่มีปุ่มดูรายละเอียด ให้อยู่บรรทัดเดียว */}
                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 max-sm:gap-x-2 md:max-[1100px]:gap-x-3 min-[1536px]:max-[1800px]:gap-x-2">
                  {s.counts.map((c, i) => (
                    <Fragment key={c.species}>
                      {i === 1 && s.counts.length === 2 && (
                        <span aria-hidden className="h-9 w-px shrink-0 bg-pink-200 dark:bg-border" />
                      )}
                      <span
                        className={cn(
                          "flex items-center gap-2.5 max-sm:gap-1.5 md:max-[1100px]:gap-2 min-[1536px]:max-[1800px]:gap-1.5",
                          c.value === 0 && "opacity-45"
                        )}
                      >
                        {c.species === "SMALL_PET" ? (
                          <PawPrint className="h-7 w-7 shrink-0 text-pink-400 max-sm:h-5 max-sm:w-5" />
                        ) : (
                          <PetFace
                            species={c.species}
                            className="h-11 w-11 max-sm:h-6 max-sm:w-6 md:max-[1100px]:h-9 md:max-[1100px]:w-9 min-[1536px]:max-[1800px]:h-8 min-[1536px]:max-[1800px]:w-8"
                          />
                        )}
                        <span>
                          <span className="block text-4xl leading-none font-extrabold text-primary tabular-nums max-sm:text-2xl md:max-[1100px]:text-3xl min-[1536px]:max-[1800px]:text-3xl">
                            {c.value}
                          </span>
                          <span className="mt-1 block text-xs leading-none text-foreground/70">{c.label}</span>
                        </span>
                      </span>
                    </Fragment>
                  ))}
                </div>
              </div>
              <div className="hidden h-16 w-px shrink-0 bg-pink-200 2xl:block dark:bg-border" />
              <span className="hidden shrink-0 items-center gap-2 rounded-full border border-pink-200 bg-card px-3.5 py-2 text-sm font-medium shadow-sm transition-colors group-hover:bg-accent/30 2xl:inline-flex dark:border-border">
                {t.dashboard.viewDetails}
                <ArrowRight className="h-4 w-4" />
              </span>
            </Link>
          );
        })}
      </div>

      {/* ทางลัด: จองโรงแรม / จองอาบน้ำ / จองเพ็ทแท็กซี่ / คาเฟ่และเพ็ทช็อป — การ์ดแนวนอนเตี้ยลงครึ่งหนึ่ง */}
      {/* 4 ปุ่มแถวเดียว: จอแคบกว่า 1800px ไอคอนอยู่บนชื่อ ชื่อจะได้ไม่โดนตัด · จอกว้างกว่านั้นเรียงแนวนอนมีลูกศร */}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4 md:max-xl:gap-3">
        {quickActions.map((a) => (
          <Link
            key={a.href}
            href={a.href}
            className={cn(
              "group relative flex min-h-20 items-center gap-3 overflow-hidden rounded-3xl bg-gradient-to-br px-4 py-3.5 shadow-[0_8px_24px_-12px_rgb(236_72_153/0.5)] transition-transform hover:-translate-y-0.5 dark:border dark:from-card dark:to-card",
              "md:max-[1800px]:flex-col md:max-[1800px]:justify-center md:max-[1800px]:gap-1.5 md:max-[1800px]:px-2 md:max-[1800px]:text-center",
              a.bg
            )}
          >
            <PawPrint className="pointer-events-none absolute top-2.5 right-16 h-6 w-6 rotate-12 text-white/50 md:max-[1800px]:right-3" />
            <PawPrint className="pointer-events-none absolute right-24 bottom-2 h-4 w-4 -rotate-12 text-white/40 md:max-[1800px]:right-auto md:max-[1800px]:left-3" />
            <Sparkle className="pointer-events-none absolute top-3 right-28 h-3 w-3 text-white/80 md:max-[1800px]:right-auto md:max-[1800px]:left-4" />
            <Sticker name={a.sticker} className="relative h-16 w-[4.75rem]" />
            <span className="relative min-w-0 flex-1 truncate text-lg leading-tight font-bold text-[#3B1F2E] md:max-[1800px]:max-w-full md:max-[1800px]:flex-none md:max-xl:text-base md:max-xl:leading-6 dark:text-foreground">
              {a.label}
            </span>
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white shadow-md md:max-[1800px]:hidden transition-transform group-hover:translate-x-0.5 dark:bg-background">
              <ChevronRight className="h-5 w-5" />
            </span>
          </Link>
        ))}
      </div>

      {/* แถวล่าง: ตารางงานวันนี้ / การจองที่จะถึงนี้ / แจ้งเตือน */}
      <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-[1fr_1.2fr_20rem]">
        {/* ตารางงานของวัน — ไทม์ไลน์เรียงตามเวลา · ตอนเป็น 2 คอลัมน์ให้สูงเท่าการ์ดขวา 2 ใบ จะได้ไม่เหลือช่องว่าง */}
        <Card className="rounded-3xl md:max-2xl:row-span-2">
          <CardHeader className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-pink-100 text-primary dark:bg-pink-950">
              <CalendarDays className="h-5 w-5" />
            </span>
            <CardTitle className="text-lg font-bold">
              {isToday ? t.dashboard.todaySchedule : t.dashboard.todayScheduleOn(dateLabel)}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1">
            {scheduleList.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {isToday ? t.dashboard.noScheduleToday : t.dashboard.noScheduleOn(dateLabel)}
              </p>
            ) : (
              <ul>
                {scheduleList.map((ev, i) => {
                  const info = eventInfo(t, ev.kind);
                  const last = i === scheduleList.length - 1;
                  return (
                    <li key={ev.id} className="flex gap-3">
                      <span className="w-12 shrink-0 pt-0.5 text-sm font-medium tabular-nums">
                        {formatTime(ev.time, locale)}
                      </span>
                      <div className="flex flex-col items-center">
                        <span
                          className={cn(
                            "mt-1.5 h-3 w-3 shrink-0 rounded-full ring-4 ring-pink-50 dark:ring-pink-950/40",
                            info.dot
                          )}
                        />
                        {!last && <span className="w-0.5 flex-1 bg-pink-100 dark:bg-border" />}
                      </div>
                      <div
                        className={cn(
                          "flex min-w-0 flex-1 items-start justify-between gap-2",
                          !last && "mb-3 border-b border-pink-100 pb-3 dark:border-border"
                        )}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[15px] font-semibold">{info.title}</div>
                          <div className="truncate text-sm text-muted-foreground">{ev.name}</div>
                        </div>
                        <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium", info.badge)}>
                          {info.category}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
          {(showAllSchedule || todayEvents.length > SCHEDULE_LIMIT) && (
            <div className="flex justify-center px-4">
              <Link
                href={buildHref({ schedule: !showAllSchedule })}
                scroll={false}
                className="inline-flex items-center gap-2 rounded-full border border-pink-200 px-4 py-1.5 text-sm font-medium transition-colors hover:bg-accent/30 dark:border-border"
              >
                {showAllSchedule ? t.dashboard.showLess : t.dashboard.viewAllSchedule}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </Card>

        {/* การจองที่จะถึง */}
        <Card className="rounded-3xl">
          <CardHeader className="flex items-center justify-between gap-3 border-b border-pink-100 dark:border-border">
            <div className="flex items-center gap-3">
              <PawPrint className="h-7 w-7 text-primary" />
              <CardTitle className="text-lg font-bold">{t.dashboard.upcomingBookings}</CardTitle>
            </div>
            {(showAllUpcoming || upcomingAll.length > UPCOMING_LIMIT) && (
              <Link
                href={buildHref({ upcoming: !showAllUpcoming })}
                scroll={false}
                className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-foreground/80 transition-colors hover:text-primary"
              >
                {showAllUpcoming ? t.dashboard.showLess : t.dashboard.viewAll}
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </CardHeader>
          <CardContent>
            {upcomingList.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t.dashboard.noUpcomingBookings}</p>
            ) : (
              <ul className="divide-y divide-pink-100 dark:divide-border">
                {upcomingList.map((b) => {
                  const info = eventInfo(t, b.kind);
                  return (
                    <li key={b.orderId}>
                      <Link
                        href={`/orders/${b.orderId}`}
                        className="-mx-2 flex items-center gap-4 rounded-xl px-2 py-3 transition-colors hover:bg-accent/20"
                      >
                        <Avatar className="h-14 w-14 shrink-0 ring-2 ring-pink-100 dark:ring-border">
                          {b.photo && <AvatarImage src={b.photo} alt="" className="object-cover" />}
                          <AvatarFallback className="bg-pink-100 text-lg font-semibold text-primary dark:bg-pink-950">
                            {b.name.slice(0, 1).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm text-foreground/70">
                            {shortDay.format(b.time)} • {formatTime(b.time, locale)}
                          </div>
                          <div className="truncate text-[15px] font-semibold">
                            {info.category} – {b.name}
                          </div>
                        </div>
                        <span className={cn("shrink-0 rounded-full px-3 py-1 text-xs font-medium", info.badge)}>
                          {info.title}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* แจ้งเตือน — ใช้ข้อมูลชุดเดียวกับกระดิ่งมุมขวาบน (ลบกล้อง/คิวใหม่/สลิป/ยาเห็บหมัด/วันเกิด) */}
        <Card className="rounded-3xl">
          <CardHeader className="flex items-center justify-between gap-3 border-b border-pink-100 dark:border-border">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-pink-100 text-primary dark:bg-pink-950">
                <Bell className="h-5 w-5" />
              </span>
              <CardTitle className="text-lg font-bold">{t.dashboard.alertsTitle}</CardTitle>
            </div>
            {alerts.length > 0 && (
              <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-primary px-2 text-xs font-semibold text-primary-foreground tabular-nums">
                {alerts.length}
              </span>
            )}
          </CardHeader>
          <CardContent>
            {alerts.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t.dashboard.alertsEmpty}</p>
            ) : (
              <ul className="max-h-[26rem] divide-y divide-pink-100 overflow-y-auto dark:divide-border">
                {alerts.map((it) => {
                  const view = alertView(t, it, locale);
                  const RowIcon = view.icon;
                  return (
                    <li key={it.key}>
                      <Link
                        href={it.href}
                        className="-mx-2 flex items-start gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-accent/20"
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                            view.iconBg
                          )}
                        >
                          <RowIcon className={cn("h-4.5 w-4.5", view.iconColor)} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-muted-foreground">{view.label}</div>
                          <div className="text-[15px] leading-snug font-semibold">{view.title}</div>
                          {view.detail && (
                            <div className="truncate text-xs text-muted-foreground">{view.detail}</div>
                          )}
                        </div>
                        <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-muted-foreground" />
                      </Link>
                      {/* ปุ่มอยู่นอกลิงก์ — กดแล้วรายการหายไปโดยไม่ต้องเข้าไปในออเดอร์ */}
                      {it.kind === "CAMERA" && (
                        <CameraRemovedButton orderId={it.orderId} className="mb-3 ml-12 h-8 rounded-full" />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ออเดอร์ของวัน + ชิปกรองตามสถิติ */}
      <Card id="day-orders" className="mt-6 scroll-mt-24 rounded-3xl">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-lg font-bold">
            {isToday ? t.dashboard.ordersToday(dateLabel) : t.dashboard.ordersOn(dateLabel)}
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            <Link href={buildHref({ f: null }, "#day-orders")} className={chipClass(!activeFilter)}>
              {t.dashboard.clearFilter}
            </Link>
            {filterChips.map((c) => (
              <Link key={c.key} href={filterHref(c.key)} aria-pressed={activeFilter === c.key} className={chipClass(activeFilter === c.key)}>
                {c.label}
                <span className="tabular-nums opacity-80">{c.value}</span>
              </Link>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {dayOrderList.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <ReceiptText className="h-10 w-10 text-muted-foreground opacity-40" />
              <p className="text-sm text-muted-foreground">
                {isToday ? t.dashboard.noOrdersToday : t.dashboard.noOrdersOn(dateLabel)}
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {dayOrderList.map((o) => {
                const paidSum = o.payments
                  .filter((p) => p.status === "VERIFIED")
                  .reduce((sum, p) => sum + p.amount, 0);
                const isUnderpaid = o.status === "COMPLETED" && paidSum < o.total;
                return (
                  <Link
                    key={o.id}
                    href={`/orders/${o.id}`}
                    className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-accent/50"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{o.code}</span>
                        <OrderStatusBadges info={getStatusBadgeInfo(o, user)} t={t} size="xs" />
                        {isUnderpaid && (
                          <Badge
                            variant="outline"
                            className="border-red-300 bg-red-50 text-[10px] font-semibold text-red-600 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400"
                          >
                            {t.dashboard.underpaidBadge}
                          </Badge>
                        )}
                      </div>
                      {/* แบบเดียวกับหน้าประวัติจอง: ลูกค้า · สัตว์เลี้ยง / วันที่จองคิว / วันที่ทำรายการ */}
                      <div className="truncate text-xs text-muted-foreground">
                        {[
                          o.customer ? t.orders.customerLine(o.customer.name) : t.common.walkInCustomer,
                          o.pet && t.orders.petLine(o.pet.name),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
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
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
