import { prisma } from "@/lib/prisma";
import { computeFleaTickStatus, type FleaTickProductInfo } from "@/lib/flea-tick";
import { ACTUAL_CHECKOUT_LOG_PREFIX, CAMERA_REMOVED_LOG, latestActualStay } from "@/lib/order-log";
import { daysBetween, thaiDayRange, toThaiDateStr } from "@/lib/slots";

/** งานที่รอพนักงานลงมือ — คิวใหม่ที่ต้องยืนยัน กับสลิปที่ลูกค้าส่งมาแล้วต้องตรวจ
 *  + ห้องกล้องที่ลูกค้าเช็คเอ้าท์แล้วแต่ยังไม่ได้ยกเลิกแชร์กล้อง
 *  + การแจ้งเตือนของสัตว์เลี้ยง — ถึงกำหนดยาเห็บหมัด และวันเกิดวันนี้ */
export type StaffAlertKind = "CAMERA" | "QUEUE" | "SLIP" | "FLEA_TICK" | "BIRTHDAY";

type StaffAlertBase = {
  /** คีย์ที่ไม่ซ้ำของแต่ละรายการ (ออเดอร์เดียวมีได้ทั้งคิวและสลิป) */
  key: string;
  /** หน้าที่เปิดเมื่อกดรายการนี้ */
  href: string;
  customerName: string;
  petName: string | null;
  /** เวลาที่ใช้นับ "ยังไม่เคยเปิดดู" ของกระดิ่ง */
  at: string;
};

export type StaffAlert =
  | (StaffAlertBase & {
      kind: "CAMERA";
      orderId: string;
      roomName: string;
      /** ห้องย่อย เช่น "5" — null = ไม่ได้ระบุ */
      unitName: string | null;
      /** เวลาเช็คเอาท์จริงที่พนักงานลงไว้ */
      checkedOutAt: string;
    })
  | (StaffAlertBase & {
      kind: "QUEUE" | "SLIP";
      /** id ของออเดอร์ — ใช้ลิงก์เข้าไปจัดการ */
      orderId: string;
      code: string;
      amount: number | null;
    })
  | (StaffAlertBase & {
      kind: "FLEA_TICK";
      petId: string;
      /** วันครบกำหนดให้ยาครั้งถัดไป (YYYY-MM-DD เวลาไทย) */
      dueDate: string;
      /** จำนวนวันที่เลยกำหนดแล้ว — 0 = ครบกำหนดวันนี้ */
      overdueDays: number;
    })
  | (StaffAlertBase & {
      kind: "BIRTHDAY";
      petId: string;
    });

export type StaffAlerts = { count: number; items: StaffAlert[]; userId: string };

/** ยาเห็บหมัดที่เลยกำหนดนานเกินนี้ไม่เตือนซ้ำ (ข้อมูลเก่าที่ลูกค้าไม่ได้กลับมาอัปเดต) */
const FLEA_OVERDUE_WINDOW_DAYS = 30;
const PET_ALERT_LIMIT = 10;

/** เดือน-วันเกิด (MM-DD) ตรงกับวันนี้ไหม — เกิด 29 ก.พ. ให้นับเป็น 28 ก.พ. ในปีที่ไม่ใช่อธิกสุรทิน */
function isBirthdayToday(birthDate: Date, today: string): boolean {
  const birth = toThaiDateStr(birthDate).slice(5);
  const md = today.slice(5);
  if (birth === md) return true;
  if (birth === "02-29" && md === "02-28") {
    const y = Number(today.slice(0, 4));
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return !leap;
  }
  return false;
}

/**
 * รายการแจ้งเตือนของพนักงาน — ใช้ร่วมกันทั้งกระดิ่งมุมขวาบนและการ์ด "แจ้งเตือน" บนหน้าแรก
 * ลำดับ: ลบกล้องห้องที่เช็คเอ้าท์แล้ว → ยาเห็บหมัดถึงกำหนด → วันเกิดวันนี้ → คิวใหม่/สลิป (ใหม่สุดก่อน)
 */
