import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { buildSlotDate, daysBetween, isValidDateStr, isValidTimeStr, thaiDayRange } from "@/lib/slots";
import { isSlotAvailable } from "@/lib/booking";
import { isRoomAvailable, findRoomUnitConflict, getBookedRoomUnitIds, lockAndCheckRoomUnit } from "@/lib/room-availability";

class RoomUnitConflictError extends Error {}
import { roomUnitDisplayName } from "@/lib/room-label";
import { roomDisplayName } from "@/lib/room-label";
import { generateOrderCode } from "@/lib/order-code";
import type { RoomModel, RoomCategoryModel } from "@/generated/prisma/models";
import type { CreationChannel } from "@/generated/prisma/enums";
import {
  computeBoarding,
  detectBoardingStay,
  normalizeBoardingOptions,
  boardingRateKey,
  sameBoardingRateTier,
  dogTierFromWeight,
  type BoardingOptions,
  type BoardingExtraPet,
} from "@/lib/boarding-pricing";
import { Prisma } from "@/generated/prisma/client";
import { isOrderFullyPaid } from "@/lib/order-kind";
import { listCustomerPackages, lockAndCheckPackageUse, type BoardingPackageBalance } from "@/lib/boarding-package";

// ตรรกะคำนวณราคา + ตรวจสอบคิว/ห้องว่าง ใช้ร่วมกันทั้งฝั่งพนักงาน (src/app/actions/orders.ts)
// และฝั่งลูกค้าเองผ่าน LINE LIFF (src/app/actions/liff.ts) — ห้ามแยกกฎเป็นคนละชุด
// (ย้ายมาจาก orders.ts เดิมทั้งหมด ไม่เปลี่ยนพฤติกรรม)

const BATH_DEPOSIT_AMOUNT = 300; // มัดจำจองอาบน้ำ บังคับ 300 ต่อตัว (ต่อออเดอร์ เพราะจองทีละตัว)
const NANNY_REGULAR_RATE = 300; // พี่เลี้ยงดูแลพิเศษ ต่อคืนต่อตัว
const NANNY_VIP_RATE = 400; // พี่เลี้ยงดูแลพิเศษ VIP ต่อคืนต่อตัว (คิดเหมือนแบบปกติ)
const CCTV_ROOM_RATE = 100; // ห้องกล้องวงจรปิด

/** กันคิวชั่วคราว 1 ชม. ตอนลูกค้าจองเองผ่าน LINE แล้วรอพนักงานอนุมัติคิว (PENDING_APPROVAL) — หมดอายุแล้ว
 * ยังไม่ถูกอนุมัติ/ปฏิเสธ ระบบจะตีกลับเป็น "ต้องเลือกวันใหม่" ให้เอง (ดู expireStaleQueueHolds ใน src/app/actions/orders.ts) */
export const QUEUE_HOLD_TTL_MS = 60 * 60 * 1000;

export const createOrderSchema = z.object({
  customerId: z.string().min(1, "กรุณาเลือกลูกค้า"),
  petId: z.string().optional().nullable(),
  roomId: z.string().optional().nullable(),
  roomUnitId: z.string().optional().nullable(), // ห้องย่อยภายในประเภทห้อง (ถ้ามี)
  checkInDate: z.string().optional(),
  checkInTime: z.string().optional(),
  checkOutDate: z.string().optional(),
  checkOutTime: z.string().optional(),
  nannyType: z.enum(["NONE", "REGULAR", "VIP"]).default("NONE"),
  cctvRequested: z.coerce.boolean().default(false),
  depositAmount: z.coerce.number().int().min(0).default(0),
  vaccineComplete: z.coerce.boolean().default(false),
  note: z.string().optional(),
  serviceIds: z.array(z.string()).default([]),
  productLines: z
    .array(z.object({ productId: z.string(), quantity: z.coerce.number().int().min(1) }))
    .default([]),
  appointmentDate: z.string().optional(),
  appointmentTime: z.string().optional(),
  queueType: z.enum(["BATH", "OTHER"]).default("BATH"),
  // คิดราคาโรงแรมตามชนิดสัตว์/น้ำหนัก + แพ็คเกจ + บริการเสริม — ส่งมาเฉพาะจากฟอร์มสร้าง/แก้ไขออเดอร์ของพนักงาน
  // (ฝั่ง LINE LIFF ไม่ส่งมา → คิดราคาแบบเดิม ไม่เปลี่ยนพฤติกรรม)
  useBoardingPricing: z.boolean().optional(),
  boardingOptions: z.unknown().optional(),
});

