import { prisma } from "@/lib/prisma";

export async function getSetting(key: string, fallback = "", branchId?: string | null): Promise<string> {
  if (branchId) {
    const branchSetting = await prisma.setting.findFirst({ where: { key, branchId } });
    if (branchSetting) return branchSetting.value;
  }
  const s = await prisma.setting.findFirst({ where: { key, branchId: null } });
  return s?.value ?? fallback;
}

export async function upsertSetting(key: string, value: string, branchId: string | null = null) {
  const existing = await prisma.setting.findFirst({ where: { key, branchId } });
  if (existing) {
    await prisma.setting.update({ where: { id: existing.id }, data: { value } });
  } else {
    await prisma.setting.create({ data: { key, value, branchId } });
  }
}

/** คีย์ที่ใช้เก็บข้อมูลร้านในตาราง Setting (key-value ทั่วไป) — ใช้แสดงบนใบเสร็จและ Rich Menu */
export const SHOP_INFO_KEYS = {
  name: "shop_name",
  address: "shop_address",
  taxId: "shop_tax_id",
  lineId: "shop_line_id",
  phone: "shop_phone",
  hours: "shop_hours",
} as const;

export async function getShopInfo(branchId?: string | null) {
  const [name, address, taxId, lineId, phone, hours, branch] = await Promise.all([
    getSetting(SHOP_INFO_KEYS.name, "Pawsome Space", branchId),
    getSetting(SHOP_INFO_KEYS.address, "", branchId),
    getSetting(SHOP_INFO_KEYS.taxId, "", branchId),
    getSetting(SHOP_INFO_KEYS.lineId, "", branchId),
    getSetting(SHOP_INFO_KEYS.phone, "", branchId),
    getSetting(SHOP_INFO_KEYS.hours, "", branchId),
    branchId
      ? prisma.branch.findUnique({
          where: { id: branchId },
          select: { address: true, phone: true, name: true, nameEn: true },
        })
      : Promise.resolve(null),
  ]);
  return {
    name,
    address: address || branch?.address || "",
    taxId,
    lineId,
    phone: phone || branch?.phone || "",
    hours,
  };
}
