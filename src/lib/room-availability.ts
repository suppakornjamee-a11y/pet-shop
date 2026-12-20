import { prisma } from "@/lib/prisma";
import { roomUnitDisplayName } from "@/lib/room-label";

/**
 * ห้องย่อย (RoomUnit) ว่างในช่วง checkInAt–checkOutAt หรือไม่
 *
 * - กันห้องซ้ำเฉพาะ "ห้องย่อย" (เลขห้อง) — ประเภทห้องที่ไม่มีห้องย่อย (คอกพลาสติก) ยังเลือกได้ไม่จำกัดเหมือนเดิม
 * - ออเดอร์ที่กันห้อง: ทุกสถานะ ยกเว้น CANCELLED และ RESCHEDULE_REQUIRED
 * - ทับกันเมื่อ existing.checkIn < newCheckOut && existing.checkOut > newCheckIn
 *   (เช็คเอาท์ 11:00 แล้วมีคนเช็คอิน 13:00 วันเดียวกัน = ไม่ทับ)
 * - ออเดอร์เก่าของห้องที่มีห้องย่อย แต่ยังไม่ได้ระบุห้องย่อย (roomUnitId = null) ถือว่าอยู่ห้องย่อยแรก
 *   (ตรงกับที่หน้าตารางจองห้องพักแสดง) จึงกันห้องย่อยแรกไว้ด้วย
 */

export const NON_BLOCKING_STATUSES = ["CANCELLED", "RESCHEDULE_REQUIRED"] as const;

export type RoomUnitConflict = {
  orderId: string;
  code: string;
  checkInAt: Date;
  checkOutAt: Date;
  petName: string | null;
};

/** ห้องย่อยที่ออเดอร์หนึ่งครองอยู่ — ถ้าไม่ได้ระบุห้องย่อยและห้องนั้นมีห้องย่อย ให้เป็นห้องย่อยแรก */
export function effectiveUnitId(
  order: { roomUnitId: string | null },
  unitsOfRoom: { id: string }[]
): string | null {
  if (unitsOfRoom.length === 0) return null;
  return order.roomUnitId ?? unitsOfRoom[0].id;
}

async function activeUnits(roomId: string) {
  return prisma.roomUnit.findMany({
    where: { roomId, active: true },
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true },
  });
}

/** ออเดอร์ที่กันห้องย่อยของห้องนี้อยู่และทับช่วงเวลาที่ระบุ */
async function overlappingOrders(
  roomId: string,
  checkInAt: Date,
  checkOutAt: Date,
  excludeOrderId?: string
) {
  return prisma.order.findMany({
    where: {
      roomId,
      status: { notIn: [...NON_BLOCKING_STATUSES] },
      checkInAt: { lt: checkOutAt },
      checkOutAt: { gt: checkInAt },
      ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}),
    },
    select: {
      id: true,
      code: true,
      roomUnitId: true,
      checkInAt: true,
      checkOutAt: true,
      pet: { select: { name: true } },
    },
    orderBy: { checkInAt: "asc" },
  });
}

/** id ของห้องย่อยในห้องนี้ที่ถูกจองทับช่วงเวลาที่ระบุ */
export async function getBookedRoomUnitIds(
  roomId: string,
  checkInAt: Date,
  checkOutAt: Date,
  excludeOrderId?: string
): Promise<string[]> {
  const units = await activeUnits(roomId);
  if (units.length === 0) return [];
  const orders = await overlappingOrders(roomId, checkInAt, checkOutAt, excludeOrderId);
  const booked = new Set<string>();
  for (const o of orders) {
    const id = effectiveUnitId(o, units);
    if (id) booked.add(id);
  }
  return [...booked];
}

/** ออเดอร์ที่ชนกับห้องย่อยนี้ในช่วงเวลาที่ระบุ (null = ว่าง) */
export async function findRoomUnitConflict(
  roomId: string,
  roomUnitId: string,
  checkInAt: Date,
  checkOutAt: Date,
  excludeOrderId?: string
): Promise<RoomUnitConflict | null> {
  const units = await activeUnits(roomId);
  if (units.length === 0) return null;
  const orders = await overlappingOrders(roomId, checkInAt, checkOutAt, excludeOrderId);
  const hit = orders.find((o) => effectiveUnitId(o, units) === roomUnitId && o.checkInAt && o.checkOutAt);
  if (!hit) return null;
  return {
    orderId: hit.id,
    code: hit.code,
    checkInAt: hit.checkInAt!,
    checkOutAt: hit.checkOutAt!,
    petName: hit.pet?.name ?? null,
  };
}

type Db = Pick<typeof prisma, "order" | "roomUnit" | "$executeRaw">;

/**
 * เช็คซ้ำอีกครั้งตอนบันทึกจริง โดยล็อกห้องย่อยไว้จนจบ transaction (กันสองคนกดจองห้องเดียวกันพร้อมกัน)
 * คืนข้อความ error ถ้าชน หรือ null ถ้าว่าง
 */
export async function lockAndCheckRoomUnit(
  tx: Db,
  roomId: string,
  roomUnitId: string,
  checkInAt: Date,
  checkOutAt: Date,
  excludeOrderId?: string
): Promise<string | null> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${roomUnitId}))`;
  const units = await tx.roomUnit.findMany({
    where: { roomId, active: true },
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true },
  });
  if (units.length === 0) return null;
  const orders = await tx.order.findMany({
    where: {
      roomId,
      status: { notIn: [...NON_BLOCKING_STATUSES] },
      checkInAt: { lt: checkOutAt },
      checkOutAt: { gt: checkInAt },
      ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}),
    },
    select: { code: true, roomUnitId: true },
  });
  const hit = orders.find((o) => effectiveUnitId(o, units) === roomUnitId);
  if (!hit) return null;
  const unit = units.find((u) => u.id === roomUnitId);
  return `${unit ? roomUnitDisplayName(unit.name) : "ห้องนี้"} ถูกจองแล้วในช่วงเวลาดังกล่าว (${hit.code}) กรุณาเลือกห้องอื่น`;
}

/**
 * คงไว้เพื่อความเข้ากันได้กับโค้ดเดิม — เช็คระดับ "ประเภทห้อง"
 * ประเภทห้อง (ไม่มีเลขห้อง) ยังไม่จำกัดการจอง จึงคืน true เสมอ
 * การกันจองซ้ำทำที่ระดับห้องย่อยด้วย findRoomUnitConflict / getBookedRoomUnitIds
 */
export async function isRoomAvailable(
  roomId: string,
  checkInAt: Date,
  checkOutAt: Date,
  excludeOrderId?: string
): Promise<boolean> {
  void roomId;
  void checkInAt;
  void checkOutAt;
  void excludeOrderId;
  return true;
}
