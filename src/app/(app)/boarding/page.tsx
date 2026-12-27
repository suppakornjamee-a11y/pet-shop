import { prisma } from "@/lib/prisma";
import {
  todayThaiStr,
  dateRangeThai,
  addDaysThai,
  thaiDayRange,
  isValidDateStr,
} from "@/lib/slots";
import { isSlotHolding } from "@/lib/booking";
import { buildRoomGrid, countSpeciesByDate, type GridBooking, type GridSection } from "@/lib/room-grid";
import { roomDimensionLabel, roomUnitDisplayName } from "@/lib/room-label";
import { formatBaht } from "@/lib/format";
import { BoardingCalendar, type BoardingView, type BoardingSection } from "@/components/boarding-calendar";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { requireStaffUser } from "@/lib/auth-helpers";
import { branchWhere, getBranchScope, requestedBranchParam } from "@/lib/branch";
import { BranchPageFilter } from "@/components/branch-page-filter";

const WINDOW_DAYS = 14;

const pad2 = (n: number) => String(n).padStart(2, "0");

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** เลื่อนไปวันที่ 1 ของเดือนที่ห่างจากเดือนของ dateStr ไป n เดือน */
function addMonthsFirst(dateStr: string, n: number): string {
  const [y, m] = dateStr.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 10);
}

/** ตัวอักษรห้องจากชื่อ เช่น "ห้อง A Size S คอกกระจก" → "A" ถ้าไม่เข้าแบบนี้ใช้ตัวอักษรแรกของชื่อ */
function roomLetter(name: string): string {
  const m = name.match(/^ห้อง\s*([A-Za-z])/);
  return (m ? m[1] : name.trim().charAt(0)).toUpperCase();
}

