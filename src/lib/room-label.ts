import type { Locale } from "@/i18n/config";

/**
 * ชื่อห้องแบบ "ห้อง A Size S คอกกระจก" บอกตัวเองครบแล้ว ไม่ต้องนำหน้าด้วยชื่อหมวดซ้ำ
 * (หมวดเดียว "ห้องพัก / คอก (ฝากเลี้ยง)") — ห้องแบบเดิมที่ชื่อเป็นแค่เลข/ชื่อสั้นยังแสดงชื่อหมวดนำหน้าเหมือนเดิม
 */
export function roomDisplayName(categoryName: string, roomName: string): string {
  return roomName.startsWith("ห้อง ") ? roomName : categoryName + " " + roomName;
}

/** ตัวอักษรกลุ่มห้องที่นำหน้าชื่อ เช่น "ห้อง A " ใน "ห้อง A Size S คอกกระจก" */
const ROOM_LETTER = /^(?:ห้อง|Room)\s+[A-G]\s+(?=\S)/i;

/** ตัด "ห้อง A" ที่นำหน้าออก → "Size S คอกกระจก" (ชื่อที่ไม่มีตัวอักษรกลุ่มคงเดิม) */
export function stripRoomLetter(name: string): string {
  return name.replace(ROOM_LETTER, "");
}

/** ชื่อห้องในหน้าออเดอร์: "Size S คอกกระจก · ห้อง 6" — ห้องที่ไม่มีตัวอักษรกลุ่มยังนำหน้าด้วยชื่อหมวดเหมือนเดิม */
export function roomTitle(
  room: { name: string; category: { name: string } },
  unitName: string | null | undefined,
  locale: Locale = "th"
): string {
  const base = ROOM_LETTER.test(room.name) ? stripRoomLetter(room.name) : room.category.name + " · " + room.name;
  return roomWithUnitLabel(base, unitName, locale);
}

/** ชื่อห้องแบบประโยคเดียว ขึ้นต้นด้วยชนิดคอก: "คอกกระจก Size S ห้อง 5" — ใช้ในข้อความเตือนยกเลิกแชร์กล้อง */
export function roomSentenceLabel(roomName: string, unitName: string | null | undefined, locale: Locale = "th"): string {
  const base = stripRoomLetter(roomName).replace(/^(Size \S+)\s+(คอก\S+)$/i, "$2 $1");
  return unitName ? base + " " + roomUnitDisplayName(unitName, locale) : base;
}

/**
 * ขนาดห้องแบบสั้นจากป้าย equipment เช่น "ขนาด 91x85x87 CM" → "91x85x87 CM" (ใช้แสดงในตัวเลือกห้อง)
 * คืน null ถ้าห้องนั้นไม่มีป้ายขนาด
 */
export function roomDimensionLabel(equipment: string | null | undefined): string | null {
  const pill = equipment
    ?.split(",")
    .map((e) => e.trim())
    .find((e) => e.includes("ขนาด"));
  if (!pill) return null;
  return pill.slice(pill.indexOf("ขนาด") + "ขนาด".length).trim() || null;
}

/**
 * ชื่อห้องย่อยสำหรับแสดงผล — ชื่อที่เป็นตัวเลข เช่น "1" → "ห้อง 1" ส่วนชื่อเฉพาะ เช่น "Private II" ใช้ตามเดิม
 */
export function roomUnitDisplayName(unitName: string, locale: Locale = "th"): string {
  return /^\d+$/.test(unitName.trim()) ? (locale === "en" ? "Room " : "ห้อง ") + unitName.trim() : unitName;
}

/** ชื่อห้องพร้อมห้องย่อย เช่น "ห้อง A Size S คอกกระจก · ห้อง 1" */
export function roomWithUnitLabel(roomLabel: string, unitName: string | null | undefined, locale: Locale = "th"): string {
  return unitName ? roomLabel + " · " + roomUnitDisplayName(unitName, locale) : roomLabel;
}
