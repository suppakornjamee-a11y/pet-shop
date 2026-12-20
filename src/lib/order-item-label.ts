import type { Locale } from "@/i18n/config";

/**
 * ชื่อรายการในออเดอร์ที่ระบบสร้างเอง (บันทึกลง OrderItem.name เป็นภาษาไทย) — แปลเฉพาะตอนแสดงผลเมื่อเลือกภาษาอังกฤษ
 * ชื่อบริการ/สินค้า/ห้องที่มาจากฐานข้อมูลจะแสดงตามที่บันทึกไว้
 */
const NIGHTS_SUFFIX = / \((\d+) คืน\)$/;
const VISIT_SUFFIX = / \(1 ครั้ง\)$/;

function nightsText(n: number): string {
  return n === 1 ? "1 night" : n + " nights";
}

export function orderItemDisplayName(name: string, locale: Locale | string): string {
  if (locale !== "en" || !name) return name;
  if (name === "ห้องกล้องวงจรปิด") return "CCTV Room";
  const nanny = name.match(/^พี่เลี้ยงดูแลพิเศษ( VIP)? \((\d+) คืน\)$/);
  if (nanny) return (nanny[1] ? "VIP Special Nanny" : "Special Nanny") + " (" + nightsText(Number(nanny[2])) + ")";
  const nights = name.match(NIGHTS_SUFFIX);
  if (nights) return name.replace(NIGHTS_SUFFIX, " (" + nightsText(Number(nights[1])) + ")");
  if (VISIT_SUFFIX.test(name)) return name.replace(VISIT_SUFFIX, " (1 visit)");
  return name;
}