export type OrderFormData = z.infer<typeof createOrderSchema>;

export type OrderItemInput = {
  itemType: "SERVICE" | "ROOM" | "PRODUCT";
  refId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
};

type RoomWithCategory = RoomModel & { category: RoomCategoryModel };

/**
 * หาห้องย่อยที่ออเดอร์จะใช้ — ต้องเป็นห้องย่อยของห้องที่เลือก
 * ไม่ได้ส่งมา (เช่น จองผ่าน LINE หรือออเดอร์เก่า) แต่ห้องนั้นมีห้องย่อย → ใช้ห้องย่อยแรก
 * ห้องที่ไม่มีห้องย่อย (คอกพลาสติก) → null เสมอ
 */
async function resolveRoomUnitId(
  roomId: string,
  requested: string | null | undefined,
  checkInAt: Date,
  checkOutAt: Date,
  excludeOrderId?: string
): Promise<{ ok: true; id: string | null } | { ok: false; error: string }> {
  const units = await prisma.roomUnit.findMany({
    where: { roomId, active: true },
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true },
  });
  // ห้องที่ไม่มีห้องย่อย (คอกพลาสติก) → ไม่มีห้องย่อย และไม่จำกัดการจอง
  if (units.length === 0) return { ok: true, id: null };
  if (requested) {
    const unit = await prisma.roomUnit.findUnique({
      where: { id: requested },
      select: { id: true, roomId: true, name: true },
    });
    if (!unit || unit.roomId !== roomId) return { ok: false, error: "ห้องย่อยที่เลือกไม่ตรงกับประเภทห้อง กรุณาเลือกห้องย่อยใหม่" };
    const conflict = await findRoomUnitConflict(roomId, unit.id, checkInAt, checkOutAt, excludeOrderId);
    if (conflict) {
      return {
        ok: false,
        error: `${roomUnitDisplayName(unit.name)} ถูกจองแล้วในช่วงเวลาดังกล่าว (${conflict.code}${
          conflict.petName ? " · " + conflict.petName : ""
        } · ${fmtStay(conflict.checkInAt)} – ${fmtStay(conflict.checkOutAt)}) กรุณาเลือกห้องอื่น`,
      };
    }
    return { ok: true, id: unit.id };
  }
  // ไม่ได้ระบุห้องย่อย (เช่น จองผ่าน LINE หรือออเดอร์เก่า) → ใช้ห้องย่อยแรกที่ว่างในช่วงนี้
  const booked = new Set(await getBookedRoomUnitIds(roomId, checkInAt, checkOutAt, excludeOrderId));
  const free = units.find((u) => !booked.has(u.id));
  if (!free) return { ok: false, error: "ไม่มีห้องว่างในช่วงเวลาดังกล่าว กรุณาเลือกประเภทห้องหรือช่วงเวลาอื่น" };
  return { ok: true, id: free.id };
}

