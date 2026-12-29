import type { ReactNode } from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { monthTableStyle } from "@/lib/calendar-range";

/**
 * ตารางคิวรายช่วงเวลา หน้าตาแบบตารางหน้าจองที่พัก — แถว = ช่วงเวลา (แทนห้อง), คอลัมน์ = วันที่
 * ใช้ร่วมกันทั้งหน้าจองอาบน้ำ / บริการอื่นๆ (server component) และ Pet Taxi (client component)
 * จึงไม่มี hook และไม่ใส่ "use client" — เนื้อหาในแต่ละช่องให้หน้าที่เรียกใช้สร้างเองผ่าน renderCell
 */

export type SlotGridDay = {
  dateStr: string;
  day: number;
  weekday: string;
  isToday: boolean;
  isWeekend: boolean;
  /** วันหยุดร้าน — ระบายเทาทั้งคอลัมน์ */
  isHoliday?: boolean;
  /** บรรทัดเล็กใต้เลขวัน เช่น จำนวนหมา/แมว หรือป้ายวันหยุด (วันนี้แสดงคำว่า "วันนี้" แทน) */
  sub?: ReactNode;
};

/**
 * ป้ายการจองในช่อง (Link หรือ button) ชื่ออยู่กึ่งกลาง — ต่อท้ายด้วยสีตามสถานะ
 * ห้ามใช้ leading-none: บรรทัดเตี้ยเกินไป วรรณยุกต์ที่ซ้อนบนสระ (พี่ เตี๋ยว) จะโดน truncate ตัดหาย
 */
export const slotChipClass =
  "flex h-7 w-full min-w-0 items-center justify-center gap-1 overflow-hidden rounded-lg border px-1 text-center text-[11px] leading-[18px] whitespace-nowrap shadow-xs transition-opacity hover:opacity-80";

/** ปุ่ม + จองช่องว่าง (เหมือนตารางห้องพัก) */
export const slotAddClass =
  "flex h-7 w-full items-center justify-center rounded-md text-muted-foreground/30 transition-colors hover:bg-primary/10 hover:text-primary";

export function SlotGridTable({
  timeHeader,
  todayLabel,
  monthMode,
  days,
  rows,
  renderCell,
}: {
  timeHeader: string;
  todayLabel: string;
  monthMode: boolean;
  days: SlotGridDay[];
  rows: { key: string; label: string }[];
  renderCell: (day: SlotGridDay, rowKey: string) => ReactNode;
}) {
  const cellBg = (d: SlotGridDay) => {
    if (d.isToday) return "bg-[#fff3f7]/70 dark:bg-pink-500/10";
    if (d.isHoliday) return "bg-slate-50 dark:bg-muted/40";
    if (d.isWeekend) return "bg-[#fff8fa]/60 dark:bg-pink-500/5";
    return "bg-white dark:bg-card";
  };

  return (
    <div className="mt-3 max-h-[calc(100vh-260px)] overflow-auto rounded-3xl border border-pink-100/90 bg-white shadow-[0_4px_20px_rgba(236,72,153,0.06)] dark:border-border dark:bg-card">
      {/* ทั้งเดือน: คอลัมน์วันกว้างเท่ามุมมอง 14 วัน แล้วเลื่อนไปทางขวา */}
      <table
        className={cn("table-fixed border-separate border-spacing-0 text-sm", !monthMode && "w-full min-w-[1122px]")}
        style={monthMode ? monthTableStyle(170, days.length) : undefined}
      >
        <colgroup>
          <col className="w-[170px]" />
          {days.map((d) => (
            <col key={d.dateStr} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th className="sticky left-0 top-0 z-30 w-[170px] border-r border-b border-pink-100/60 bg-white px-4 py-2 text-left text-xs font-semibold text-muted-foreground dark:border-border dark:bg-card">
              {timeHeader}
            </th>
            {days.map((d) => (
              <th
                key={d.dateStr}
                className={cn(
                  "sticky top-0 z-20 border-b border-pink-100/60 px-0.5 py-1 text-center text-xs font-medium",
                  "min-w-[68px]",
                  d.isWeekend && !d.isToday
                    ? "bg-[#fff5f8] text-[#e13b83] dark:bg-[#2a2228] dark:text-pink-300"
                    : "bg-white text-muted-foreground dark:bg-card"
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
                    <div className="mt-0.5 h-3.5 text-[10px] leading-[14px] font-semibold text-white">{todayLabel}</div>
                  ) : (
                    <div className="mt-0.5 flex h-3.5 items-center justify-center gap-1 text-[9px] leading-none font-normal text-muted-foreground/80">
                      {d.sub}
                    </div>
                  )}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td className="sticky left-0 z-10 border-r border-b border-pink-100/60 bg-white px-3 py-2 align-middle dark:border-border dark:bg-card">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-200/75 text-[#e13b83] dark:bg-pink-500/20 dark:text-pink-300">
                    <Clock className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-xs font-bold whitespace-nowrap tabular-nums">{row.label}</span>
                </div>
              </td>
              {days.map((d) => (
                <td
                  key={d.dateStr}
                  className={cn("border-r border-b border-pink-100/60 p-1 align-top dark:border-border", cellBg(d))}
                >
                  <div className="flex flex-col gap-1">{renderCell(d, row.key)}</div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
