"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { OrderStatus } from "@/generated/prisma/enums";
import { orderStatusColor } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { HotelTabs } from "@/components/hotel-tabs";
import { SpeciesIcon } from "@/components/species-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type BoardingView = "14d" | "month";

export type BoardingDay = {
  dateStr: string;
  day: number;
  weekday: string;
  isToday: boolean;
  isWeekend: boolean;
  dogs: number;
  cats: number;
};

export type BoardingSegment =
  | { kind: "empty"; dateStr: string }
  | {
      kind: "booking";
      startDateStr: string;
      days: number;
      continuesFromBefore: boolean;
      continuesAfter: boolean;
      orderId: string;
      status: OrderStatus;
      name: string;
      statusLabel: string;
      tags: string;
    };

export type BoardingSection = {
  categoryId: string;
  categoryName: string;
  /** จำนวนประเภทห้องในหมวด (ไม่นับห้องย่อย) — ใช้บนป้ายตัวกรองหมวด */
  roomTypeCount: number;
  rows: {
    /** room = ห้องที่ไม่มีห้องย่อย (แสดงแบบเดิม), type = แถวหัวข้อประเภทห้อง, unit = แถวห้องย่อย */
    kind: "room" | "type" | "unit";
    roomId: string;
    roomUnitId: string | null;
    unitCount: number;
    name: string;
    letter: string;
    subline: string;
    lanes: BoardingSegment[][];
  }[];
};

type Props = {
  locale: "th" | "en";
  roomColumnHeader: string;
  noRooms: string;
  view: BoardingView;
  start: string;
  today: string;
  year: number;
  month: number;
  yearOptions: number[];
  monthsWithBookings: number[];
  prevStart: string;
  nextStart: string;
  rangeLabel: string;
  days: BoardingDay[];
  sections: BoardingSection[];
};

const pad2 = (n: number) => String(n).padStart(2, "0");

const LEGEND: OrderStatus[] = [
  "PENDING_APPROVAL",
  "PENDING_PAYMENT",
  "DEPOSIT_PAID",
  "PAID",
  "IN_PROGRESS",
  "COMPLETED",
];

const LEGEND_TH: Partial<Record<OrderStatus, string>> = {
  PENDING_APPROVAL: "รอเช็คคิว",
  PENDING_PAYMENT: "รอชำระเงิน",
  DEPOSIT_PAID: "จ่ายมัดจำแล้ว",
  PAID: "ชำระแล้ว",
  IN_PROGRESS: "กำลังดำเนินการ",
  COMPLETED: "รายการเสร็จสิ้น",
};
const LEGEND_EN: Partial<Record<OrderStatus, string>> = {
  PENDING_APPROVAL: "Awaiting approval",
  PENDING_PAYMENT: "Pending payment",
  DEPOSIT_PAID: "Deposit paid",
  PAID: "Paid",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
};

function href(start: string, view: BoardingView) {
  return `/boarding?start=${start}&view=${view}`;
}