function fmtStay(d: Date): string {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/**
 * จำนวนครั้งที่ลูกค้าเคยเข้าพักโรงแรม — นับเฉพาะออเดอร์ที่มีห้อง ชำระเงินครบแล้ว และไม่ถูกยกเลิก
 * ใช้แสดง "เข้าพักแล้ว X ครั้ง" และตรวจสิทธิ์แพ็คเกจ 5 ฟรี 1 ทั้งฝั่งหน้าจอและ buildOrderPlan
 *
 * "ชำระเงินแล้ว" ในระบบนี้ไม่ใช่ PaymentStatus.PAID (enum นั้นไม่มีค่านี้) และไม่ใช่แค่ Order.status === PAID
 * เพราะออเดอร์ที่จ่ายครบแล้วยังเดินต่อไปเป็น IN_PROGRESS / COMPLETED ได้ — ใช้ isOrderFullyPaid
 * (ยอด Payment ที่ VERIFIED >= total + extraCharges) แบบเดียวกับ badge/ปุ่มเริ่มงานฝากเลี้ยง
 */
export async function countPastBoardingStays(customerId: string, excludeOrderId?: string): Promise<number> {
  if (!customerId) return 0;
  const orders = await prisma.order.findMany({
    where: {
      customerId,
      roomId: { not: null },
      status: { not: "CANCELLED" },
      ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}),
    },
    select: {
      total: true,
      payments: { select: { status: true, amount: true } },
      extraCharges: { select: { amount: true } },
    },
  });
  return orders.filter((order) => isOrderFullyPaid(order)).length;
}

/**
 * ประมวลผล + ตรวจสอบข้อมูลฟอร์มออเดอร์ทั้งหมด (ใช้ร่วมกันทั้งสร้างและแก้ไข)
 * - ถ้ามีบริการอาบน้ำ/ตัดขน (คิวส่วนกลาง) หรือไม่มีห้อง → ต้องเลือกคิวจากปฏิทิน
 * - ถ้ามีห้อง → ต้องระบุวัน-เวลาเช็คอิน/เช็คเอาท์ และห้องต้องว่างในช่วงนั้น
 */
export async function buildOrderPlan(
  data: OrderFormData,
  excludeOrderId?: string,
  branchId?: string
): Promise<
  | {
      ok: true;
      appointmentAt: Date | null;
      checkInAt: Date | null;
      checkOutAt: Date | null;
      nights: number;
      items: OrderItemInput[];
      subtotal: number;
      depositAmount: number;
      holidaySurcharge: number;
      holidayLabel: string | null;
      room: NonNullable<RoomWithCategory>;
      roomUnitId: string | null;
      boardingOptions: BoardingOptions | null;
    }
  | {
      ok: true;
      room: null;
      appointmentAt: Date | null;
      checkInAt: null;
      checkOutAt: null;
      nights: 0;
      items: OrderItemInput[];
      subtotal: number;
      depositAmount: number;
      holidaySurcharge: number;
      holidayLabel: string | null;
      roomUnitId: string | null;
      boardingOptions: BoardingOptions | null;
    }
  | { ok: false; error: string }
