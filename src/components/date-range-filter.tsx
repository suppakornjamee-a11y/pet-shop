"use client";

import { useRouter } from "next/navigation";
import { ThaiDateRangePicker } from "@/components/thai-date-range-picker";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/components/i18n-provider";
import { todayThaiStr } from "@/lib/slots";

/** ตัวกรองช่วงวันที่ของหน้าประวัติ — ช่องเดียว เลือกวันเริ่มต้นกับวันสิ้นสุดในปฏิทินเดียวกัน
 * เปลี่ยนแล้วแทนที่ query string เดิม (?from=&to=) เลื่อนดูหลายเดือนแล้วกดย้อนกลับครั้งเดียวก็ออกจากหน้าได้ · ค่าอื่นที่ต้องคงไว้ เช่น ตัวกรองสถานะ ส่งมาทาง keepParams */
export function DateRangeFilter({
  from,
  to,
  basePath,
  keepParams,
}: {
  from: string;
  to: string;
  basePath: string;
  keepParams?: Record<string, string | undefined>;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const today = todayThaiStr();

  function go(range?: { from: string; to: string }) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(keepParams ?? {})) {
      if (v) params.set(k, v);
    }
    if (range) {
      params.set("from", range.from);
      params.set("to", range.to);
    }
    const qs = params.toString();
    router.replace(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
  }

  return (
    <div className="flex items-center gap-2">
      <ThaiDateRangePicker
        from={from}
        to={to}
        onChange={go}
        align="end"
        className="h-10 w-auto min-w-[210px] rounded-full border-pink-100 bg-white px-5 shadow-[0_2px_10px_rgba(236,72,153,0.06)] dark:border-border dark:bg-card"
      />
      {(from !== today || to !== today) && (
        <Button variant="outline" size="sm" onClick={() => go()}>
          {t.calendar.todayLabel}
        </Button>
      )}
    </div>
  );
}
