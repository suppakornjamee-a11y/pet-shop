import type { Locale } from "@/i18n/config";
import {
  APPOINTMENT_REMINDER_LOG_PREFIX,
  CAMERA_REMOVED_LOG,
  CHECKIN_REMINDER_LOG,
  CHECKOUT_REMINDER_LOG,
  CUSTOMER_CONFIRMED_LOG_SUFFIX,
  FLEA_CHECK_LOG_PREFIX,
  FLEA_INFO_REQUEST_LOG_PREFIX,
  FLEA_STAFF_CHECKED_LOG,
  QUEUE_REJECT_LOG_PREFIX,
  SCHEDULE_CHANGED_LOG,
  STYLE_IMAGES_PURGED_LOG,
  parseActualStayLog,
  parseFleaCheckLog,
} from "@/lib/order-log";
import { formatDateTime } from "@/lib/format";
import { fleaCheckDisplayText } from "@/lib/flea-tick-check";

/**
 * แปลข้อความบันทึกกิจกรรมของออเดอร์ (OrderActivityLog.action) ตอนแสดงผลเท่านั้น
 * ข้อความในฐานข้อมูลยังเป็นภาษาไทยเสมอ เพราะโค้ดหลายจุดใช้ข้อความไทยเป็นเครื่องหมาย/ค้นหากลับ
 * ไม่รู้จักรูปแบบไหนก็คืนข้อความเดิม
 */
const EXACT: Record<string, string> = {
  [CHECKIN_REMINDER_LOG]: "Sent LINE check-in confirmation 1 day in advance",
  [CHECKOUT_REMINDER_LOG]: "Sent LINE check-out confirmation 1 day in advance",
  [SCHEDULE_CHANGED_LOG]: "Appointment/stay dates changed — advance reminder not sent automatically",
  [STYLE_IMAGES_PURGED_LOG]: "Automatically deleted grooming style photos (30 days after customer upload)",
  [FLEA_STAFF_CHECKED_LOG]: "Staff checked the flea & tick medicine information",
  [CAMERA_REMOVED_LOG]: "Camera share cancelled",
  "ยืนยันคิว": "Queue approved",
  "ลูกค้ายกเลิกการจองเองผ่าน LINE": "Customer cancelled the booking via LINE",
  "ลูกค้าเลือกวันเวลาใหม่ ส่งให้ตรวจสอบคิวอีกครั้ง": "Customer chose a new date/time and resubmitted for queue review",
};

const LEVEL_EN: Record<string, string> = { GREEN: "Green", YELLOW: "Yellow", RED: "Red" };
const LEVEL_FROM_TH: Record<string, string> = { "เขียว": "GREEN", "เหลือง": "YELLOW", "แดง": "RED" };

const PREFIXES: [string, string][] = [
  [QUEUE_REJECT_LOG_PREFIX, "Queue rejected: "],
  [FLEA_INFO_REQUEST_LOG_PREFIX, "Requested more flea & tick medicine information from customer: "],
  ["ยกเลิกคำขอจอง: ", "Booking request cancelled: "],
  ["ลูกค้ายกเลิกการจองเองผ่าน LINE: ", "Customer cancelled the booking via LINE: "],
  ["เพิ่มค่าเสียหายเพิ่มเติม: ", "Added extra charge: "],
  ["แก้ไขค่าเสียหายเพิ่มเติม: ", "Edited extra charge: "],
  ["ลบค่าเสียหายเพิ่มเติม: ", "Deleted extra charge: "],
  ["เพิ่มบริการ: ", "Added service: "],
  ["ลบรายการ: ", "Removed item: "],
];

export function orderLogDisplayText(action: string, locale: Locale): string {
  // เก็บวันที่แบบ ค.ศ. ไว้ให้โค้ดอ่านกลับได้ — ตอนแสดงแปลงเป็นวันที่แบบเดียวกับทั้งหน้า
  const stay = parseActualStayLog(action);
  if (stay) {
    const label = locale === "en" ? { IN: "Checked in: ", OUT: "Checked out: " } : { IN: "เช็คอินจริง: ", OUT: "เช็คเอาท์จริง: " };
    return label[stay.kind] + formatDateTime(stay.at, locale);
  }
  if (locale !== "en" || !action) return action;
  if (EXACT[action]) return EXACT[action];

  const flea = parseFleaCheckLog(action);
  if (flea) return "Flea & tick check at booking [" + LEVEL_EN[flea.level] + "]: " + fleaCheckDisplayText(flea.text, locale);
  // เผื่อรูปแบบที่ parse ไม่ได้
  if (action.startsWith(FLEA_CHECK_LOG_PREFIX)) {
    const m = action.match(/^ตรวจยาเห็บหมัดตอนจอง \[(เขียว|เหลือง|แดง)\]: (.*)$/);
    if (m) return "Flea & tick check at booking [" + LEVEL_EN[LEVEL_FROM_TH[m[1]]] + "]: " + fleaCheckDisplayText(m[2], locale);
  }

  if (action.startsWith(APPOINTMENT_REMINDER_LOG_PREFIX)) {
    return "Sent LINE appointment reminder 1 day in advance" + action.slice(APPOINTMENT_REMINDER_LOG_PREFIX.length);
  }

  let confirmed = "";
  let body = action;
  if (body.endsWith(CUSTOMER_CONFIRMED_LOG_SUFFIX)) {
    confirmed = " — Customer confirmed";
    body = body.slice(0, -CUSTOMER_CONFIRMED_LOG_SUFFIX.length);
  }

  for (const [th, en] of PREFIXES) {
    if (body.startsWith(th)) return en + body.slice(th.length) + confirmed;
  }

  let m = body.match(/^(ผู้จัดการ|ช่าง) (.+) (เริ่มดำเนินการ|ทำรายการเสร็จสิ้น)$/);
  if (m) {
    const who = (m[1] === "ผู้จัดการ" ? "Manager " : "Groomer ") + m[2];
    return who + (m[3] === "เริ่มดำเนินการ" ? " started" : " finished") + confirmed;
  }

  m = body.match(/^ส่งยอดชำระเงิน (.+) ไปทาง LINE( \(ต่ออายุ QR 15 นาที\))?$/);
  if (m) return "Sent payment amount " + m[1] + " via LINE" + (m[2] ? " (QR renewed for 15 minutes)" : "") + confirmed;

  m = body.match(/^ลูกค้าเลือกคืนเงิน ยอด (.+) — รอพนักงานโอนคืน$/);
  if (m) return "Customer chose a refund of " + m[1] + " — awaiting staff transfer" + confirmed;

  m = body.match(/^ยกเลิกออเดอร์ (.+) เก็บเป็นเครดิต( \(.+\))?$/);
  if (m) return "Order " + m[1] + " cancelled, kept as credit" + (m[2] ?? "") + confirmed;

  m = body.match(/^ลูกค้าอัปเดตข้อมูลสัตว์เลี้ยงก่อนจอง( \(น้ำหนัก (.+) กก\.\))?$/);
  if (m) return "Customer updated pet information before booking" + (m[2] ? " (weight " + m[2] + " kg)" : "") + confirmed;

  return action;
}

/** คำนำหน้าสำหรับเลือกสีในประวัติ (เพิ่ม/ลบ/แก้ไข) — ดูจากข้อความไทยที่บันทึกไว้เสมอ */
export function orderLogTone(action: string): "add" | "remove" | "edit" | null {
  if (action.startsWith("เพิ่ม")) return "add";
  if (action.startsWith("ลบ")) return "remove";
  if (action.startsWith("แก้ไข")) return "edit";
  return null;
}