> {
  const hasSomething =
    data.serviceIds.length > 0 || data.productLines.length > 0 || !!data.roomId;
  if (!hasSomething) {
    return { ok: false, error: "กรุณาเพิ่มบริการ ห้องพัก หรือสินค้าอย่างน้อย 1 รายการ" };
  }

  const [services, room, products] = await Promise.all([
    data.serviceIds.length
      ? prisma.service.findMany({ where: { id: { in: data.serviceIds } } })
      : Promise.resolve([]),
    data.roomId
      ? prisma.room.findFirst({
          where: { id: data.roomId, ...(branchId ? { branchId } : {}) },
          include: { category: true },
        })
      : Promise.resolve(null),
    data.productLines.length
      ? prisma.product.findMany({ where: { id: { in: data.productLines.map((p) => p.productId) } } })
      : Promise.resolve([]),
  ]);

  // ถ้ามีห้อง ใช้เวลาเช็คอิน/เช็คเอาท์เป็นตัวอ้างอิงแทนคิวส่วนกลาง — แม้จะมีบริการอาบน้ำ/ตัดขนติดมาด้วยก็ไม่ต้องเลือกคิวซ้ำ
  const needsAppointment = !room;

  let appointmentAt: Date | null = null;
  if (needsAppointment) {
    const { appointmentDate, appointmentTime } = data;
    if (
      !appointmentDate ||
      !appointmentTime ||
      !isValidDateStr(appointmentDate) ||
      !isValidTimeStr(appointmentTime)
    ) {
      return { ok: false, error: "กรุณาเลือกวันและเวลาคิวจากปฏิทินก่อนสร้างออเดอร์" };
    }
    appointmentAt = buildSlotDate(appointmentDate, appointmentTime);
    if (appointmentAt.getTime() < Date.now()) {
      return { ok: false, error: "ไม่สามารถจองคิวย้อนหลังได้ กรุณาเลือกเวลาในอนาคต" };
    }
    if (!(await isSlotAvailable(appointmentDate, appointmentTime, excludeOrderId, data.queueType, branchId))) {
      return { ok: false, error: "ช่วงเวลานี้มีคิวแล้ว กรุณาเลือกช่วงเวลาอื่น" };
    }
  }

  let checkInAt: Date | null = null;
  let checkOutAt: Date | null = null;
  let nights = 0;
  if (room) {
    const { checkInDate, checkInTime, checkOutDate, checkOutTime } = data;
    if (
      !checkInDate ||
      !checkInTime ||
      !checkOutDate ||
      !checkOutTime ||
      !isValidDateStr(checkInDate) ||
      !isValidTimeStr(checkInTime) ||
      !isValidDateStr(checkOutDate) ||
      !isValidTimeStr(checkOutTime)
    ) {
      return { ok: false, error: "กรุณาระบุวัน-เวลาเช็คอินและเช็คเอาท์ของห้อง/พื้นที่" };
    }
    checkInAt = buildSlotDate(checkInDate, checkInTime);
    checkOutAt = buildSlotDate(checkOutDate, checkOutTime);
    if (checkOutAt.getTime() <= checkInAt.getTime()) {
      return { ok: false, error: "เวลาเช็คเอาท์ต้องอยู่หลังเวลาเช็คอิน" };
    }
    // ห้องรายครั้ง (Daycare/Pawsome) ปกติเช็คอิน-เอาท์วันเดียวกัน คิด "1 ครั้ง" — แต่ถ้าจองข้ามวัน
    // (เปิดให้ทำได้แล้ว) ให้คิดราคาเหมือนห้องรายคืนทั่วไป (ราคาต่อคืน × จำนวนคืน) กันคิดเงินขาด
    nights =
      room.category.billingUnit === "PER_NIGHT" || checkInDate !== checkOutDate
        ? Math.max(1, daysBetween(checkInDate, checkOutDate))
        : 0;
    if (!(await isRoomAvailable(room.id, checkInAt, checkOutAt, excludeOrderId))) {
      return { ok: false, error: "ห้อง/พื้นที่นี้ถูกจองในช่วงเวลาดังกล่าวแล้ว กรุณาเลือกห้องหรือช่วงเวลาอื่น" };
    }
  }

  // ห้องย่อย: กันจองซ้ำเลขห้องเดียวกันในช่วงเวลาที่ทับกัน (เช็คฝั่ง server เสมอ)
  let roomUnitId: string | null = null;
  if (room && checkInAt && checkOutAt) {
    const unit = await resolveRoomUnitId(room.id, data.roomUnitId, checkInAt, checkOutAt, excludeOrderId);
    if (!unit.ok) return unit;
    roomUnitId = unit.id;
  }

  const items: OrderItemInput[] = [];
  for (const s of services) {
    items.push({
      itemType: "SERVICE",
      refId: s.id,
      name: s.name,
      unitPrice: s.price,
      quantity: 1,
      subtotal: s.price,
    });
  }
  // คิดราคาโรงแรมแบบใหม่ (ชนิดสัตว์/น้ำหนัก + แบบคิดราคา + แพ็คเกจ + บริการเสริม) เฉพาะเมื่อฟอร์มพนักงานส่ง useBoardingPricing มา
  const staffBoarding = !!room && data.useBoardingPricing && room.category.billingUnit === 'PER_NIGHT';
  let boardingOptions: BoardingOptions | null = null;
  if (room && staffBoarding) {
    // แบบคิดราคา (ค้างคืน / รายวัน / รายชั่วโมง) ระบบตรวจเองจากวัน-เวลาเช็คอิน → เช็คเอาท์ ไม่ใช้ค่าที่หน้าจอส่งมา
    const stay = detectBoardingStay(data.checkInDate!, data.checkInTime!, data.checkOutDate!, data.checkOutTime!);
    if (!stay.ok) {
      return { ok: false, error: 'เวลาเช็คเอาท์ต้องอยู่หลังเวลาเช็คอิน' };
    }
    // ค้างคืน = จำนวนคืน, รายวัน/รายชั่วโมง (วันเดียวกัน) = 0 คืน
    nights = stay.billingMode === 'OVERNIGHT' ? stay.nights : 0;
    const stayUnits = stay.billingMode === 'OVERNIGHT' ? stay.nights : 1;
    const opts = {
      ...normalizeBoardingOptions(data.boardingOptions, stayUnits),
      billingMode: stay.billingMode,
      hours: stay.billingMode === 'OVERNIGHT' ? 1 : stay.hours,
    };
    const pet = data.petId
      ? await prisma.pet.findUnique({ where: { id: data.petId }, select: { species: true, weightKg: true, customerId: true } })
      : null;
    if (!pet) return { ok: false, error: 'กรุณาเลือกสัตว์เลี้ยงเพื่อคิดราคาห้องพัก' };
    if (pet.customerId !== data.customerId) return { ok: false, error: 'สัตว์เลี้ยงที่เลือกไม่ใช่ของลูกค้ารายนี้' };
    const pastBoardingStays = await countPastBoardingStays(data.customerId, excludeOrderId);
    const mainRateKey = boardingRateKey(pet.species, pet.weightKg, pet.species === 'DOG' ? opts.weightTier : null);
    // ใช้คืนจากแพ็คเกจที่ซื้อไว้ — หน้าจอส่งมาแค่ว่าเลือกแพ็คเกจไหน ยอดคงเหลือ/สิทธิ์เช็คจากฐานข้อมูลที่นี่เสมอ
    let credit: BoardingPackageBalance | null = null;
    if (opts.packageUse && opts.package === 'NONE' && stay.billingMode === 'OVERNIGHT') {
      const useId = opts.packageUse.orderId;
      credit = (await listCustomerPackages(data.customerId, excludeOrderId)).find((p) => p.orderId === useId) ?? null;
      if (!credit) return { ok: false, error: 'ไม่พบแพ็คเกจที่เลือก กรุณาเลือกใหม่' };
      if (!credit.paid) return { ok: false, error: 'แพ็คเกจนี้ยังชำระเงินไม่ครบ จึงยังใช้ไม่ได้' };
      if (credit.remaining <= 0) return { ok: false, error: 'แพ็คเกจนี้ใช้ครบทุกคืนแล้ว' };
      if (checkInAt && checkInAt.getTime() >= Date.parse(credit.expiresAt)) {
        return { ok: false, error: 'วันเช็คอินเลยวันหมดอายุของแพ็คเกจแล้ว' };
      }
      if (credit.rateKey !== mainRateKey) {
        return { ok: false, error: 'แพ็คเกจนี้ใช้ได้เฉพาะสัตว์เลี้ยงในช่วงน้ำหนักเดียวกับตอนที่ซื้อ' };
      }
    }
    const calc = computeBoarding({
      species: pet.species,
      petWeightKg: pet.weightKg,
      options: opts,
      nannyType: data.nannyType,
      cctvRequested: data.cctvRequested,
      roomName: roomDisplayName(room.category.name, room.name),
      roomId: room.id,
      roomSurcharge: room.pricePerNight,
      stayUnits,
      pastBoardingStays,
      late: stay.late,
      lateMinutes: stay.lateMinutes,
      packageCredit: credit,
    });
    if (calc.problem === 'NO_WEIGHT_TIER') {
      return { ok: false, error: 'กรุณาเลือกช่วงน้ำหนักของสุนัขเพื่อคิดราคาห้องพัก' };
    }
    if (opts.package === 'FIVE_FREE_ONE' && !calc.fiveFreeOneEligible) {
      return { ok: false, error: 'แพ็คเกจ 5 ฟรี 1 ใช้ได้เฉพาะลูกค้าที่เข้าพักเกิน 3 ครั้งขึ้นไป' };
    }
    // สัตว์เลี้ยงตัวที่ 2 ขึ้นไปที่แชร์ห้องเดียวกัน (เก็บใน boardingOptions.extraPets — ไม่ต้องแก้ schema)
    const extraPets: BoardingExtraPet[] = [];
    const seenPetIds = new Set<string>([data.petId!]);
    for (const ep of opts.extraPets) {
      if (seenPetIds.has(ep.petId)) continue;
      seenPetIds.add(ep.petId);
      extraPets.push({ ...ep });
    }
    const rateKeys: (string | null)[] = [
      boardingRateKey(pet.species, pet.weightKg, pet.species === 'DOG' ? calc.tier : null),
    ];
    if (extraPets.length > 0) {
      const extraRows = await prisma.pet.findMany({
        where: { id: { in: extraPets.map((e) => e.petId) }, customerId: data.customerId },
        select: { id: true, species: true, weightKg: true },
      });
      for (let i = 0; i < extraPets.length; i++) {
        const row = extraRows.find((x) => x.id === extraPets[i].petId);
        if (!row) return { ok: false, error: 'สัตว์เลี้ยงที่เลือกไม่ใช่ของลูกค้ารายนี้' };
        if (row.species !== 'DOG') extraPets[i].weightTier = null;
        else if (!extraPets[i].weightTier) extraPets[i].weightTier = dogTierFromWeight(row.weightKg);
        rateKeys.push(boardingRateKey(row.species, row.weightKg, extraPets[i].weightTier));
      }
    }
    if (extraPets.length > 0 && (opts.package !== 'NONE' || credit) && !sameBoardingRateTier(rateKeys)) {
      return { ok: false, error: 'สัตว์เลี้ยงต้องอยู่ในช่วงน้ำหนักเดียวกันจึงจะใช้แพ็คเกจร่วมกันได้' };
    }
    for (const line of calc.lines) {
      items.push({
        itemType: line.itemType,
        refId: line.refId,
        name: line.name,
        unitPrice: line.unitPrice,
        quantity: line.quantity,
        subtotal: line.subtotal,
      });
    }
    boardingOptions = {
      ...opts,
      weightTier: pet.species === 'DOG' ? calc.tier : null,
      package: calc.packageApplied,
      extraPets,
      packageSale:
        calc.packageApplied !== 'NONE' && mainRateKey
          ? { nights: calc.packagePaidNights + calc.freeUnits, rateKey: mainRateKey, surcharge: calc.surcharge }
          : null,
      packageUse: credit ? { orderId: credit.orderId, nights: calc.packageUsedNights } : null,
    };
  } else if (room) {
      const qty = nights > 0 ? nights : 1;
      const unitLabel = nights > 0 ? `${nights} คืน` : "1 ครั้ง";
      items.push({
        itemType: "ROOM",
        refId: room.id,
        name: `${roomDisplayName(room.category.name, room.name)} (${unitLabel})`,
        unitPrice: room.pricePerNight,
        quantity: qty,
        subtotal: room.pricePerNight * qty,
      });
      if (data.nannyType === "REGULAR") {
        items.push({
          itemType: "SERVICE",
          refId: "nanny-regular",
          name: `พี่เลี้ยงดูแลพิเศษ (${qty} คืน)`,
          unitPrice: NANNY_REGULAR_RATE,
          quantity: qty,
          subtotal: NANNY_REGULAR_RATE * qty,
        });
      } else if (data.nannyType === "VIP") {
        items.push({
          itemType: "SERVICE",
          refId: "nanny-vip",
          name: `พี่เลี้ยงดูแลพิเศษ VIP (${qty} คืน)`,
          unitPrice: NANNY_VIP_RATE,
          quantity: qty,
          subtotal: NANNY_VIP_RATE * qty,
        });
      }
      if (data.cctvRequested) {
        items.push({
          itemType: "SERVICE",
          refId: "cctv-room",
          name: "ห้องกล้องวงจรปิด",
          unitPrice: CCTV_ROOM_RATE,
          quantity: 1,
          subtotal: CCTV_ROOM_RATE,
        });
      }
  }
  for (const line of data.productLines) {
    const p = products.find((x) => x.id === line.productId);
    if (!p) continue;
    items.push({
      itemType: "PRODUCT",
      refId: p.id,
      name: p.name,
      unitPrice: p.price,
      quantity: line.quantity,
      subtotal: p.price * line.quantity,
    });
  }

  const subtotal = items.reduce((sum, it) => sum + it.subtotal, 0);

  // นโยบายมัดจำ: ห้องพัก/บริการอื่นๆ ไม่มีมัดจำ (จ่ายเต็มจำนวนเสมอ) — จองอาบน้ำบังคับมัดจำ 300 ต่อออเดอร์เสมอ
  const depositAmount = room
    ? 0
    : data.queueType === "BATH"
      ? Math.min(BATH_DEPOSIT_AMOUNT, subtotal)
      : 0;

  // ค่าธรรมเนียมวันหยุด — อิงวันที่ให้บริการจริง (เช็คอิน ถ้ามีห้อง, ไม่งั้นใช้วันนัดคิว)
  const serviceDateStr = room ? data.checkInDate : data.appointmentDate;
  let holidaySurcharge = 0;
  let holidayLabel: string | null = null;
  if (serviceDateStr && isValidDateStr(serviceDateStr)) {
    const holidayDate = thaiDayRange(serviceDateStr).start;
    const holiday = branchId
      ? await prisma.holiday.findUnique({
          where: { branchId_date: { branchId, date: holidayDate } },
        })
      : await prisma.holiday.findFirst({
          where: { date: holidayDate },
        });
    // วันหยุดปกติแสดงบนปฏิทินเฉยๆ ไม่คิดค่าธรรมเนียม
    if (holiday && holiday.kind === "SPECIAL") {
      holidaySurcharge = holiday.extraCharge;
      holidayLabel = holiday.title;
    }
  }

  if (room) {
    return {
      ok: true,
      appointmentAt,
      checkInAt,
      checkOutAt,
      nights,
      items,
      subtotal,
      depositAmount,
      holidaySurcharge,
      holidayLabel,
      room,
      roomUnitId,
      boardingOptions,
    };
  }
  return {
    ok: true,
    appointmentAt,
    checkInAt: null,
    checkOutAt: null,
    nights: 0,
    items,
    subtotal,
    depositAmount,
    holidaySurcharge,
    holidayLabel,
    room: null,
    roomUnitId: null,
    boardingOptions: null,
  };
}