export function BoardingCalendar(p: Props) {
  const th = p.locale === "th";
  const [category, setCategory] = useState<string>("all");
  const L = th
    ? {
        today: "วันนี้",
        year: "ปี",
        d14: "14 วัน",
        month: "ทั้งเดือน",
        all: "ทั้งหมด",
        rooms: (n: number) => `${n} ห้อง`,
        prevYear: "ปีก่อนหน้า",
        nextYear: "ปีถัดไป",
        pickYear: "เลือกปี",
        prev: "ช่วงก่อนหน้า",
        next: "ช่วงถัดไป",
        months: ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."],
      }
    : {
        today: "Today",
        year: "Year",
        d14: "14 days",
        month: "Month",
        all: "All",
        rooms: (n: number) => `${n} rooms`,
        prevYear: "Previous year",
        nextYear: "Next year",
        pickYear: "Select year",
        prev: "Previous",
        next: "Next",
        months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
      };
  const legendLabels = th ? LEGEND_TH : LEGEND_EN;
  const yearLabel = (y: number) => String(th ? y + 543 : y);

  // เปลี่ยนปี: ไปวันที่ 1 ของเดือนเดิมในปีใหม่ (คงมุมมองเดิม)
  const yearHref = (y: number) => href(`${y}-${pad2(p.month)}-01`, p.view);
  const todayHref = p.view === "month" ? href(`${p.today.slice(0, 8)}01`, "month") : href(p.today, "14d");
  const monthViewStart = `${p.start.slice(0, 8)}01`;

  const totalRooms = p.sections.reduce((s, sec) => s + sec.roomTypeCount, 0);
  const visibleSections = category === "all" ? p.sections : p.sections.filter((s) => s.categoryId === category);
  const colCount = p.days.length + 1;
  const monthMode = p.view === "month";

  const navBtn =
    "flex h-9 w-9 items-center justify-center rounded-lg text-primary transition-colors hover:bg-primary/10";

  return (
    <div className="mx-auto max-w-[1400px]">
      <div className="mb-7 flex">
        <HotelTabs active="booking" />
      </div>

      {/* แถบเลือกปี + เดือน */}
      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-3 shadow-sm md:flex-row md:items-center md:gap-4">
        <div className="flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-primary/15 bg-primary/5 p-1 md:self-auto">
          <Link href={yearHref(p.year - 1)} aria-label={L.prevYear} className={navBtn}>
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={L.pickYear}
              className="flex h-9 items-center gap-1.5 rounded-lg border bg-card px-3 text-base font-bold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="text-xs font-medium text-muted-foreground">{L.year}</span>
              {yearLabel(p.year)}
              <ChevronDown className="h-3.5 w-3.5 text-primary" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" className="min-w-28">
              {p.yearOptions.map((y) => (
                <DropdownMenuItem
                  key={y}
                  render={<Link href={yearHref(y)} />}
                  className={cn("justify-center font-medium", y === p.year && "bg-primary/10 font-bold text-primary")}
                >
                  {yearLabel(y)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Link href={yearHref(p.year + 1)} aria-label={L.nextYear} className={navBtn}>
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="hidden h-9 w-px bg-border md:block" />

        <div className="grid flex-1 grid-cols-6 gap-1.5 md:grid-cols-12">
          {L.months.map((label, i) => {
            const m = i + 1;
            const active = m === p.month;
            const has = p.monthsWithBookings.includes(m);
            return (
              <Link
                key={m}
                href={href(`${p.year}-${pad2(m)}-01`, p.view)}
                aria-current={active ? "date" : undefined}
                className={cn(
                  "relative flex h-10 items-center justify-center rounded-xl border text-sm font-medium transition-colors",
                  active
                    ? "border-primary bg-primary font-bold text-primary-foreground shadow-sm"
                    : "bg-card text-foreground/80 hover:border-primary/40 hover:bg-primary/5"
                )}
              >
                {label}
                {has && (
                  <span
                    className={cn(
                      "absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full",
                      active ? "bg-primary-foreground" : "bg-primary"
                    )}
                  />
                )}
              </Link>
            );
          })}
        </div>
      </div>

      {/* ปุ่มวันนี้ + เลื่อนช่วง + สลับมุมมอง */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={todayHref}
            className="flex h-9 items-center gap-1.5 rounded-xl border bg-card px-3.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/5"
          >
            <CalendarDays className="h-4 w-4" />
            {L.today}
          </Link>
          <div className="flex h-9 items-center overflow-hidden rounded-xl border bg-card">
            <Link
              href={href(p.prevStart, p.view)}
              aria-label={L.prev}
              className="flex h-9 w-9 items-center justify-center bg-primary/5 text-primary hover:bg-primary/10"
            >
              <ChevronLeft className="h-4 w-4" />
            </Link>
            <span className="px-4 text-sm font-semibold whitespace-nowrap">{p.rangeLabel}</span>
            <Link
              href={href(p.nextStart, p.view)}
              aria-label={L.next}
              className="flex h-9 w-9 items-center justify-center bg-primary/5 text-primary hover:bg-primary/10"
            >
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
        <div className="flex h-9 items-center rounded-xl bg-primary/10 p-1">
          <Link
            href={href(p.start, "14d")}
            className={cn(
              "flex h-7 items-center rounded-lg px-3.5 text-xs font-semibold transition-colors",
              !monthMode ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-primary"
            )}
          >
            {L.d14}
          </Link>
          <Link
            href={href(monthViewStart, "month")}
            className={cn(
              "flex h-7 items-center rounded-lg px-3.5 text-xs font-semibold transition-colors",
              monthMode ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-primary"
            )}
          >
            {L.month}
          </Link>
        </div>
      </div>

      {/* ตัวกรองหมวดห้อง + คำอธิบายสีสถานะ */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "all", name: L.all, count: totalRooms },
            ...p.sections.map((s) => ({ id: s.categoryId, name: s.categoryName, count: s.roomTypeCount })),
          ].map((c) => {
            const on = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                aria-pressed={on}
                className={cn(
                  "flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors",
                  on
                    ? "border-primary/40 bg-primary/15 font-bold text-primary"
                    : "bg-card text-foreground/80 hover:border-primary/30 hover:bg-primary/5"
                )}
              >
                {c.name}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-[10px] font-semibold",
                    on ? "bg-card text-primary" : "bg-primary/10 text-primary/80"
                  )}
                >
                  {c.count}
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          {LEGEND.map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span className={cn("h-3 w-3 rounded border", orderStatusColor[s])} />
              {legendLabels[s]}
            </span>
          ))}
        </div>
      </div>

      {/* ตารางคิวห้องพัก */}
      <div className="mt-3 overflow-x-auto rounded-2xl border bg-card shadow-sm">
        <table className={cn("w-full border-collapse text-sm", monthMode && "min-w-[1900px]")}>
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-30 w-[250px] min-w-[230px] border-r border-b bg-card px-4 py-2 text-left text-xs font-semibold text-muted-foreground">
                {p.roomColumnHeader}
              </th>
              {p.days.map((d) => (
                <th
                  key={d.dateStr}
                  className={cn(
                    "sticky top-0 z-20 border-b px-1 py-2 text-center text-xs font-medium",
                    monthMode ? "min-w-[52px]" : "min-w-[68px]",
                    d.isToday
                      ? "bg-primary text-primary-foreground"
                      : d.isWeekend
                        ? "bg-primary/5 text-primary"
                        : "bg-card text-muted-foreground"
                  )}
                >
                  <div className={cn(!d.isToday && !d.isWeekend && "text-muted-foreground")}>{d.weekday}</div>
                  <div className={cn("text-base leading-tight font-bold", !d.isToday && !d.isWeekend && "text-foreground")}>
                    {d.day}
                  </div>
                  {d.isToday ? (
                    <div className="mt-0.5 h-3.5 text-[10px] leading-[14px] font-semibold">{L.today}</div>
                  ) : (
                    <div className="mt-0.5 flex h-3.5 items-center justify-center gap-1 text-[9px] leading-none font-normal text-muted-foreground/80">
                      {d.dogs > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <SpeciesIcon species="DOG" className="h-2.5 w-2.5" /> {d.dogs}
                        </span>
                      )}
                      {d.cats > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <SpeciesIcon species="CAT" className="h-2.5 w-2.5" /> {d.cats}
                        </span>
                      )}
                    </div>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleSections.map((section) => (
              <SectionRows key={section.categoryId} section={section} colCount={colCount} days={p.days} roomsLabel={L.rooms} />
            ))}
            {visibleSections.length === 0 && (
              <tr>
                <td colSpan={colCount} className="px-3 py-10 text-center text-muted-foreground">
                  {p.noRooms}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SectionRows({
  section,
  colCount,
  days,
  roomsLabel,
}: {
  section: BoardingSection;
  colCount: number;
  days: BoardingDay[];
  roomsLabel: (n: number) => string;
}) {
  const dayByDate = new Map(days.map((d) => [d.dateStr, d]));
  const cellBg = (dateStr: string) => {
    const d = dayByDate.get(dateStr);
    if (d?.isToday) return "bg-primary/[0.07]";
    if (d?.isWeekend) return "bg-primary/[0.03]";
    return "bg-card";
  };

  return (
    <>
      <tr>
        <td colSpan={colCount} className="border-y border-primary/15 bg-primary/10 p-0">
          <div className="sticky left-0 flex w-fit items-center gap-2 px-4 py-1.5">
            <span className="text-xs font-bold tracking-wide text-primary">{section.categoryName}</span>
            <span className="rounded-full bg-card px-2 py-px text-[10px] font-semibold text-primary">
              {roomsLabel(section.roomTypeCount)}
            </span>
          </div>
        </td>
      </tr>
      {section.rows.map((room) => {
        if (room.kind === "type") {
          // แถวหัวข้อประเภทห้องที่มีห้องย่อย
          return (
            <tr key={`type-${room.roomId}`}>
              <td
                className="sticky left-0 z-10 border-r border-b border-primary/10 bg-primary/[0.04] px-3 py-1.5 align-middle"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-xs font-extrabold text-primary">
                    {room.letter}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold whitespace-nowrap">{room.name}</span>
                    </div>
                    {room.subline && (
                      <div className="mt-0.5 text-[11px] whitespace-nowrap text-muted-foreground">{room.subline}</div>
                    )}
                  </div>
                </div>
              </td>
              {days.map((d) => (
                <td key={d.dateStr} className={cn("border-r border-b border-primary/10", cellBg(d.dateStr), "bg-primary/[0.04]")} />
              ))}
            </tr>
          );
        }
        const isUnit = room.kind === "unit";
        // ห้องย่อยกันจองซ้ำ → ไม่ต้องมีแถว + เพิ่มด้านล่าง ให้แถบจองกับปุ่ม + ของวันที่ว่างอยู่แถวเดียวกัน
        let lanes = room.lanes;
        const coveredDays = new Set<string>();
        if (isUnit) {
          const dayIndex = new Map(days.map((d, i) => [d.dateStr, i]));
          for (const lane of room.lanes) {
            for (const seg of lane) {
              if (seg.kind !== "booking") continue;
              const start = dayIndex.get(seg.startDateStr);
              if (start === undefined) continue;
              for (let k = 0; k < seg.days; k++) if (days[start + k]) coveredDays.add(days[start + k].dateStr);
            }
          }
          const lastLane = room.lanes[room.lanes.length - 1];
          if (room.lanes.length > 1 && lastLane.every((seg) => seg.kind === "empty")) {
            lanes = room.lanes.slice(0, -1);
          }
        }
        const newOrderHref = (dateStr: string) =>
          `/orders/new?roomId=${room.roomId}${room.roomUnitId ? `&roomUnitId=${room.roomUnitId}` : ""}&checkIn=${dateStr}`;
        return lanes.map((segments, laneIndex) => {
          const last = laneIndex === lanes.length - 1;
          return (
            <tr key={`${room.roomId}-${room.roomUnitId ?? ""}-${laneIndex}`}>
              {laneIndex === 0 && (
                <td
                  rowSpan={lanes.length}
                  className="sticky left-0 z-10 border-r border-b bg-card px-3 py-2 align-middle"
                >
                  {isUnit ? (
                    <div className="flex items-center gap-2 py-0.5 pl-9">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary/50" />
                      <span className="text-xs font-medium whitespace-nowrap">{room.name}</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-sm font-extrabold text-primary">
                        {room.letter}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold whitespace-nowrap">{room.name}</div>
                        {room.subline && (
                          <div className="mt-0.5 text-[11px] whitespace-nowrap text-muted-foreground">{room.subline}</div>
                        )}
                      </div>
                    </div>
                  )}
                </td>
              )}
              {segments.map((seg) =>
                seg.kind === "empty" ? (
                  <td
                    key={seg.dateStr}
                    className={cn("border-r p-0.5", last && "border-b", cellBg(seg.dateStr))}
                  >
                    {!(isUnit && coveredDays.has(seg.dateStr)) && (
                      <Link
                        href={newOrderHref(seg.dateStr)}
                        className="flex h-7 items-center justify-center rounded-md text-muted-foreground/30 transition-colors hover:bg-primary/10 hover:text-primary"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </td>
                ) : (
                  <td
                    key={seg.startDateStr}
                    colSpan={seg.days}
                    className={cn("border-r p-1", last && "border-b", cellBg(seg.startDateStr))}
                  >
                    <Link
                      href={`/orders/${seg.orderId}`}
                      title={`${seg.name} · ${seg.statusLabel}${seg.tags}`}
                      className={cn(
                        "flex h-7 items-center gap-1.5 overflow-hidden rounded-lg border px-2 text-[11px] leading-none whitespace-nowrap shadow-xs transition-opacity hover:opacity-80",
                        orderStatusColor[seg.status]
                      )}
                    >
                      <span className="truncate font-bold">
                        {seg.continuesFromBefore && seg.status !== "COMPLETED" && "← "}
                        {seg.name}
                        {seg.continuesAfter && seg.status !== "COMPLETED" && " →"}
                      </span>
                      <span className="hidden truncate opacity-80 sm:inline">
                        {seg.statusLabel}
                        {seg.tags}
                      </span>
                    </Link>
                  </td>
                )
              )}
            </tr>
          );
        });
      })}
    </>
  );
}
