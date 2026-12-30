/**
 * คำนำหน้าบันทึกกิจกรรมตอนพนักงานปฏิเสธคิว — เหตุผลเก็บต่อท้ายคำนี้ใน OrderActivityLog
 *
 * ใช้ร่วมกันทั้งตอนเขียน (rejectOrderQueue) และตอนอ่านกลับไปแสดงบนหน้าลูกค้า (getLiffOrderPaymentStatus)
 * ถ้าเปลี่ยนคำนี้ที่เดียว ทั้งสองฝั่งเปลี่ยนตาม ไม่เกิดกรณีเขียนคำหนึ่งแต่ไปค้นหาอีกคำ
 */
export const QUEUE_REJECT_LOG_PREFIX = "ปฏิเสธคิว: ";

/**
 * บันทึกกิจกรรมตอนส่ง LINE แจ้งเตือนล่วงหน้า 1 วันของออเดอร์โรงแรม — ใช้เป็นเครื่องหมายว่า "ส่งไปแล้ว"
 * งานรายวันเช็คคำนี้ก่อนส่งทุกครั้ง ถ้ารันซ้ำ (Vercel retry / กดรันเอง) ลูกค้าจะไม่ได้ข้อความซ้ำ
 * และพนักงานเห็นในประวัติการทำรายการว่าส่งแจ้งเตือนไปแล้วเมื่อไหร่
 */
export const CHECKIN_REMINDER_LOG = "ส่ง LINE คอนเฟิร์มเช็คอินล่วงหน้า 1 วัน";
export const CHECKOUT_REMINDER_LOG = "ส่ง LINE คอนเฟิร์มเช็คเอาท์ล่วงหน้า 1 วัน";

/**
 * บันทึกตอนวันนัด/วันเข้าพักถูกเลื่อน (พนักงานแก้ หรือลูกค้าเลือกวันใหม่หลังคิวไม่ว่าง)
 * งานแจ้งเตือนล่วงหน้า 1 วันเช็คคำนี้ — ออเดอร์ที่เคยเลื่อนแล้วจะไม่ส่งแจ้งเตือนอัตโนมัติอีก
 */
export const SCHEDULE_CHANGED_LOG = "เลื่อนวันนัด/วันเข้าพัก — ไม่ส่งแจ้งเตือนล่วงหน้าอัตโนมัติ";

/**
 * เครื่องหมาย "ส่งแล้ว" ของ LINE เตือนนัดล่วงหน้า 1 วัน (อาบน้ำ/บริการอื่น) — ผูกกับวันนัดไว้ในข้อความ
 * รันซ้ำวันเดิมไม่ส่งซ้ำ แต่ถ้าร้านย้ายนัดไปวันอื่น วันนัดใหม่จะไม่ตรงกับเครื่องหมายเดิม จึงเตือนรอบใหม่ให้เอง
 */
export const APPOINTMENT_REMINDER_LOG_PREFIX = "ส่ง LINE เตือนนัดล่วงหน้า 1 วัน";
export const appointmentReminderLog = (appointmentDate: string) =>
  `${APPOINTMENT_REMINDER_LOG_PREFIX} (${appointmentDate})`;

/** ต่อท้ายบันทึกกิจกรรมเมื่อพนักงานเพิ่มบริการ/ค่าใช้จ่ายระหว่างทำงาน — ยืนยันว่าลูกค้ารับทราบและยินยอมแล้ว */
export const CUSTOMER_CONFIRMED_LOG_SUFFIX = " — ลูกค้ายืนยันแล้ว";

/**
 * วัน-เวลาที่เช็คอิน/เช็คเอาท์จริงของออเดอร์ห้องพัก — พนักงานระบุเองตอนกดปุ่ม (แยกจากเวลาที่จองไว้ checkInAt/checkOutAt)
 * เก็บเป็นบันทึกกิจกรรม จึงรู้ด้วยว่าใครเป็นคนลง · รูปแบบ "เช็คอินจริง: 2026-12-29 13:05" (เวลาไทย)
 */
const ACTUAL_STAY_LOG_PREFIX = { IN: "เช็คอินจริง: ", OUT: "เช็คเอาท์จริง: " } as const;
/** คำขึ้นต้นของบันทึกเช็คเอาท์จริง — ใช้หาออเดอร์ที่เช็คเอ้าท์ผ่านปุ่มแล้ว */
export const ACTUAL_CHECKOUT_LOG_PREFIX = ACTUAL_STAY_LOG_PREFIX.OUT;
export type ActualStayKind = keyof typeof ACTUAL_STAY_LOG_PREFIX;
export const actualStayLog = (kind: ActualStayKind, date: string, time: string) =>
  `${ACTUAL_STAY_LOG_PREFIX[kind]}${date} ${time}`;