type OrderPlanOk = Extract<Awaited<ReturnType<typeof buildOrderPlan>>, { ok: true }>;

/**
 * ข้อมูลยาเห็บหมัด ณ ตอนจอง — ดึงจากข้อมูลสัตว์เลี้ยง (ที่เดียวที่ลูกค้า/พนักงานกรอก) เก็บลงออเดอร์ไว้เป็นประวัติ
 * ใช้ชื่อยาในฐานข้อมูลถ้าจับคู่แล้ว ไม่งั้นใช้ข้อความที่พิมพ์ไว้ — ออเดอร์ไม่เขียนทับข้อมูลสัตว์เลี้ยงอีกแล้ว
 */
export async function petFleaTickSnapshot(petId: string | null | undefined) {
  if (!petId) return { lastFleaTickAt: null, fleaTickMedicine: null };
  const pet = await prisma.pet.findUnique({
    where: { id: petId },
    select: { lastFleaTickAt: true, fleaTickMedicine: true, fleaTickProduct: { select: { name: true } } },
  });
  return {
    lastFleaTickAt: pet?.lastFleaTickAt ?? null,
    fleaTickMedicine: pet?.fleaTickProduct?.name ?? pet?.fleaTickMedicine ?? null,
  };
}

/**
 * สร้าง Order row จริงพร้อม retry เผื่อรหัสชนกัน + snapshot ข้อมูลวัคซีน/เห็บหมัดลงตัวสัตว์เลี้ยง
 * ใช้ร่วมกันทั้งฝั่งพนักงาน (createOrder) และฝั่งลูกค้า (liffCreateOrder) — ผู้เรียกไปเรียก
 * createInitialPayments(...) เองต่อ (อยู่ใน orders.ts เพราะเกี่ยวกับ payment/QR โดยตรง)
 */
