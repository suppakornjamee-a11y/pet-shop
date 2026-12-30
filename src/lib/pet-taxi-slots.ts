/** ช่วงเวลาจอง Pet Taxi — 12:00-13:00 เป็นช่วงพัก */
export const PET_TAXI_SLOTS = ["09:00", "10:00", "11:00", "13:00", "14:00", "15:00"] as const;

function toMin(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

function slotEnd(s: string) {
  return `${String(Number(s.slice(0, 2)) + 1).padStart(2, "0")}:00`;
}

export function slotLabel(s: string) {
  return `${s} - ${slotEnd(s)}`;
}

/** ช่วงเวลามาตรฐานที่เวลานี้ตกอยู่ (null = นอกช่วง) */
export function slotOf(time: string): string | null {
  const mins = toMin(time);
  for (const s of PET_TAXI_SLOTS) {
    const start = toMin(s);
    if (mins >= start && mins < start + 60) return s;
  }
  return null;
}
