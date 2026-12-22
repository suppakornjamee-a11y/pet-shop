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

  // รายการคิดราคาโรงแรมแบบใหม่ (ชนิดสัตว์/น้ำหนัก + แพ็คเกจ + บริการเสริม)
  const pkg = name.match(/^แพ็คเกจ (5 ฟรี 1|9 ฟรี 1) \(ฟรี (\d+) คืน\)$/);
  if (pkg) return "Package " + (pkg[1] === "5 ฟรี 1" ? "5+1 free" : "9+1 free") + " (" + nightsText(Number(pkg[2])) + " free)";
  const cctv = name.match(/^กล้องวงจรปิด \((\d+) คืน\)(.*)$/);
  if (cctv) return "CCTV (" + nightsText(Number(cctv[1])) + ")" + cctv[2];
  const unit = (n: string, one: string, many: string) => n + " " + (n === "1" ? one : many);
  const med = name.match(/^ป้อนยา \((\d+) วัน\)(.*)$/);
  if (med) return "Medication (" + unit(med[1], "day", "days") + ")" + med[2];
  const brush = name.match(/^แปรงฟัน \((\d+) ครั้ง\)(.*)$/);
  if (brush) return "Teeth brushing (" + unit(brush[1], "time", "times") + ")" + brush[2];
  const face = name.match(/^ล้างหน้า \((\d+) ครั้ง\)(.*)$/);
  if (face) return "Face wash (" + unit(face[1], "time", "times") + ")" + face[2];
  let out = name;
  out = out.replace(/ \((\d+) ชั่วโมง\)/, (_m, n) => " (" + unit(n, "hour", "hours") + ")");
  out = out.replace(/ \((\d+) วัน\)/, (_m, n) => " (" + unit(n, "day", "days") + ")");
  out = out.replace(/ \((\d+) ครั้ง\)/, (_m, n) => " (" + unit(n, "time", "times") + ")");
  if (out !== name) return out;
  const nanny = name.match(/^พี่เลี้ยงดูแลพิเศษ( VIP)? \((\d+) คืน\)$/);
  if (nanny) return (nanny[1] ? "VIP Special Nanny" : "Special Nanny") + " (" + nightsText(Number(nanny[2])) + ")";
  const nights = name.match(NIGHTS_SUFFIX);
  if (nights) return name.replace(NIGHTS_SUFFIX, " (" + nightsText(Number(nights[1])) + ")");
  if (VISIT_SUFFIX.test(name)) return name.replace(VISIT_SUFFIX, " (1 visit)");
  return name;
}

/** ข้อความรายละเอียดใต้รายการห้องพักในสรุปออเดอร์ (ภาษาไทย) → อังกฤษ */
export function translateBoardingDetail(detail: string): string {
  return detail
    .replace(/ราคา Base/g, "Base")
    .replace(/ค่าห้อง/g, "Room")
    .replace(/(\d+) คืน/g, (_m, n) => n + (n === "1" ? " night" : " nights"))
    .replace(/(\d+) วัน/g, (_m, n) => n + (n === "1" ? " day" : " days"))
    .replace(/(\d+) ครั้ง/g, (_m, n) => n + (n === "1" ? " time" : " times"))
    .replace(/\/คืน/g, "/night")
    .replace(/\/วัน/g, "/day")
    .replace(/\/ชั่วโมง/g, "/hr");
}
