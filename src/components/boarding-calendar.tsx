"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import type { OrderStatus } from "@/generated/prisma/enums";
import { calendarOrderStatusColor } from "@/lib/labels";
import { monthTableStyle, type RangeView } from "@/lib/calendar-range";
import { cn } from "@/lib/utils";
import { HotelTabs } from "@/components/hotel-tabs";
import { PawPrint } from "@/components/dashboard-illustrations";
import { SpeciesIcon } from "@/components/species-icon";
import { CalendarRangeToolbar, OrderStatusLegend } from "@/components/calendar-range-toolbar";

export type BoardingView = RangeView;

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
  branchCode?: string | null;
};

function stripRoomPrefix(name: string) {
  return name.replace(/^(?:ห้อง|Room)\s*[A-G]\s*/i, "").trim() || name;
}

export function BoardingCalendar(p: Props) {
  const th = p.locale === "th";
  const [category, setCategory] = useState<string>("all");
  const L = th ? { today: "วันนี้", all: "ทั้งหมด" } : { today: "Today", all: "All" };

  const totalRooms = p.sections.reduce((s, sec) => s + sec.roomTypeCount, 0);
  const visibleSections = category === "all" ? p.sections : p.sections.filter((s) => s.categoryId === category);
  const colCount = p.days.length + 1;
  const monthMode = p.view === "month";

  return (
    <div className="relative mx-auto max-w-[1800px]">
      <CalendarRangeToolbar
        locale={p.locale}
        basePath="/boarding"
        tabs={<HotelTabs active="booking" variant="pastel" />}
        view={p.view}
        start={p.start}
        today={p.today}
        year={p.year}
        month={p.month}
        yearOptions={p.yearOptions}
        monthsWithBookings={p.monthsWithBookings}
        prevStart={p.prevStart}
        nextStart={p.nextStart}
        rangeLabel={p.rangeLabel}
      />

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
                    ? "border-pink-200 bg-pink-50 font-semibold text-primary dark:border-pink-500/30 dark:bg-pink-500/15"
                    : "border-pink-100/90 bg-white text-foreground/80 shadow-xs hover:border-pink-200 hover:bg-pink-50/40 dark:border-border dark:bg-card dark:hover:border-pink-500/30 dark:hover:bg-pink-500/10"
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
        <OrderStatusLegend locale={p.locale} boarding />
      </div>

      {/* ตารางคิวห้องพัก */}
      <div className="mt-3 max-h-[calc(100vh-260px)] min-h-[420px] overflow-auto rounded-3xl border border-pink-100/90 bg-white shadow-[0_4px_20px_rgba(236,72,153,0.06)] dark:border-border dark:bg-card">
        {/* ทั้งเดือน: คอลัมน์วันกว้างเท่ามุมมอง 14 วัน แล้วเลื่อนไปทางขวา */}
        <table
          className={cn("table-fixed border-separate border-spacing-0 text-sm", !monthMode && "w-full min-w-[1118px]")}
          style={monthMode ? monthTableStyle(240, p.days.length) : undefined}
        >
          <colgroup>
            <col className="w-[240px]" />
            {p.days.map((d) => (
              <col key={d.dateStr} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-30 w-[240px] border-r border-b border-pink-100/60 bg-white px-4 py-2 text-left dark:border-border dark:bg-card text-xs font-semibold text-muted-foreground">
                {p.roomColumnHeader}
              </th>
              {p.days.map((d) => (
                <th
                  key={d.dateStr}
                  className={cn(
                    "sticky top-0 z-20 border-b border-pink-100/60 px-0.5 py-1 text-center text-xs font-medium",
                    "min-w-[68px]",
                    d.isWeekend && !d.isToday ? "bg-[#fff5f8] text-[#e13b83] dark:bg-[#2a2228] dark:text-pink-300" : "bg-white text-muted-foreground dark:bg-card"
                  )}
                >
                  <div
                    className={cn(
                      "flex flex-col items-center rounded-2xl px-1 py-1.5",
                      d.isToday && "mx-0.5 bg-gradient-to-b from-[#f0629e] to-[#e13b83] text-white shadow-sm"
                    )}
                  >
                  <div className={cn(!d.isToday && !d.isWeekend && "text-muted-foreground")}>{d.weekday}</div>
                  <div
                    className={cn(
                      "text-base leading-tight font-bold",
                      d.isToday ? "text-white" : !d.isWeekend && "text-foreground"
                    )}
                  >
                    {d.day}
                  </div>
                  {d.isToday ? (
                    <div className="mt-0.5 h-3.5 text-[10px] leading-[14px] font-semibold text-white">{L.today}</div>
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
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleSections.map((section) => (
              <SectionRows
                key={section.categoryId}
                section={section}
                colCount={colCount}
                days={p.days}
                branchCode={p.branchCode}
              />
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
  branchCode,
}: {
  section: BoardingSection;
  colCount: number;
  days: BoardingDay[];
  branchCode?: string | null;
}) {
  const dayByDate = new Map(days.map((d) => [d.dateStr, d]));
  const cellBg = (dateStr: string) => {
    const d = dayByDate.get(dateStr);
    if (d?.isToday) return "bg-[#fff3f7]/70 dark:bg-pink-500/10";
    if (d?.isWeekend) return "bg-[#fff8fa]/60 dark:bg-pink-500/5";
    return "bg-white dark:bg-card";
  };

  return (
    <>
      <tr>
        <td colSpan={colCount} className="border-y border-pink-100/70 bg-[#fff7fa] p-0 dark:border-border dark:bg-muted/40">
          <div className="sticky left-0 flex w-fit items-center gap-2 px-4 py-1">
            <span className="text-[11px] font-semibold tracking-wide text-[#e13b83]/80 dark:text-pink-300/90">{section.categoryName}</span>
          </div>
        </td>
      </tr>
      {section.rows.map((room) => {
        if (room.kind === "type") {
          // แถวหัวข้อประเภทห้องที่มีห้องย่อย
          return (
            <tr key={`type-${room.roomId}`}>
              <td
                className="sticky left-0 z-10 border-r border-b border-pink-100/60 bg-[#fff3f7] px-3 py-1.5 align-middle dark:border-border dark:bg-muted/60"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-200/75 text-[#e13b83] dark:bg-pink-500/20 dark:text-pink-300">
                    <PawPrint className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <span className="text-xs font-bold whitespace-nowrap">{stripRoomPrefix(room.name)}</span>
                  </div>
                </div>
              </td>
              {days.map((d) => (
                <td key={d.dateStr} className="border-r border-b border-pink-100/60 bg-[#fff3f7] dark:border-border dark:bg-muted/60" />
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
        const newOrderHref = (dateStr: string) => {
          const params = new URLSearchParams({ roomId: room.roomId, checkIn: dateStr });
          if (room.roomUnitId) params.set("roomUnitId", room.roomUnitId);
          if (branchCode && branchCode !== "all") params.set("branch", branchCode);
          return `/orders/new?${params.toString()}`;
        };
        return lanes.map((segments, laneIndex) => {
          const last = laneIndex === lanes.length - 1;
          return (
            <tr key={`${room.roomId}-${room.roomUnitId ?? ""}-${laneIndex}`}>
              {laneIndex === 0 && (
                <td
                  rowSpan={lanes.length}
                  className="sticky left-0 z-10 border-r border-b border-pink-100/60 bg-white px-3 py-2 align-middle dark:border-border dark:bg-card"
                >
                  {isUnit ? (
                    <div className="flex items-center gap-2 py-0.5 pl-9">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[#ef5a97]" />
                      <span className="text-xs font-medium whitespace-nowrap">{room.name}</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-200/75 text-[#e13b83] dark:bg-pink-500/20 dark:text-pink-300">
                        <PawPrint className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold whitespace-nowrap">{stripRoomPrefix(room.name)}</div>
                      </div>
                    </div>
                  )}
                </td>
              )}
              {segments.map((seg) =>
                seg.kind === "empty" ? (
                  <td
                    key={seg.dateStr}
                    className={cn("border-r border-pink-100/60 p-0.5", last && "border-b", cellBg(seg.dateStr))}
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
                    className={cn("border-r border-pink-100/60 p-1", last && "border-b", cellBg(seg.startDateStr))}
                  >
                    <Link
                      href={`/orders/${seg.orderId}`}
                      title={`${seg.name} · ${seg.statusLabel}${seg.tags}`}
                      className={cn(
                        "flex h-7 items-center justify-center gap-1.5 overflow-hidden rounded-lg border px-1.5 text-[11px] leading-[18px] whitespace-nowrap shadow-xs transition-opacity hover:opacity-80",
                        calendarOrderStatusColor[seg.status]
                      )}
                    >
                      <span className="max-w-full shrink-0 truncate font-bold">
                        {seg.continuesFromBefore && seg.status !== "COMPLETED" && "← "}
                        {seg.name}
                        {seg.continuesAfter && seg.status !== "COMPLETED" && " →"}
                      </span>
                      {/* แสดงแค่ชื่อสัตว์กับสถานะ — พี่เลี้ยง/บริการเสริมดูได้ตอนชี้หรือกดเข้าออเดอร์ */}
                      <span className="hidden min-w-0 truncate opacity-80 sm:inline">{seg.statusLabel}</span>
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