export async function loadStaffAlerts(
  user: {
    id: string;
    role: string;
    branchId?: string | null;
  },
  filterBranchId?: string | null
): Promise<StaffAlerts> {
  const scopedBranchId =
    filterBranchId ?? (user.role !== "MANAGER" ? user.branchId ?? undefined : undefined);
  // ช่างอาบน้ำยืนยันคิว/ตรวจสลิปไม่ได้อยู่แล้ว ไม่ต้องรบกวนด้วยตัวเลขที่กดอะไรไม่ได้
  if (user.role === "GROOMER") return { count: 0, items: [], userId: user.id };

  const today = toThaiDateStr(new Date());
  const todayStart = thaiDayRange(today).start.toISOString();

  const [cameras, queues, slips, pets] = await Promise.all([
    // ห้องกล้องที่เช็คเอ้าท์แล้ว แต่ยังไม่มีใครกดยืนยันว่ายกเลิกแชร์กล้อง — เตือนค้างไว้จนกว่าจะกด
    prisma.order.findMany({
      where: {
        status: "COMPLETED",
        cctvRequested: true,
        roomId: { not: null },
        activityLogs: {
          some: { action: { startsWith: ACTUAL_CHECKOUT_LOG_PREFIX } },
          none: { action: CAMERA_REMOVED_LOG },
        },
        ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
      },
      orderBy: { updatedAt: "desc" },
      take: 10,
      select: {
        id: true,
        updatedAt: true,
        customer: { select: { name: true } },
        pet: { select: { name: true } },
        room: { select: { name: true } },
        roomUnit: { select: { name: true } },
        activityLogs: {
          where: { action: { startsWith: ACTUAL_CHECKOUT_LOG_PREFIX } },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { action: true, createdAt: true },
        },
      },
    }),
    // ออเดอร์ที่รอเช็คคิว — รวมรายการในคำขอจองจาก LINE ด้วย (แอดมินอนุมัติทีละรายการ)
    prisma.order.findMany({
      where: {
        status: "PENDING_APPROVAL",
        ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        code: true,
        createdAt: true,
        customer: { select: { name: true } },
        pet: { select: { name: true } },
      },
    }),
    // สลิปที่ลูกค้าอัปโหลดมาแล้วยังไม่มีใครกดยืนยัน — ออเดอร์ที่ยกเลิกไปแล้วไม่ต้องเตือน
    prisma.payment.findMany({
      where: {
        status: "SUBMITTED",
        order: {
          status: { not: "CANCELLED" },
          ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
        },
      },
      orderBy: { submittedAt: "desc" },
      take: 10,
      select: {
        id: true,
        amount: true,
        submittedAt: true,
        createdAt: true,
        order: {
          select: {
            id: true,
            code: true,
            customer: { select: { name: true } },
            pet: { select: { name: true } },
          },
        },
      },
    }),
    prisma.pet.findMany({
      where: {
        OR: [{ birthDate: { not: null } }, { lastFleaTickAt: { not: null } }],
      },
      select: {
        id: true,
        name: true,
        species: true,
        birthDate: true,
        customerId: true,
        lastFleaTickAt: true,
        fleaTickProduct: true,
        customer: { select: { name: true } },
      },
    }),
  ]);

  const fleaAlerts: Extract<StaffAlert, { kind: "FLEA_TICK" }>[] = [];
  const birthdayAlerts: Extract<StaffAlert, { kind: "BIRTHDAY" }>[] = [];

  for (const pet of pets) {
    const base = {
      href: `/customers/${pet.customerId}`,
      customerName: pet.customer?.name ?? "",
      petName: pet.name,
      at: todayStart,
      petId: pet.id,
    };

    if (pet.birthDate && isBirthdayToday(pet.birthDate, today)) {
      birthdayAlerts.push({ ...base, kind: "BIRTHDAY", key: `birthday-${pet.id}` });
    }

    if (pet.lastFleaTickAt) {
      const status = computeFleaTickStatus({
        givenAt: pet.lastFleaTickAt,
        product: pet.fleaTickProduct as FleaTickProductInfo | null,
        petSpecies: pet.species,
        serviceDate: today,
        today,
      });
      if (status.nextDueDate && status.nextDueDate <= today) {
        const overdueDays = daysBetween(status.nextDueDate, today);
        if (overdueDays <= FLEA_OVERDUE_WINDOW_DAYS) {
          fleaAlerts.push({
            ...base,
            kind: "FLEA_TICK",
            key: `flea-${pet.id}`,
            dueDate: status.nextDueDate,
            overdueDays,
          });
        }
      }
    }
  }
  // ครบกำหนดวันนี้ขึ้นก่อน แล้วค่อยเรียงตัวที่เลยกำหนดจากน้อยไปมาก
  fleaAlerts.sort((a, b) => a.overdueDays - b.overdueDays || (a.petName ?? "").localeCompare(b.petName ?? "", "th"));
  birthdayAlerts.sort((a, b) => (a.petName ?? "").localeCompare(b.petName ?? "", "th"));

  const cameraAlerts: StaffAlert[] = cameras.map((o) => {
    // เวลาที่ใช้นับ "ยังไม่เคยเปิดดู" คือเวลาที่กดเช็คเอ้าท์ ไม่ใช่เวลาที่พนักงานเลือกย้อนหลัง
    const at = o.activityLogs[0]?.createdAt ?? o.updatedAt;
    return {
      kind: "CAMERA" as const,
      orderId: o.id,
      key: `camera-${o.id}`,
      href: `/orders/${o.id}`,
      customerName: o.customer?.name ?? "",
      petName: o.pet?.name ?? null,
      roomName: o.room?.name ?? "",
      unitName: o.roomUnit?.name ?? null,
      checkedOutAt: (latestActualStay(o.activityLogs, "OUT") ?? at).toISOString(),
      at: at.toISOString(),
    };
  });

  const orderAlerts: StaffAlert[] = [
    ...queues.map((o) => ({
      kind: "QUEUE" as const,
      orderId: o.id,
      key: `queue-${o.id}`,
      href: `/orders/${o.id}`,
      code: o.code,
      customerName: o.customer?.name ?? "",
      petName: o.pet?.name ?? null,
      amount: null,
      at: o.createdAt.toISOString(),
    })),
    ...slips.map((p) => ({
      kind: "SLIP" as const,
      orderId: p.order.id,
      key: `slip-${p.id}`,
      href: `/orders/${p.order.id}`,
      code: p.order.code,
      customerName: p.order.customer?.name ?? "",
      petName: p.order.pet?.name ?? null,
      amount: p.amount,
      at: (p.submittedAt ?? p.createdAt).toISOString(),
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const items: StaffAlert[] = [
    ...cameraAlerts,
    ...fleaAlerts.slice(0, PET_ALERT_LIMIT),
    ...birthdayAlerts.slice(0, PET_ALERT_LIMIT),
    ...orderAlerts.slice(0, 10),
  ];

  return { count: items.length, items, userId: user.id };
}
