/**
 * ชื่อห้องแบบ "ห้อง A Size S คอกกระจก" บอกตัวเองครบแล้ว ไม่ต้องนำหน้าด้วยชื่อหมวดซ้ำ
 * (หมวดเดียว "ห้องพัก / คอก (ฝากเลี้ยง)") — ห้องแบบเดิมที่ชื่อเป็นแค่เลข/ชื่อสั้นยังแสดงชื่อหมวดนำหน้าเหมือนเดิม
 */
export function roomDisplayName(categoryName: string, roomName: string): string {
  return roomName.startsWith("ห้อง ") ? roomName : categoryName + " " + roomName;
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
export function roomUnitDisplayName(unitName: string): string {
  return /^\d+$/.test(unitName.trim()) ? "ห้อง " + unitName.trim() : unitName;
}

/** ชื่อห้องพร้อมห้องย่อย เช่น "ห้อง A Size S คอกกระจก · ห้อง 1" */
export function roomWithUnitLabel(roomLabel: string, unitName: string | null | undefined): string {
  return unitName ? roomLabel + " · " + roomUnitDisplayName(unitName) : roomLabel;
}
