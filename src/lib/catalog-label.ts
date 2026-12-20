import type { Locale } from "@/i18n/config";

/**
 * หมวดหมู่/หน่วยสินค้าเป็นค่าที่เก็บลงฐานข้อมูลเป็นภาษาไทย (ใช้จับคู่/กรอง/เรียงลำดับ)
 * จึงแปลเฉพาะป้ายที่แสดงบนหน้าจอเมื่อผู้ใช้เลือกภาษาอังกฤษ — ค่าที่บันทึกและใช้กรองไม่เปลี่ยน
 */
const CATALOG_LABEL_EN: Record<string, string> = {
  "เครื่องดื่มร้อน": "Hot Drinks",
  "เครื่องดื่มเย็น": "Cold Drinks",
  "เครื่องดื่มปั่น": "Blended Drinks",
  "เบเกอรี่": "Bakery",
  "อาหารมื้อหลัก": "Main Dishes",
  "อาหารทานเล่น": "Snacks",
  "เมนูคริสต์มาส": "Christmas Menu",
  "ขนม": "Treats",
  "แก้ว": "cup",
  "จาน": "plate",
  "ชิ้น": "pcs",
  "ซอง": "sachet",
  "ถุง": "bag",
  "ขวด": "bottle",
  "กล่อง": "box",
};

export function catalogLabel(value: string | null | undefined, locale: Locale | string): string {
  if (!value) return value ?? "";
  if (locale !== "en") return value;
  return CATALOG_LABEL_EN[value.trim()] ?? value;
}
