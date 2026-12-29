import { addDaysThai, dateRangeThai, isValidDateStr } from "@/lib/slots";

/**
 * ช่วงวันที่ของตารางแบบหน้าจองที่พัก (ห้องพัก / อาบน้ำ / บริการอื่นๆ / Pet Taxi)
 * มุมมอง 14 วันเริ่มที่วัน start / มุมมองทั้งเดือนเริ่มวันที่ 1 ของเดือนเสมอ
 */
export type RangeView = "14d" | "month";

export const WINDOW_DAYS = 14;

const pad2 = (n: number) => String(n).padStart(2, "0");

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** เลื่อนไปวันที่ 1 ของเดือนที่ห่างจากเดือนของ dateStr ไป n เดือน */
export function addMonthsFirst(dateStr: string, n: number): string {
  const [y, m] = dateStr.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 10);
}

/**
 * อ่านช่วงที่แสดงจาก query: start (วันเริ่ม) + view — รองรับ ?date= ของลิงก์เดิม (เช่น redirect จากหน้าเปิดออเดอร์)
 * และ ?month=YYYY-MM เป็นทางเลือกสำรองถ้าไม่มีวันเริ่ม
 */
export function resolveRange(
  sp: Record<string, string | string[] | undefined>,
  today: string
): {
  view: RangeView;
  start: string;
  dateRange: string[];
  prevStart: string;
  nextStart: string;
  year: number;
  month: number;
} {
  const view: RangeView = sp.view === "month" ? "month" : "14d";
  const pick = (v: unknown) => (typeof v === "string" && isValidDateStr(v) ? v : null);
  const monthParam = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? `${sp.month}-01` : null;
  let start = pick(sp.start) ?? pick(sp.date) ?? monthParam ?? today;
  if (view === "month") start = `${start.slice(0, 8)}01`;
  const [year, month] = start.split("-").map(Number);
  const dateRange =
    view === "month" ? dateRangeThai(start, daysInMonth(year, month)) : dateRangeThai(start, WINDOW_DAYS);
  const prevStart = view === "month" ? addMonthsFirst(start, -1) : addDaysThai(start, -WINDOW_DAYS);
  const nextStart = view === "month" ? addMonthsFirst(start, 1) : addDaysThai(start, WINDOW_DAYS);
  return { view, start, dateRange, prevStart, nextStart, year, month };
}

/** ความกว้างขั้นต่ำของตารางมุมมอง 14 วัน (คอลัมน์แรก + 14 วัน) */
export const TABLE_MIN_WIDTH_14D = 1192;

/**
 * ขนาดตารางของมุมมองทั้งเดือน: คอลัมน์วันกว้างเท่ามุมมอง 14 วันพอดี (ไม่บีบให้พอดีจอ) แล้วเลื่อนไปทางขวาเอา
 * 100% = ความกว้างกล่องเลื่อนของตาราง ซึ่งในมุมมอง 14 วันแบ่งให้ 14 คอลัมน์เท่า ๆ กันหลังหักคอลัมน์แรก
 */
export function monthTableStyle(firstColPx: number, dayCount: number): { width: string; minWidth: string } {
  return {
    width: `calc(${firstColPx}px + (100% - ${firstColPx}px) * ${dayCount} / ${WINDOW_DAYS})`,
    minWidth: `${Math.round(firstColPx + ((TABLE_MIN_WIDTH_14D - firstColPx) / WINDOW_DAYS) * dayCount)}px`,
  };
}

/** ป้ายช่วงวันที่ เช่น "29 ธ.ค. 2569 – 11 ม.ค. 2570" */
export function rangeLabel(dateRange: string[], locale: "th" | "en"): string {
  const fmt = new Intl.DateTimeFormat(locale === "th" ? "th-TH" : "en-US", { dateStyle: "medium", timeZone: "UTC" });
  return `${fmt.format(new Date(`${dateRange[0]}T00:00:00Z`))} – ${fmt.format(
    new Date(`${dateRange[dateRange.length - 1]}T00:00:00Z`)
  )}`;
}

/** ตัวเลือกปีในเมนูปี: ปีนี้ ±2 (+ ปีที่กำลังดูถ้าอยู่นอกช่วง) */
export function yearOptions(today: string, year: number): number[] {
  const todayYear = Number(today.slice(0, 4));
  const options = Array.from({ length: 6 }, (_, i) => todayYear - 2 + i);
  if (!options.includes(year)) {
    options.push(year);
    options.sort((a, b) => a - b);
  }
  return options;
}

/** ขอบเขตเดือน (วันที่ 1 ของเดือนนั้น และวันที่ 1 ของเดือนถัดไป) ของทุกเดือนในปี — ใช้หาว่าเดือนไหนมีคิว */
export function monthStartsOfYear(year: number): { month: number; start: string; end: string }[] {
  return Array.from({ length: 12 }, (_, i) => {
    const start = `${year}-${pad2(i + 1)}-01`;
    return { month: i + 1, start, end: addMonthsFirst(start, 1) };
  });
}
