import { prisma } from "@/lib/prisma";
import { BOARDING_PACKAGES, normalizeBoardingOptions, type BoardingPackage } from "@/lib/boarding-pricing";
import { isOrderFullyPaid } from "@/lib/order-kind";

/**
 * แพ็คเกจฝากค้างคืน (5 ฟรี 1 / 9 ฟรี 1) ที่ลูกค้าซื้อไว้ — ไม่มีตารางแยก เก็บอยู่ในออเดอร์เอง:
 * - ออเดอร์ที่ "ซื้อ" เก็บ boardingOptions.packageSale (พักได้กี่คืน / เรทน้ำหนัก / ค่าห้องเพิ่มที่จ่ายไปแล้ว)
 * - ออเดอร์ที่ "ใช้" เก็บ boardingOptions.packageUse (ตัดจากออเดอร์ไหน กี่คืน)
 * คงเหลือคำนวณสดทุกครั้ง จึงไม่มียอดให้เพี้ยน — ยกเลิกออเดอร์ที่ใช้ไป คืนจะกลับมาเอง
 */

/** อายุคูปอง (เดือน) นับจากวันที่ซื้อ — ตรงกับข้อความในรายละเอียดแพ็คเกจบนฟอร์ม */
export const PACKAGE_VALID_MONTHS = 6;

export type BoardingPackageBalance = {
  /** id ของออเดอร์ที่ซื้อแพ็คเกจ */
  orderId: string;
  orderCode: string;
  package: Exclude<BoardingPackage, "NONE">;
  label: string;
  rateKey: string;
  /** ค่าห้องเพิ่มต่อคืนที่รวมอยู่ในราคาแพ็คเกจแล้ว */
  surcharge: number;
  totalNights: number;
  usedNights: number;
  remaining: number;
  /** ชำระเงินครบแล้ว — ยังไม่ครบใช้ไม่ได้ */
  paid: boolean;
  purchasedAt: string;
  expiresAt: string;
  expired: boolean;
};

export type PackageOrderRow = {
  id: string;
  code: string;
  status: string;
  nights: number;
  createdAt: Date;
  total: number;
  boardingOptions: unknown;
  payments: { status: string; amount: number }[];
  extraCharges: { amount: number }[];
  items: { itemType: string; name: string }[];
};

export function packageExpiry(purchasedAt: Date): Date {
  const d = new Date(purchasedAt);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + PACKAGE_VALID_MONTHS);
  // 31 ส.ค. + 6 เดือน ต้องได้สิ้นเดือน ก.พ. ไม่ใช่ล้นไปต้น มี.ค.
  if (d.getUTCDate() !== day) d.setUTCDate(0);
  return d;
}

/** คำนวณแพ็คเกจคงเหลือจากออเดอร์ทั้งหมดของลูกค้า 1 คน (ฟังก์ชันล้วน ไม่แตะฐานข้อมูล) */
export function computePackageBalances(
  orders: PackageOrderRow[],
  now: Date,
  excludeOrderId?: string
): BoardingPackageBalance[] {
  const active = orders.filter((o) => o.status !== "CANCELLED" && o.id !== excludeOrderId);
  const parsed = active.map((o) => ({ o, opts: normalizeBoardingOptions(o.boardingOptions) }));
  const usedBySale = new Map<string, number>();
  for (const { opts } of parsed) {
    if (!opts.packageUse) continue;
    usedBySale.set(opts.packageUse.orderId, (usedBySale.get(opts.packageUse.orderId) ?? 0) + opts.packageUse.nights);
  }
  const result: BoardingPackageBalance[] = [];
  for (const { o, opts } of parsed) {
    if (!opts.packageSale || opts.package === "NONE") continue;
    const { label } = BOARDING_PACKAGES[opts.package];
    // รายการแพ็คเกจถูกลบออกจากออเดอร์ทีหลัง = ไม่ได้ซื้อแล้ว
    if (!o.items.some((it) => it.itemType === "ROOM" && it.name.includes(label))) continue;
    const totalNights = opts.packageSale.nights;
    // คืนที่พักในออเดอร์ที่ซื้อเองก็ตัดจากแพ็คเกจนี้ด้วย
    const usedNights = Math.min(totalNights, Math.min(o.nights, totalNights) + (usedBySale.get(o.id) ?? 0));
    const expiresAt = packageExpiry(o.createdAt);
    result.push({
      orderId: o.id,
      orderCode: o.code,
      package: opts.package,
      label,
      rateKey: opts.packageSale.rateKey,
      surcharge: opts.packageSale.surcharge,
      totalNights,
      usedNights,
      remaining: totalNights - usedNights,
      paid: isOrderFullyPaid(o),
      purchasedAt: o.createdAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      expired: expiresAt.getTime() <= now.getTime(),
    });
  }
  // ใกล้หมดอายุก่อนขึ้นก่อน
  return result.sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
}

type Db = Pick<typeof prisma, "order" | "$executeRaw">;

export async function listCustomerPackages(
  customerId: string,
  excludeOrderId?: string,
  db: Db = prisma
): Promise<BoardingPackageBalance[]> {
  if (!customerId) return [];
  const orders = await db.order.findMany({
    where: { customerId, roomId: { not: null }, status: { not: "CANCELLED" } },
    select: {
      id: true,
      code: true,
      status: true,
      nights: true,
      createdAt: true,
      total: true,
      boardingOptions: true,
      payments: { select: { status: true, amount: true } },
      extraCharges: { select: { amount: true } },
      items: { select: { itemType: true, name: true } },
    },
  });
  return computePackageBalances(orders, new Date(), excludeOrderId);
}

/**
 * เช็คซ้ำในทรานแซกชันก่อนบันทึก — กันสองคนตัดคืนสุดท้ายของแพ็คเกจเดียวกันพร้อมกัน
 * คืนข้อความ error ถ้าคืนไม่พอแล้ว, null = ใช้ได้
 */
export async function lockAndCheckPackageUse(
  tx: Db,
  customerId: string,
  use: { orderId: string; nights: number } | null | undefined,
  excludeOrderId?: string
): Promise<string | null> {
  if (!use) return null;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"boarding-package:" + use.orderId}))`;
  const pkg = (await listCustomerPackages(customerId, excludeOrderId, tx)).find((p) => p.orderId === use.orderId);
  if (!pkg || pkg.remaining < use.nights) return "คืนคงเหลือในแพ็คเกจไม่พอแล้ว กรุณาตรวจสอบแล้วลองใหม่";
  return null;
}

/** จำนวนคืนที่ออเดอร์อื่นตัดจากแพ็คเกจในออเดอร์นี้ไปแล้ว — ใช้กันยกเลิกออเดอร์ที่ซื้อ */
export async function countPackageNightsUsedElsewhere(saleOrderId: string, customerId: string): Promise<number> {
  const orders = await prisma.order.findMany({
    where: { customerId, id: { not: saleOrderId }, roomId: { not: null }, status: { not: "CANCELLED" } },
    select: { boardingOptions: true },
  });
  return orders.reduce((sum, o) => {
    const use = normalizeBoardingOptions(o.boardingOptions).packageUse;
    return use?.orderId === saleOrderId ? sum + use.nights : sum;
  }, 0);
}
