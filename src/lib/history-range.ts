import { isValidDateStr, thaiDayRange, todayThaiStr } from "@/lib/slots";

/** จำนวนรายการสูงสุดที่หน้าประวัติโหลดต่อครั้ง — เลือกช่วงยาวจนเกินนี้จะขึ้นข้อความบอกให้เลือกช่วงสั้นลง */
export const HISTORY_MAX_ROWS = 2000;

export type HistoryRange = { from: string; to: string };

const validDate = (v: unknown): string | undefined =>
  typeof v === "string" && isValidDateStr(v) && !Number.isNaN(thaiDayRange(v).start.getTime()) ? v : undefined;

/** ช่วงวันที่ของหน้าประวัติจาก query string: ?from=&to= (กลับด้านมาก็สลับให้)
 * · ?date= ของลิงก์เดิมยังใช้ได้ · ไม่ระบุ = วันนี้วันเดียว */
export function resolveHistoryRange(sp: Record<string, string | string[] | undefined>): HistoryRange {
  const single = validDate(sp.date) ?? todayThaiStr();
  const from = validDate(sp.from) ?? validDate(sp.to) ?? single;
  const to = validDate(sp.to) ?? from;
  return from <= to ? { from, to } : { from: to, to: from };
}

/** ช่วงเวลา UTC สำหรับ query — ตั้งแต่ต้นวันแรกจนจบวันสุดท้าย */
export function historyQueryRange({ from, to }: HistoryRange): { start: Date; end: Date } {
  return { start: thaiDayRange(from).start, end: thaiDayRange(to).end };
}

/** ช่วงวันที่สำหรับต่อท้ายชื่อไฟล์ส่งออก */
export const historyFileDate = ({ from, to }: HistoryRange) => (from === to ? from : `${from}_${to}`);