export async function persistOrder(
  plan: OrderPlanOk,
  data: OrderFormData,
  meta: {
    createdById: string | null;
    createdVia: CreationChannel;
    /** ออเดอร์ที่มาจากตะกร้าใน LINE — ผูกคำขอจอง ตั้งสถานะเริ่มต้น และเก็บรายละเอียดทรงขน */
    bookingRequestId?: string;
    status?: "PENDING_APPROVAL" | "PENDING_PAYMENT";
    groomingStyleNote?: string | null;
    groomingStyleImages?: string[];
    branchId: string;
    branchCode: string;
  }
): Promise<{ ok: true; id: string; total: number } | { ok: false; error: string }> {
  const total = plan.subtotal + plan.holidaySurcharge;
  const fleaTick = await petFleaTickSnapshot(data.petId);

  let order: { id: string } | null = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = await generateOrderCode(meta.branchCode);
    try {
      order = await prisma.$transaction(async (tx) => {
        if (plan.roomUnitId && plan.room && plan.checkInAt && plan.checkOutAt) {
          const conflictError = await lockAndCheckRoomUnit(tx, plan.room.id, plan.roomUnitId, plan.checkInAt, plan.checkOutAt);
          if (conflictError) throw new RoomUnitConflictError(conflictError);
        }
        const packageError = await lockAndCheckPackageUse(tx, data.customerId, plan.boardingOptions?.packageUse);
        if (packageError) throw new RoomUnitConflictError(packageError);
        return tx.order.create({
        data: {
          code,
          branchId: meta.branchId,
          customerId: data.customerId,
          petId: data.petId || null,
          roomId: plan.room?.id ?? null,
          roomUnitId: plan.roomUnitId,
          nights: plan.nights,
          appointmentAt: plan.appointmentAt,
          queueType: plan.appointmentAt ? data.queueType : null,
          checkInAt: plan.checkInAt,
          checkOutAt: plan.checkOutAt,
          nannyType: data.nannyType,
          cctvRequested: data.cctvRequested,
          boardingOptions: plan.boardingOptions ? (plan.boardingOptions as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
          depositAmount: plan.depositAmount,
          holidaySurcharge: plan.holidaySurcharge,
          holidayLabel: plan.holidayLabel,
          vaccineComplete: data.vaccineComplete,
          ...fleaTick,
          subtotal: plan.subtotal,
          total,
          note: data.note || null,
          createdById: meta.createdById,
          updatedById: meta.createdById,
          createdVia: meta.createdVia,
          status: meta.status ?? "PENDING_PAYMENT",
          // กันคิวชั่วคราว 1 ชม. เฉพาะตอนรอพนักงานอนุมัติคิว (ลูกค้าจองเองผ่าน LINE) — พนักงานสร้างเองไม่ต้องมีกำหนด
          queueHoldExpiresAt: meta.status === "PENDING_APPROVAL" ? new Date(Date.now() + QUEUE_HOLD_TTL_MS) : null,
          bookingRequestId: meta.bookingRequestId ?? null,
          groomingStyleNote: meta.groomingStyleNote || null,
          groomingStyleImages: meta.groomingStyleImages ?? [],
          groomingStyleImagesAt: meta.groomingStyleImages?.length ? new Date() : null,
          items: { create: plan.items },
        },
      });
      });
      break;
    } catch (e) {
      if (e instanceof RoomUnitConflictError) return { ok: false, error: e.message };
      const isDup = (e as { code?: string })?.code === "P2002";
      if (isDup && attempt < 4) continue; // รหัสชน — สร้างเลขใหม่แล้วลองอีก
      throw e;
    }
  }
  if (!order) return { ok: false, error: "สร้างออเดอร์ไม่สำเร็จ กรุณาลองใหม่" };

  if (data.petId) {
    await prisma.pet.update({
      where: { id: data.petId },
      data: { vaccineComplete: data.vaccineComplete },
    });
  }

  return { ok: true, id: order.id, total };
}
