"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import type { OrderStatus } from "@/generated/prisma/enums";
import { calendarOrderStatusColor } from "@/lib/labels";
import type { RangeView } from "@/lib/calendar-range";
import { cn } from "@/lib/utils";
import { PawPrint, Sparkle } from "@/components/dashboard-illustrations";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * ส่วนหัวของตารางคิวแบบหน้าจองที่พัก — ใช้ร่วมกันทั้งห้องพัก อาบน้ำ บริการอื่นๆ และ Pet Taxi
 * แท็บด้านบน (ส่งเข้ามา) · แถบเลือกปี + เดือน (มีน้องหมาแมวโผล่) · ปุ่มวันนี้ + เลื่อนช่วง + สลับ 14 วัน/ทั้งเดือน
 * คืนค่าเป็น fragment: ลายตกแต่งวางแบบ absolute เทียบกับกล่อง relative ของหน้าที่เรียกใช้
 */

const pad2 = (n: number) => String(n).padStart(2, "0");

const LABELS = {
  th: {
    today: "วันนี้",
    year: "ปี",
    d14: "14 วัน",
    month: "ทั้งเดือน",
    prevYear: "ปีก่อนหน้า",
    nextYear: "ปีถัดไป",
    pickYear: "เลือกปี",
    prev: "ช่วงก่อนหน้า",
    next: "ช่วงถัดไป",
    months: ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."],
  },
  en: {
    today: "Today",
    year: "Year",
    d14: "14 days",
    month: "Month",
    prevYear: "Previous year",
    nextYear: "Next year",
    pickYear: "Select year",
    prev: "Previous",
    next: "Next",
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  },
};

