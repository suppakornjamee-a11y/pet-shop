"use server";

import { requireStaffUser } from "@/lib/auth-helpers";
import { loadStaffAlerts, type StaffAlerts } from "@/lib/staff-alerts";
import { getBranchScope } from "@/lib/branch";

export type { StaffAlert, StaffAlertKind, StaffAlerts } from "@/lib/staff-alerts";

/**
 * รายการแจ้งเตือนของพนักงาน — ใช้กับกระดิ่งแจ้งเตือนมุมขวาบน (และการ์ดแจ้งเตือนบนหน้าแรกใช้ loadStaffAlerts ตัวเดียวกัน)
 *
 * ใช้วิธีถามเป็นรอบ (polling) ไม่ใช่ push จริง เพราะระบบ deploy บน Vercel แบบ serverless
 * ซึ่งเปิด connection ค้างไว้ (WebSocket/SSE) ไม่ได้ ถ้าจะ push จริงต้องเช่าบริการข้างนอกซึ่งมีค่าใช้จ่าย
 * — งานหน้าร้านช้าได้ไม่กี่สิบวินาที จึงไม่คุ้มที่จะแลก
 */
export async function getStaffAlerts(): Promise<StaffAlerts> {
  const user = await requireStaffUser();
  const scope = await getBranchScope();
  return loadStaffAlerts(user, scope.filterBranchId);
}