export default async function BoardingPage(props: PageProps<"/boarding">) {
  await requireStaffUser();
  const sp = await props.searchParams;
  const scope = await getBranchScope(requestedBranchParam(sp));
  const locale = await getLocale();
  const t = getDictionary(locale);
  const today = todayThaiStr();
  const view: BoardingView = sp.view === "month" ? "month" : "14d";
  let start = typeof sp.start === "string" && isValidDateStr(sp.start) ? sp.start : today;
  // มุมมองทั้งเดือนเริ่มที่วันที่ 1 เสมอ
  if (view === "month") start = `${start.slice(0, 8)}01`;

  const [startYear, startMonth] = start.split("-").map(Number);
  const dateRange =
    view === "month"
      ? dateRangeThai(start, daysInMonth(startYear, startMonth))
      : dateRangeThai(start, WINDOW_DAYS);
  const prevStart = view === "month" ? addMonthsFirst(start, -1) : addDaysThai(start, -WINDOW_DAYS);
  const nextStart = view === "month" ? addMonthsFirst(start, 1) : addDaysThai(start, WINDOW_DAYS);

  const rangeStart = thaiDayRange(dateRange[0]).start;
  const rangeEnd = thaiDayRange(dateRange[dateRange.length - 1]).end;
  // ปีที่เลือกในแถบเดือน (ปีของวันเริ่มต้นที่แสดง)
  const yearStart = thaiDayRange(`${startYear}-01-01`).start;
  const yearEnd = thaiDayRange(`${startYear + 1}-01-01`).start;

  const orderSelect = {
    customer: true,
    pet: true,
    payments: { select: { status: true, expiresAt: true } },
  } as const;

  const [rooms, rawOrders, yearOrders] = await Promise.all([
    prisma.room.findMany({
      where: { ...branchWhere(scope), active: true, category: { active: true } },
      include: {
        category: true,
        units: { where: { active: true }, orderBy: { sortOrder: "asc" } },
      },
      orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    }),
    prisma.order.findMany({
      where: {
        ...branchWhere(scope),
        roomId: { not: null },
        checkInAt: { lt: rangeEnd },
        checkOutAt: { gt: rangeStart },
      },
      include: orderSelect,
    }),
    prisma.order.findMany({
      where: {
        ...branchWhere(scope),
        roomId: { not: null },
        room: { active: true, category: { active: true } },
        checkInAt: { lt: yearEnd },
        checkOutAt: { gt: yearStart },
      },
      include: orderSelect,
    }),
  ]);

  // ห้องย่อย: ประเภทห้องที่มีห้องย่อยจะแสดงเป็นแถวย่อยทีละห้อง — ออเดอร์เก่าที่ยังไม่ระบุห้องย่อย
  // (หรือระบุห้องย่อยที่ปิดไปแล้ว) ให้แสดงในห้องย่อยแรกของประเภทนั้น เพื่อไม่ให้การจองหายไปจากตาราง
  const unitsByRoom = new Map(rooms.map((r) => [r.id, r.units]));
  const unitKey = (roomId: string, roomUnitId: string | null) => {
    const units = unitsByRoom.get(roomId) ?? [];
    if (units.length === 0) return roomId;
    return roomUnitId && units.some((u) => u.id === roomUnitId) ? roomUnitId : units[0].id;
  };

  const bookings = rawOrders
    .filter((o) => o.roomId && o.checkInAt && o.checkOutAt && isSlotHolding(o))
    .map(
      (o) =>
        ({
          orderId: o.id,
          roomId: unitKey(o.roomId!, o.roomUnitId),
          status: o.status,
          customerName: o.customer?.name ?? "-",
          petName: o.pet?.name ?? null,
          petBreed: o.pet?.breed ?? null,
          petSpecies: o.pet?.species ?? null,
          checkInAt: o.checkInAt!,
          checkOutAt: o.checkOutAt!,
          nannyType: o.nannyType,
          depositAmount: o.depositAmount,
          vaccineComplete: o.vaccineComplete,
          lastFleaTickAt: o.lastFleaTickAt,
          fleaTickMedicine: o.fleaTickMedicine,
        }) satisfies GridBooking & { roomId: string }
    );

  // เดือน (1–12) ของปีที่เลือกที่มีคิวจองห้องที่แสดงได้อย่างน้อย 1 รายการ
  const monthSet = new Set<number>();
  for (const o of yearOrders) {
    if (!o.checkInAt || !o.checkOutAt || !isSlotHolding(o)) continue;
    for (let m = 1; m <= 12; m++) {
      const ms = thaiDayRange(`${startYear}-${pad2(m)}-01`).start;
      const me = thaiDayRange(addMonthsFirst(`${startYear}-${pad2(m)}-01`, 1)).start;
      if (o.checkInAt < me && o.checkOutAt > ms) monthSet.add(m);
    }
  }
  const monthsWithBookings = [...monthSet].sort((a, b) => a - b);

  const gridRooms = rooms.flatMap((r) => {
    const base = {
      categoryId: r.categoryId,
      categoryName: r.category.name,
      categorySortOrder: r.category.sortOrder,
      billingUnit: r.category.billingUnit,
    };
    if (r.units.length === 0) return [{ ...base, id: r.id, name: r.name, sortOrder: r.sortOrder }];
    return r.units.map((u) => ({ ...base, id: u.id, name: u.name, sortOrder: u.sortOrder }));
  });
  // id ของแถวในตาราง (ห้อง หรือ ห้องย่อย) → ห้อง/ห้องย่อยที่ปุ่ม + ต้องส่งต่อไปหน้าสร้างออเดอร์
  const rowTarget = new Map<string, { roomId: string; roomUnitId: string | null }>();
  for (const r of rooms) {
    if (r.units.length === 0) rowTarget.set(r.id, { roomId: r.id, roomUnitId: null });
    else for (const u of r.units) rowTarget.set(u.id, { roomId: r.id, roomUnitId: u.id });
  }

  const sections = buildRoomGrid(gridRooms, bookings, dateRange);
  const speciesCounts = countSpeciesByDate(bookings, dateRange);

  const mapLanes = (lanes: GridSection["rows"][number]["lanes"]) =>
    lanes.map((segments) =>
      segments.map((seg) =>
        seg.kind === "empty"
          ? { kind: "empty" as const, dateStr: seg.dateStr }
          : {
              kind: "booking" as const,
              startDateStr: seg.startDateStr,
              days: seg.days,
              continuesFromBefore: seg.continuesFromBefore,
              continuesAfter: seg.continuesAfter,
              orderId: seg.booking.orderId,
              status: seg.booking.status,
              name: seg.booking.petName ?? seg.booking.customerName,
              statusLabel: t.labels.orderStatus[seg.booking.status],
              tags:
                (seg.booking.nannyType === "REGULAR" ? t.boarding.nannyTag : "") +
                (seg.booking.nannyType === "VIP" ? t.boarding.nannyVipTag : "") +
                (seg.booking.depositAmount > 0 ? t.boarding.depositTag(seg.booking.depositAmount) : ""),
            }
      )
    );

  const uiSections = sections.map((section) => {
    const lanesByRowId = new Map(section.rows.map(({ room, lanes }) => [room.id, lanes]));
    const sectionRooms = rooms.filter((r) => r.categoryId === section.categoryId);
    const rows: BoardingSection["rows"] = [];
    for (const r of sectionRooms) {
      const dimension = roomDimensionLabel(r.equipment);
      const unit =
        r.category.billingUnit === "PER_NIGHT"
          ? locale === "th"
            ? "/คืน"
            : "/night"
          : locale === "th"
            ? "/ครั้ง"
            : "/visit";
      const subline = [dimension, `${formatBaht(r.pricePerNight)}${unit}`].filter(Boolean).join(" · ");
      if (r.units.length === 0) {
        // ห้องที่ไม่มีห้องย่อย (คอกพลาสติก) — แสดงแถวเดิมแบบไม่เปลี่ยน
        rows.push({
          kind: "room",
          roomId: r.id,
          roomUnitId: null,
          name: r.name,
          letter: roomLetter(r.name),
          subline,
          unitCount: 0,
          lanes: mapLanes(lanesByRowId.get(r.id) ?? []),
        });
        continue;
      }
      // ประเภทห้องที่มีห้องย่อย — แถวหัวข้อประเภทห้อง ตามด้วยแถวห้องย่อยทีละห้อง
      rows.push({
        kind: "type",
        roomId: r.id,
        roomUnitId: null,
        name: r.name,
        letter: roomLetter(r.name),
        subline,
        unitCount: r.units.length,
        lanes: [],
      });
      for (const u of r.units) {
        rows.push({
          kind: "unit",
          roomId: r.id,
          roomUnitId: u.id,
          name: roomUnitDisplayName(u.name, locale),
          letter: roomLetter(r.name),
          subline: "",
          unitCount: 0,
          lanes: mapLanes(lanesByRowId.get(u.id) ?? []),
        });
      }
    }
    return {
      categoryId: section.categoryId,
      categoryName: section.categoryName,
      roomTypeCount: sectionRooms.length,
      rows,
    };
  });

  const days = dateRange.map((d) => {
    const date = new Date(`${d}T00:00:00Z`);
    const dow = date.getUTCDay();
    return {
      dateStr: d,
      day: date.getUTCDate(),
      weekday: t.common.weekdaysShort[dow],
      isToday: d === today,
      isWeekend: dow === 0 || dow === 6,
      dogs: speciesCounts[d]?.dog ?? 0,
      cats: speciesCounts[d]?.cat ?? 0,
    };
  });

  const intlLocale = locale === "th" ? "th-TH" : "en-US";
  const fmt = new Intl.DateTimeFormat(intlLocale, { dateStyle: "medium", timeZone: "UTC" });
  const rangeLabel = `${fmt.format(new Date(`${dateRange[0]}T00:00:00Z`))} – ${fmt.format(
    new Date(`${dateRange[dateRange.length - 1]}T00:00:00Z`)
  )}`;

  const todayYear = Number(today.slice(0, 4));
  const yearOptions = Array.from({ length: 6 }, (_, i) => todayYear - 2 + i);
  if (!yearOptions.includes(startYear)) {
    yearOptions.push(startYear);
    yearOptions.sort((a, b) => a - b);
  }

  return (
    <>
    <BranchPageFilter scope={scope} />
    <BoardingCalendar
      locale={locale}
      roomColumnHeader={locale === "th" ? "ห้อง / คอก" : "Room / Cage"}
      noRooms={t.boarding.noRooms}
      view={view}
      start={start}
      today={today}
      year={startYear}
      month={startMonth}
      yearOptions={yearOptions}
      monthsWithBookings={monthsWithBookings}
      prevStart={prevStart}
      nextStart={nextStart}
      rangeLabel={rangeLabel}
      days={days}
      sections={uiSections}
    />
    </>
  );
}