export function parseActualStayLog(action: string): { kind: ActualStayKind; at: Date } | null {
  for (const kind of ["IN", "OUT"] as const) {
    const prefix = ACTUAL_STAY_LOG_PREFIX[kind];
    if (!action.startsWith(prefix)) continue;
    const m = action.slice(prefix.length).match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/);
    if (!m) return null;
    const at = new Date(`${m[1]}T${m[2]}:00+07:00`);
    return Number.isNaN(at.getTime()) ? null : { kind, at };
  }
  return null;
}
/** เวลาเช็คอิน/เช็คเอาท์จริงล่าสุดของออเดอร์ — logs ต้องเรียงใหม่ไปเก่า */
export function latestActualStay(logs: { action: string }[], kind: ActualStayKind): Date | null {
  for (const l of logs) {
    const hit = parseActualStayLog(l.action);
    if (hit?.kind === kind) return hit.at;
  }
  return null;
}

/**
 * พนักงานยืนยันว่ายกเลิกการแชร์กล้องของห้องนี้แล้วหลังลูกค้าเช็คเอ้าท์
 * การ์ดแจ้งเตือนเช็คคำนี้ — ออเดอร์ห้องกล้องที่เช็คเอ้าท์แล้วแต่ยังไม่มีบันทึกนี้จะเตือนค้างไว้
 */
export const CAMERA_REMOVED_LOG = "ยกเลิกการแชร์กล้องแล้ว";

/** บันทึกกิจกรรมตอนระบบลบรูปตัวอย่างทรงขนที่ครบกำหนดเก็บ */
export const STYLE_IMAGES_PURGED_LOG = "ลบรูปตัวอย่างทรงขนอัตโนมัติ (ครบ 30 วันนับจากวันที่ลูกค้าอัปโหลด)";

/**
 * ผลตรวจข้อมูลยาเห็บหมัดตอนลูกค้าจอง — ระดับ (เขียว/เหลือง/แดง) อยู่ในวงเล็บเหลี่ยมให้หน้าออเดอร์อ่านกลับได้
 * เขียนที่ createBookingRequest อ่านที่หน้าออเดอร์ฝั่งพนักงาน (ไม่มีคอลัมน์แยก จึงใช้รูปแบบข้อความนี้ร่วมกัน)
 */
export const FLEA_CHECK_LOG_PREFIX = "ตรวจยาเห็บหมัดตอนจอง";
export type FleaCheckLogLevel = "GREEN" | "YELLOW" | "RED";
/** ชื่อระดับที่พนักงานเห็นในประวัติออเดอร์ (ใช้คำไทยให้อ่านเข้าใจได้ทันที) */
const FLEA_LEVEL_WORD: Record<FleaCheckLogLevel, string> = { GREEN: "เขียว", YELLOW: "เหลือง", RED: "แดง" };
export const fleaCheckLog = (level: FleaCheckLogLevel, text: string) =>
  `${FLEA_CHECK_LOG_PREFIX} [${FLEA_LEVEL_WORD[level]}]: ${text}`;
export function parseFleaCheckLog(action: string): { level: FleaCheckLogLevel; text: string } | null {
  for (const level of Object.keys(FLEA_LEVEL_WORD) as FleaCheckLogLevel[]) {
    const head = `${FLEA_CHECK_LOG_PREFIX} [${FLEA_LEVEL_WORD[level]}]: `;
    if (action.startsWith(head)) return { level, text: action.slice(head.length) };
  }
  return null;
}

/** พนักงานตรวจข้อมูล/หลักฐานยาเห็บหมัดของออเดอร์นี้แล้ว (ตอนเช็คคิว) */
export const FLEA_STAFF_CHECKED_LOG = "พนักงานตรวจสอบข้อมูลยาเห็บหมัดแล้ว";
/** พนักงานขอข้อมูลยาเห็บหมัดเพิ่มจากลูกค้าทาง LINE — ข้อความที่ส่งต่อท้ายคำนี้ */
export const FLEA_INFO_REQUEST_LOG_PREFIX = "ขอข้อมูลยาเห็บหมัดเพิ่มเติมจากลูกค้า: ";
