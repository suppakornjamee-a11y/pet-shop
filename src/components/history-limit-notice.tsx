import { HISTORY_MAX_ROWS } from "@/lib/history-range";

/** แจ้งเมื่อช่วงวันที่ที่เลือกมีรายการเกินที่หน้าประวัติโหลดได้ต่อครั้ง */
export function HistoryLimitNotice({ count, en }: { count: number; en: boolean }) {
  if (count < HISTORY_MAX_ROWS) return null;
  const max = HISTORY_MAX_ROWS.toLocaleString();
  return (
    <p className="mb-4 rounded-2xl bg-amber-50 px-4 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
      {en
        ? `Showing the latest ${max} bookings only. Pick a shorter date range to see the rest.`
        : `แสดงเฉพาะ ${max} รายการล่าสุด เลือกช่วงวันที่ให้สั้นลงเพื่อดูรายการที่เหลือ`}
    </p>
  );
}
