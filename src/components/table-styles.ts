/**
 * หน้าตาตารางมาตรฐานของระบบ (การ์ดขอบมน หัวการ์ดไล่สีชมพู หัวคอลัมน์ชมพูอ่อน)
 * แยกจาก manager-parts เพราะไฟล์นี้ไม่มี "use client" — server component (เช่นหน้ารายงาน) ใช้ค่าพวกนี้ได้ตรงๆ
 * ตารางต้องอยู่ใน @container คอลัมน์จะชิดกันเองเมื่อพื้นที่แคบ
 */
export const tableCardClass =
  "relative overflow-hidden rounded-3xl border border-pink-100/90 bg-white shadow-[0_4px_20px_rgba(236,72,153,0.06)] dark:border-border dark:bg-card";
export const tableBarClass =
  "border-b border-pink-200/60 bg-gradient-to-r from-[#ffd6e7] via-[#ffe3ef] to-[#ffedf5] px-5 py-4 sm:px-6 dark:border-border dark:from-pink-500/20 dark:via-pink-500/15 dark:to-pink-500/10";
export const stickyHeaderClass = "sticky top-0 z-10 bg-white dark:bg-card [&_tr]:border-b-0";
export const headClass =
  "h-11 bg-[#fff3f7] px-4 text-sm font-semibold text-foreground first:rounded-l-2xl last:rounded-r-2xl @max-[60rem]:px-2.5 dark:bg-muted/50";
export const cellClass = "px-4 py-2.5 @max-[60rem]:px-2.5";
export const rowClass =
  "border-pink-100/60 hover:bg-pink-50/30 dark:border-border dark:hover:bg-muted/30";