export function CalendarRangeToolbar(p: {
  locale: "th" | "en";
  /** หน้าของตาราง เช่น /boarding, /calendar */
  basePath: string;
  /** query เพิ่มเติมที่ต้องติดไปทุกลิงก์ เช่น "&customerId=..." */
  extraQuery?: string;
  tabs: ReactNode;
  view: RangeView;
  start: string;
  today: string;
  year: number;
  month: number;
  yearOptions: number[];
  monthsWithBookings: number[];
  prevStart: string;
  nextStart: string;
  rangeLabel: string;
}) {
  const th = p.locale === "th";
  const L = LABELS[p.locale];
  const href = (start: string, view: RangeView) => `${p.basePath}?start=${start}&view=${view}${p.extraQuery ?? ""}`;
  const yearLabel = (y: number) => String(th ? y + 543 : y);
  // เปลี่ยนปี: ไปวันที่ 1 ของเดือนเดิมในปีใหม่ (คงมุมมองเดิม)
  const yearHref = (y: number) => href(`${y}-${pad2(p.month)}-01`, p.view);
  const todayHref = p.view === "month" ? href(`${p.today.slice(0, 8)}01`, "month") : href(p.today, "14d");
  const monthViewStart = `${p.start.slice(0, 8)}01`;
  const monthMode = p.view === "month";

  const navBtn =
    "flex h-8 w-8 items-center justify-center rounded-full text-[#e13b83] transition-colors hover:bg-pink-50 dark:text-pink-300 dark:hover:bg-pink-500/15";

  return (
    <>
      {/* ลายตกแต่งชมพูจาง ๆ ด้านบน (ไม่รับคลิก) */}
      <div aria-hidden className="pointer-events-none absolute -top-3 right-4 hidden h-16 w-72 select-none lg:block">
        <PawPrint className="absolute top-1 right-6 h-8 w-8 rotate-12 text-primary/15" />
        <PawPrint className="absolute top-7 right-28 h-5 w-5 -rotate-12 text-primary/10" />
        <Sparkle className="absolute top-0 right-20 h-3.5 w-3.5 text-pink-300/80" />
        <Sparkle className="absolute top-9 right-44 h-2.5 w-2.5 text-pink-300/70" />
      </div>

      <div className="relative mb-5 flex">{p.tabs}</div>

      {/* แถบเลือกปี + เดือน + น้องหมาและแมวโผล่พิงขอบบนฝั่งขวา */}
      <div className="relative flex flex-col gap-3 rounded-3xl border border-pink-100/80 bg-white px-3 py-2 shadow-[0_2px_10px_rgba(236,72,153,0.05)] dark:border-border dark:bg-card md:flex-row md:items-center md:gap-3 md:rounded-full">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/boarding-status-pets.png"
          alt=""
          aria-hidden
          className="pointer-events-none absolute right-8 bottom-full z-10 hidden w-[9.5rem] translate-y-[3px] select-none md:block lg:right-12 lg:w-[11rem]"
        />
        <div className="flex shrink-0 items-center gap-0.5 self-start rounded-full border border-pink-200/80 bg-white p-0.5 dark:border-border dark:bg-background md:self-auto">
          <Link href={yearHref(p.year - 1)} aria-label={L.prevYear} className={navBtn}>
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={L.pickYear}
              className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-base font-bold text-foreground outline-none hover:bg-pink-50 dark:hover:bg-pink-500/15 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <CalendarDays className="h-4 w-4 text-[#e13b83] dark:text-pink-300" aria-hidden />
              <span className="sr-only">{L.year}</span>
              {yearLabel(p.year)}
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

        <div className="hidden h-8 w-px bg-pink-100 md:block dark:bg-border" />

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
                  "relative flex h-9 items-center justify-center rounded-full border text-sm font-medium transition-colors",
                  active
                    ? "border-transparent bg-gradient-to-r from-[#f05294] to-[#e1307c] font-semibold text-white shadow-sm"
                    : "border-pink-100 bg-white text-foreground/80 hover:border-pink-200 hover:bg-pink-50 dark:border-border dark:bg-background dark:hover:border-pink-500/30 dark:hover:bg-pink-500/15"
                )}
              >
                {label}
                {has && (
                  <span
                    className={cn(
                      "absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full",
                      active ? "bg-white" : "bg-[#ef5a97]"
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
            className="flex h-9 items-center gap-1.5 rounded-full border border-pink-200/80 bg-pink-50/70 px-3.5 text-sm font-semibold text-primary transition-colors hover:bg-pink-100/70 dark:border-pink-500/30 dark:bg-pink-500/10 dark:hover:bg-pink-500/20"
          >
            <CalendarDays className="h-4 w-4" />
            {L.today}
          </Link>
          <div className="flex h-9 items-center rounded-full border border-pink-100/90 bg-white px-1 shadow-xs dark:border-border dark:bg-card">
            <Link
              href={href(p.prevStart, p.view)}
              aria-label={L.prev}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#e13b83] transition-colors hover:bg-pink-50 dark:text-pink-300 dark:hover:bg-pink-500/15"
            >
              <ChevronLeft className="h-4 w-4" />
            </Link>
            <CalendarDays className="ml-1.5 h-4 w-4 text-[#e13b83] dark:text-pink-300" aria-hidden />
            <span className="px-3 text-sm font-semibold whitespace-nowrap">{p.rangeLabel}</span>
            <Link
              href={href(p.nextStart, p.view)}
              aria-label={L.next}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#e13b83] transition-colors hover:bg-pink-50 dark:text-pink-300 dark:hover:bg-pink-500/15"
            >
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
        <div className="flex h-9 items-center rounded-full border border-pink-100/90 bg-white p-1 shadow-xs dark:border-border dark:bg-card">
          <Link
            href={href(p.start, "14d")}
            className={cn(
              "flex h-7 items-center rounded-full px-3.5 text-xs font-semibold transition-colors",
              !monthMode ? "bg-pink-50 font-bold text-[#e13b83] dark:bg-pink-500/15 dark:text-pink-300" : "text-muted-foreground hover:text-[#e13b83] dark:hover:text-pink-300"
            )}
          >
            {L.d14}
          </Link>
          <Link
            href={href(monthViewStart, "month")}
            className={cn(
              "flex h-7 items-center rounded-full px-3.5 text-xs font-semibold transition-colors",
              monthMode ? "bg-pink-50 font-bold text-[#e13b83] dark:bg-pink-500/15 dark:text-pink-300" : "text-muted-foreground hover:text-[#e13b83] dark:hover:text-pink-300"
            )}
          >
            {L.month}
          </Link>
        </div>
      </div>
    </>
  );
}

const ORDER_LEGEND: OrderStatus[] = [
  "PENDING_APPROVAL",
  "PENDING_PAYMENT",
  "DEPOSIT_PAID",
  "PAID",
  "IN_PROGRESS",
  "COMPLETED",
];

const ORDER_LEGEND_LABELS: Record<"th" | "en", Partial<Record<OrderStatus, string>>> = {
  th: {
    PENDING_APPROVAL: "รอเช็คคิว",
    PENDING_PAYMENT: "รอชำระเงิน",
    DEPOSIT_PAID: "จ่ายมัดจำแล้ว",
    PAID: "ชำระแล้ว",
    IN_PROGRESS: "กำลังดำเนินการ",
    COMPLETED: "รายการเสร็จสิ้น",
  },
  en: {
    PENDING_APPROVAL: "Awaiting approval",
    PENDING_PAYMENT: "Pending payment",
    DEPOSIT_PAID: "Deposit paid",
    PAID: "Paid",
    IN_PROGRESS: "In progress",
    COMPLETED: "Completed",
  },
};

/** หน้าจองห้องพักใช้คำของโรงแรมแทน "กำลังดำเนินการ" / "รายการเสร็จสิ้น" (ชุดเดียวกับ labels.boardingOrderStatus) */
const BOARDING_LEGEND_LABELS: typeof ORDER_LEGEND_LABELS = {
  th: { ...ORDER_LEGEND_LABELS.th, IN_PROGRESS: "เข้าพักอยู่", COMPLETED: "เช็กเอ้าท์" },
  en: { ...ORDER_LEGEND_LABELS.en, IN_PROGRESS: "Staying", COMPLETED: "Checked out" },
};

/** คำอธิบายสีสถานะออเดอร์ (มุมขวาเหนือตาราง) */
export function OrderStatusLegend({ locale, boarding = false }: { locale: "th" | "en"; boarding?: boolean }) {
  const labels = boarding ? BOARDING_LEGEND_LABELS : ORDER_LEGEND_LABELS;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
      {ORDER_LEGEND.map((s) => (
        <span key={s} className="inline-flex items-center gap-1.5">
          <span className={cn("h-2.5 w-2.5 rounded-full border", calendarOrderStatusColor[s])} />
          {labels[locale][s]}
        </span>
      ))}
    </div>
  );
}
