"use server";

import { localizeActionResult } from "@/lib/server-messages";

import { z } from "zod";
import bcrypt from "bcryptjs";
import ExcelJS from "exceljs";
import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser, requireAdmin } from "@/lib/auth-helpers";
import { SHOP_INFO_KEYS, upsertSetting } from "@/lib/settings";
import { canMutateBranchRecord, getBranchScope, requireWriteBranch } from "@/lib/branch";
import { applyBranchStockChange, ensureProductBranchStocks, getProductStockQty } from "@/lib/branch-stock";
import { isManagerRole } from "@/lib/roles";
import type { ActionResult } from "./customers";

/* ---------------- Products / Stock ---------------- */

const productSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "กรุณากรอกชื่อสินค้า"),
  nameEn: z.string().trim().nullish(),
  target: z.enum(["PET", "HUMAN"]).default("PET"),
  category: z.string().nullish(),
  price: z.coerce.number().int().min(0),
  cost: z.coerce.number().int().min(0).nullish(),
  stockQty: z.coerce.number().int().min(0).optional(), // ไม่ส่งมาตอนแก้ไข = ไม่แตะสต็อก
  unit: z.string().default("ชิ้น"),
  imageUrl: z.string().nullish(),
  active: z.coerce.boolean().default(true),
});

export async function upsertProductImpl(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, ...data } = parsed.data;

  const write = await requireWriteBranch();
  if (!write.ok) return write;
  const { stockQty, ...catalog } = data;

  if (id) {
    await prisma.product.update({ where: { id }, data: { ...catalog, updatedById: user.id } });
    if (stockQty !== undefined) {
      await prisma.$transaction(async (tx) => {
        const current = await getProductStockQty(id, write.branchId, tx);
        if (current !== stockQty) {
          await applyBranchStockChange(tx, {
            productId: id,
            branchId: write.branchId,
            type: "ADJUST",
            quantity: stockQty,
            reason: "แก้ไขจำนวนคงเหลือจากหน้าสินค้า",
            createdById: user.id,
          });
        }
      });
    }
  } else {
    const created = await prisma.product.create({
      data: { ...catalog, stockQty: 0, createdById: user.id, updatedById: user.id },
    });
    await prisma.$transaction(async (tx) => {
      await ensureProductBranchStocks(tx, created.id, { branchId: write.branchId, stockQty: stockQty ?? 0 });
    });
  }
  revalidatePath("/settings/stock");
  return { ok: true, message: "บันทึกสินค้าเรียบร้อย" };
}

export async function upsertProduct(input: unknown): Promise<ActionResult> {
  return localizeActionResult(await upsertProductImpl(input));
}

/* ---------------- นำเข้า/ส่งออกสินค้า (Excel) — ร้านค้า & คาเฟ่ ---------------- */

const PRODUCT_IMPORT_HEADERS = [
  "ชื่อสินค้า",
  "หมวด (ของสัตว์ / ของคน)",
  "ประเภท",
  "ราคาขาย",
  "ต้นทุน",
  "หน่วย",
  "จำนวนคงเหลือ",
  "ชื่ออังกฤษ",
  "รูปภาพ",
];
const IMAGE_COL = PRODUCT_IMPORT_HEADERS.length; // คอลัมน์รูป (เริ่มนับที่ 1)
const EXPORT_IMAGE_PX = 120; // ขนาดรูปย่อในไฟล์ส่งออก
const STORED_IMAGE_PX = 480; // ขนาดสูงสุดของรูปที่เก็บลงฐานข้อมูล

function styleProductSheet(sheet: ExcelJS.Worksheet) {
  sheet.getRow(1).font = { bold: true };
  sheet.columns.forEach((col, i) => {
    col.width = i === IMAGE_COL - 1 ? 18 : 22;
  });
}

/** สร้างไฟล์ Excel เปล่าพร้อม header + แถวตัวอย่าง ให้ดาวน์โหลดไปกรอกแล้วนำเข้ากลับ */
export async function exportProductTemplateImpl(): Promise<
  { ok: true; base64: string; filename: string } | { ok: false; error: string }
> {
  await requireUser();

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("สินค้า");
  sheet.addRow(PRODUCT_IMPORT_HEADERS);
  sheet.addRow(["ขนมสุนัข Jerky", "ของสัตว์", "ขนม", 50, 30, "ซอง", 100, "Dog Jerky"]);
  styleProductSheet(sheet);

  const buffer = await workbook.xlsx.writeBuffer();
  return {
    ok: true,
    base64: Buffer.from(buffer).toString("base64"),
    filename: "แบบฟอร์มนำเข้าสินค้า.xlsx",
  };
}

export async function exportProductTemplate(): Promise<
  { ok: true; base64: string; filename: string } | { ok: false; error: string }
> {
  return localizeActionResult(await exportProductTemplateImpl());
}

/** ส่งออกสินค้าที่มีอยู่จริงในระบบ (รวมรูป) เป็นไฟล์ master data — ส่งให้คนอื่นแนบ/เปลี่ยนรูปแล้วนำเข้ากลับได้
 *  รูปฝังเป็นรูปลอยในคอลัมน์ "รูปภาพ" แถวละรูป ถ้าจะเปลี่ยนรูปให้ลบรูปเดิมแล้ววางรูปใหม่ทับในช่องแถวเดียวกัน */
export async function exportProductsImpl(): Promise<
  { ok: true; base64: string; filename: string } | { ok: false; error: string }
> {
  await requireUser();
  const products = await prisma.product.findMany({
    orderBy: [{ target: "asc" }, { category: "asc" }, { name: "asc" }],
  });

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("สินค้า");
  sheet.addRow(PRODUCT_IMPORT_HEADERS);
  styleProductSheet(sheet);

  for (const [i, p] of products.entries()) {
    const rowNo = i + 2;
    sheet.addRow([
      p.name,
      p.target === "HUMAN" ? "ของคน" : "ของสัตว์",
      p.category ?? "",
      p.price,
      p.cost ?? "",
      p.unit,
      p.stockQty,
      p.nameEn ?? "",
    ]);

    const m = p.imageUrl?.match(/^data:image\/[\w+.-]+;base64,(.+)$/);
    if (!m) continue;
    try {
      const jpeg = await sharp(Buffer.from(m[1], "base64"))
        .rotate()
        .resize(EXPORT_IMAGE_PX, EXPORT_IMAGE_PX, { fit: "inside" })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 80 })
        .toBuffer();
      const meta = await sharp(jpeg).metadata();
      const imageId = workbook.addImage({
        buffer: jpeg as unknown as ExcelJS.Buffer,
        extension: "jpeg",
      });
      sheet.getRow(rowNo).height = 70;
      sheet.addImage(imageId, {
        tl: { col: IMAGE_COL - 1 + 0.1, row: rowNo - 1 + 0.1 },
        ext: { width: (meta.width ?? EXPORT_IMAGE_PX) * 0.5, height: (meta.height ?? EXPORT_IMAGE_PX) * 0.5 },
      });
    } catch {
      // รูปเสียก็ข้าม ให้ส่วนอื่นของไฟล์ยังออกได้
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const date = new Date().toISOString().slice(0, 10);
  return {
    ok: true,
    base64: Buffer.from(buffer).toString("base64"),
    filename: `master-data-สินค้า-${date}.xlsx`,
  };
}

export async function exportProducts(): Promise<
  { ok: true; base64: string; filename: string } | { ok: false; error: string }
> {
  return localizeActionResult(await exportProductsImpl());
}

const importRowSchema = z.object({
  name: z.string().min(1),
  nameEn: z.string().optional(),
  target: z.enum(["PET", "HUMAN"]),
  category: z.string().optional(),
  price: z.coerce.number().int().min(0),
  cost: z.coerce.number().int().min(0).optional(),
  unit: z.string().min(1).default("ชิ้น"),
  stockQty: z.coerce.number().int().min(0).default(0),
});

/** นำเข้าสินค้าจำนวนมากจากไฟล์ Excel (แถวไหนชื่อซ้ำของเดิม = อัปเดตทับ)
 *  รูปที่วางลอยในคอลัมน์ "รูปภาพ" จะถูกย่อแล้วบันทึกเป็นรูปสินค้า; แถวที่ไม่มีรูปจะไม่แตะรูปเดิม */
export async function importProductsImpl(formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "กรุณาเลือกไฟล์" };

  const arrayBuffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(arrayBuffer);
  } catch {
    return { ok: false, error: "อ่านไฟล์ไม่ได้ กรุณาใช้ไฟล์ .xlsx ตามแบบฟอร์ม" };
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) return { ok: false, error: "ไม่พบข้อมูลในไฟล์" };

  // รูปลอยในชีต → จับคู่กับแถวที่รูปวางอยู่ (nativeRow เริ่มที่ 0 ส่วนแถวใน Excel เริ่มที่ 1)
  const imageByRow = new Map<number, Buffer>();
  for (const img of sheet.getImages()) {
    const media = workbook.getImage(Number(img.imageId));
    if (!media?.buffer) continue;
    imageByRow.set(img.range.tl.nativeRow + 1, media.buffer as unknown as Buffer);
  }

  const existingByName = new Map(
    (await prisma.product.findMany({ select: { id: true, name: true } })).map((p) => [p.name, p.id])
  );

  let imported = 0;
  let skipped = 0;
  let withImage = 0;
  for (let i = 2; i <= sheet.rowCount; i++) {
    const row = sheet.getRow(i);
    const name = String(row.getCell(1).text ?? "").trim();
    if (!name) continue;

    const targetRaw = String(row.getCell(2).text ?? "").trim();
    const parsed = importRowSchema.safeParse({
      name,
      nameEn: String(row.getCell(8).text ?? "").trim() || undefined,
      target: targetRaw === "ของคน" ? "HUMAN" : "PET",
      category: String(row.getCell(3).text ?? "").trim() || undefined,
      price: row.getCell(4).value,
      cost: row.getCell(5).value || undefined,
      unit: String(row.getCell(6).text ?? "").trim() || "ชิ้น",
      stockQty: row.getCell(7).value || 0,
    });
    if (!parsed.success) {
      skipped++;
      continue;
    }

    let imageUrl: string | undefined;
    const rawImage = imageByRow.get(i);
    if (rawImage) {
      try {
        const out = await sharp(rawImage)
          .rotate()
          .resize(STORED_IMAGE_PX, STORED_IMAGE_PX, { fit: "inside", withoutEnlargement: true })
          .flatten({ background: "#ffffff" })
          .jpeg({ quality: 82 })
          .toBuffer();
        imageUrl = `data:image/jpeg;base64,${out.toString("base64")}`;
        withImage++;
      } catch {
        // รูปอ่านไม่ได้ก็นำเข้าข้อมูลสินค้าต่อโดยไม่แตะรูป
      }
    }

    const existingId = existingByName.get(parsed.data.name);
    const { stockQty, ...catalog } = parsed.data;
    if (existingId) {
      await prisma.product.update({
        where: { id: existingId },
        data: { ...catalog, ...(imageUrl ? { imageUrl } : {}), updatedById: user.id },
      });
      const write = await requireWriteBranch();
      if (write.ok) {
        await prisma.$transaction(async (tx) => {
          await applyBranchStockChange(tx, {
            productId: existingId,
            branchId: write.branchId,
            type: "ADJUST",
            quantity: stockQty,
            reason: "นำเข้าสินค้า",
            createdById: user.id,
          });
        });
      }
    } else {
      const created = await prisma.product.create({
        data: { ...catalog, stockQty: 0, imageUrl, createdById: user.id, updatedById: user.id },
      });
      const write = await requireWriteBranch();
      await prisma.$transaction(async (tx) => {
        await ensureProductBranchStocks(
          tx,
          created.id,
          write.ok ? { branchId: write.branchId, stockQty } : undefined
        );
      });
    }
    imported++;
  }

  revalidatePath("/shop");
  revalidatePath("/settings/stock");
  const parts = [`นำเข้าสำเร็จ ${imported} รายการ`];
  if (withImage > 0) parts.push(`แนบรูป ${withImage} รายการ`);
  if (skipped > 0) parts.push(`ข้าม ${skipped} แถวที่ข้อมูลไม่ถูกต้อง`);
  return { ok: true, message: parts.join(" · ") };
}

export async function importProducts(formData: FormData): Promise<ActionResult> {
  return localizeActionResult(await importProductsImpl(formData));
}

export async function adjustStockImpl(input: {
  productId: string;
  type: "IN" | "OUT" | "ADJUST";
  quantity: number;
  reason?: string;
}): Promise<ActionResult> {
  const user = await requireUser();
  const { productId, type, quantity, reason } = input;
  // ตั้งเป็นจำนวน 0 ได้ (ของหมด) แต่รับเข้า/ตัดออกต้องมากกว่า 0
  if (!Number.isInteger(quantity) || quantity < 0 || (quantity === 0 && type !== "ADJUST")) {
    return { ok: false, error: "จำนวนต้องมากกว่า 0" };
  }

  const write = await requireWriteBranch();
  if (!write.ok) return write;

  await prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product) throw new Error("ไม่พบสินค้า");
    await applyBranchStockChange(tx, {
      productId,
      branchId: write.branchId,
      type,
      quantity,
      reason: reason || null,
      createdById: user.id,
    });
  });

  revalidatePath("/settings/stock");
  return { ok: true, message: "ปรับสต็อกเรียบร้อย" };
}

export async function adjustStock(input: {
  productId: string;
  type: "IN" | "OUT" | "ADJUST";
  quantity: number;
  reason?: string;
}): Promise<ActionResult> {
  return localizeActionResult(await adjustStockImpl(input));
}

export async function deleteProductImpl(id: string): Promise<ActionResult> {
  await requireUser();
  await prisma.product.delete({ where: { id } });
  revalidatePath("/settings/stock");
  return { ok: true, message: "ลบสินค้าเรียบร้อย" };
}

export async function deleteProduct(id: string): Promise<ActionResult> {
  return localizeActionResult(await deleteProductImpl(id));
}

/* ---------------- Room categories ---------------- */

const roomCategorySchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "กรุณากรอกชื่อหมวดหมู่"),
  billingUnit: z.enum(["PER_NIGHT", "PER_VISIT"]),
  sortOrder: z.coerce.number().int().default(0),
  description: z.string().nullish(),
  active: z.boolean().optional(),
});

export async function upsertRoomCategoryImpl(input: unknown): Promise<ActionResult> {
  await requireUser();
  const parsed = roomCategorySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, ...data } = parsed.data;
  const write = await requireWriteBranch();
  if (!write.ok) return write;

  try {
    if (id) {
      const existing = await prisma.roomCategory.findUnique({ where: { id } });
      if (!existing) return { ok: false, error: "ไม่พบหมวดหมู่" };
      const user = await requireUser();
      if (!canMutateBranchRecord(user, existing.branchId)) {
        return { ok: false, error: "ไม่มีสิทธิ์แก้ไขออเดอร์ของสาขาอื่น" };
      }
      // active ไม่มีค่าเริ่มต้นใน schema — ไม่ส่งมาคือไม่แตะ หมวดที่ปิดไว้ต้องไม่ถูกเปิดกลับเองจากการกดบันทึก
      await prisma.roomCategory.update({ where: { id }, data });
    } else {
      await prisma.roomCategory.create({ data: { ...data, branchId: write.branchId } });
    }
  } catch {
    return { ok: false, error: "ชื่อหมวดหมู่นี้มีอยู่แล้ว" };
  }
  revalidatePath("/settings/rooms");
  return { ok: true, message: "บันทึกหมวดหมู่เรียบร้อย" };
}

export async function upsertRoomCategory(input: unknown): Promise<ActionResult> {
  return localizeActionResult(await upsertRoomCategoryImpl(input));
}

export async function deleteRoomCategoryImpl(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const existing = await prisma.roomCategory.findUnique({ where: { id } });
  if (!existing) return { ok: false, error: "ไม่พบหมวดหมู่" };
  if (!canMutateBranchRecord(user, existing.branchId)) {
    return { ok: false, error: "ไม่มีสิทธิ์แก้ไขออเดอร์ของสาขาอื่น" };
  }
  const roomCount = await prisma.room.count({ where: { categoryId: id } });
  if (roomCount > 0) {
    return { ok: false, error: "ลบไม่ได้ ยังมีห้อง/พื้นที่ในหมวดนี้อยู่ กรุณาย้ายหรือลบห้องก่อน" };
  }
  await prisma.roomCategory.delete({ where: { id } });
  revalidatePath("/settings/rooms");
  return { ok: true, message: "ลบหมวดหมู่เรียบร้อย" };
}

export async function deleteRoomCategory(id: string): Promise<ActionResult> {
  return localizeActionResult(await deleteRoomCategoryImpl(id));
}

/* ---------------- Rooms ---------------- */

const roomSchema = z.object({
  id: z.string().optional(),
  categoryId: z.string().min(1, "กรุณาเลือกหมวดหมู่"),
  name: z.string().min(1, "กรุณากรอกชื่อ/เลขห้อง"),
  sortOrder: z.coerce.number().int().default(0),
  size: z.enum(["SMALL", "MEDIUM", "LARGE", "XLARGE"]).nullish(),
  hasAir: z.coerce.boolean().default(false),
  hasFan: z.coerce.boolean().default(false),
  hasCctv: z.coerce.boolean().default(false),
  cctvModel: z.string().optional(),
  cctvSerial: z.string().optional(),
  pricePerNight: z.coerce.number().int().min(0),
  equipment: z.string().nullish(),
  description: z.string().optional(),
  active: z.boolean().optional(),
});

export async function upsertRoomImpl(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = roomSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, ...rest } = parsed.data;
  const data = {
    ...rest,
    cctvModel: rest.hasCctv ? (rest.cctvModel ?? null) : null,
    cctvSerial: rest.hasCctv ? (rest.cctvSerial ?? null) : null,
  };
  const write = await requireWriteBranch();
  if (!write.ok) return write;

  try {
    if (id) {
      const existing = await prisma.room.findUnique({ where: { id } });
      if (!existing) return { ok: false, error: "ไม่พบห้องพัก" };
      if (!canMutateBranchRecord(user, existing.branchId)) {
        return { ok: false, error: "ไม่มีสิทธิ์แก้ไขออเดอร์ของสาขาอื่น" };
      }
      // active ไม่มีค่าเริ่มต้นใน schema — ไม่ส่งมาคือไม่แตะ ห้องที่ปิดไว้ต้องไม่ถูกเปิดกลับเองจากการกดบันทึก
      await prisma.room.update({ where: { id }, data });
    } else {
      await prisma.room.create({ data: { ...data, branchId: write.branchId } });
    }
  } catch {
    return { ok: false, error: "ชื่อ/เลขยูนิตนี้มีอยู่แล้วในหมวดนี้" };
  }
  revalidatePath("/settings/rooms");
  return { ok: true, message: "บันทึกห้องพักเรียบร้อย" };
}

export async function upsertRoom(input: unknown): Promise<ActionResult> {
  return localizeActionResult(await upsertRoomImpl(input));
}

export async function deleteRoomImpl(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const existing = await prisma.room.findUnique({ where: { id } });
  if (!existing) return { ok: false, error: "ไม่พบห้องพัก" };
  if (!canMutateBranchRecord(user, existing.branchId)) {
    return { ok: false, error: "ไม่มีสิทธิ์แก้ไขออเดอร์ของสาขาอื่น" };
  }
  await prisma.room.delete({ where: { id } });
  revalidatePath("/settings/rooms");
  return { ok: true, message: "ลบห้องพักเรียบร้อย" };
}

export async function deleteRoom(id: string): Promise<ActionResult> {
  return localizeActionResult(await deleteRoomImpl(id));
}

/* ---------------- Services ---------------- */

const serviceSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "กรุณากรอกชื่อบริการ"),
  category: z.enum(["BATH", "GROOMING", "BOARDING", "OTHER", "PET_TAXI"]),
  group: z.enum(["ADDON", "TREATMENT", "SPA"]).optional(),
  speciesScope: z.enum(["DOG", "CAT"]).optional(),
  defaultOn: z.coerce.boolean().default(false),
  sortOrder: z.coerce.number().int().default(0),
  description: z.string().optional(),
  price: z.coerce.number().int().min(0),
  active: z.coerce.boolean().default(true),
  commissionPercent: z.coerce.number().min(0).max(100).optional(),
  commissionFlat: z.coerce.number().int().min(0).optional(),
});

export async function upsertServiceImpl(input: unknown): Promise<ActionResult> {
  await requireUser();
  const parsed = serviceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, ...rest } = parsed.data;
  const data = {
    ...rest,
    group: rest.group ?? null,
    speciesScope: rest.speciesScope ?? null,
    commissionPercent: rest.commissionPercent ?? null,
    commissionFlat: rest.commissionFlat ?? null,
  };

  if (id) {
    await prisma.service.update({ where: { id }, data });
  } else {
    await prisma.service.create({ data });
  }
  revalidatePath("/settings/services");
  revalidatePath("/orders/new");
  return { ok: true, message: "บันทึกบริการเรียบร้อย" };
}

export async function upsertService(input: unknown): Promise<ActionResult> {
  return localizeActionResult(await upsertServiceImpl(input));
}

export async function deleteServiceImpl(id: string): Promise<ActionResult> {
  await requireUser();
  await prisma.service.delete({ where: { id } });
  revalidatePath("/settings/services");
  revalidatePath("/orders/new");
  return { ok: true, message: "ลบบริการเรียบร้อย" };
}

export async function deleteService(id: string): Promise<ActionResult> {
  return localizeActionResult(await deleteServiceImpl(id));
}

/* ---------------- Bank Accounts (ADMIN only) ---------------- */

const bankSchema = z
  .object({
    id: z.string().optional(),
    bankName: z.string().min(1, "กรุณากรอกชื่อธนาคาร/ช่องทาง"),
    accountName: z.string().min(1, "กรุณากรอกชื่อบัญชี"),
    accountNumber: z.string().default(""),
    promptpayId: z.string().optional(),
    type: z.enum(["PROMPTPAY", "BANK"]).default("BANK"),
    isDefault: z.coerce.boolean().default(false),
    active: z.coerce.boolean().default(true),
  })
  // บัญชีธนาคารต้องมีเลขบัญชี ส่วนพร้อมเพย์ใช้หมายเลขพร้อมเพย์แทน (ไม่ต้องกรอกเลขบัญชี)
  .superRefine((data, ctx) => {
    if (data.type === "BANK") {
      // เครื่องหมาย "-" ใช้คั่นได้ ไม่นับรวมเป็นจำนวนหลัก แต่ที่เหลือต้องเป็นตัวเลขล้วน 10-12 หลัก
      const digitsOnly = data.accountNumber.replace(/-/g, "");
      const valid = /^\d+$/.test(digitsOnly) && digitsOnly.length >= 10 && digitsOnly.length <= 12;
      if (!valid) {
        ctx.addIssue({
          code: "custom",
          path: ["accountNumber"],
          message: "เลขบัญชีต้องเป็นตัวเลข 10-12 หลัก (คั่นด้วย - ได้ ไม่นับรวมจำนวนหลัก)",
        });
      }
    } else if (!data.promptpayId?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["promptpayId"],
        message: "กรุณากรอกหมายเลขพร้อมเพย์",
      });
    }
  });

export async function upsertBankAccountImpl(input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = bankSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, ...data } = parsed.data;
  const writeBank = await requireWriteBranch();
  if (!writeBank.ok) return writeBank;

  await prisma.$transaction(async (tx) => {
    // ให้มี default ได้เพียงหนึ่งเดียวต่อ PromptPay ในสาขานั้น
    if (data.isDefault && data.type === "PROMPTPAY") {
      await tx.bankAccount.updateMany({
        where: { type: "PROMPTPAY", isDefault: true, branchId: writeBank.branchId },
        data: { isDefault: false },
      });
    }
    if (id) {
      const existing = await tx.bankAccount.findUnique({ where: { id } });
      if (!existing || !canMutateBranchRecord(user, existing.branchId)) {
        throw new Error("ไม่มีสิทธิ์แก้ไขออเดอร์ของสาขาอื่น");
      }
      await tx.bankAccount.update({ where: { id }, data });
    } else {
      await tx.bankAccount.create({ data: { ...data, branchId: writeBank.branchId } });
    }
  });

  revalidatePath("/settings/bank-accounts");
  return { ok: true, message: "บันทึกบัญชีเรียบร้อย" };
}

export async function upsertBankAccount(input: unknown): Promise<ActionResult> {
  return localizeActionResult(await upsertBankAccountImpl(input));
}

export async function deleteBankAccountImpl(id: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const existing = await prisma.bankAccount.findUnique({ where: { id } });
  if (!existing) return { ok: false, error: "ไม่พบบัญชี" };
  if (!canMutateBranchRecord(user, existing.branchId)) {
    return { ok: false, error: "ไม่มีสิทธิ์แก้ไขออเดอร์ของสาขาอื่น" };
  }
  await prisma.bankAccount.delete({ where: { id } });
  revalidatePath("/settings/bank-accounts");
  return { ok: true, message: "ลบบัญชีเรียบร้อย" };
}

export async function deleteBankAccount(id: string): Promise<ActionResult> {
  return localizeActionResult(await deleteBankAccountImpl(id));
}

/* ---------------- Users (ADMIN only) ---------------- */

const userCreateSchema = z.object({
  username: z.string().min(3, "ชื่อผู้ใช้อย่างน้อย 3 ตัวอักษร"),
  name: z.string().min(1, "กรุณากรอกชื่อ"),
  email: z.string().optional(),
  password: z.string().min(4, "รหัสผ่านอย่างน้อย 4 ตัวอักษร"),
  role: z.enum(["MANAGER", "ADMIN", "USER", "GROOMER"]).default("USER"),
  groomerLevel: z.enum(["JUNIOR", "SENIOR"]).optional(),
  branchId: z.string().optional().nullable(),
});

export async function createUserImpl(input: unknown): Promise<ActionResult> {
  const me = await requireAdmin();
  const parsed = userCreateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { password, groomerLevel, role, branchId, ...rest } = parsed.data;
  if (role === "GROOMER" && !groomerLevel) {
    return { ok: false, error: "กรุณาเลือกระดับช่างอาบน้ำ (Junior/Senior)" };
  }
  if (role === "MANAGER" && !isManagerRole(me.role)) {
    return { ok: false, error: "ไม่มีสิทธิ์จัดการผู้ใช้สาขาอื่น" };
  }

  let assignedBranchId: string | null = null;
  if (role !== "MANAGER") {
    if (isManagerRole(me.role)) {
      assignedBranchId = branchId || null;
      if (!assignedBranchId) return { ok: false, error: "กรุณาเลือกสาขา" };
    } else {
      assignedBranchId = me.branchId;
      if (!assignedBranchId) return { ok: false, error: "กรุณาเลือกสาขา" };
    }
  }

  try {
    await prisma.user.create({
      data: {
        ...rest,
        role,
        branchId: assignedBranchId,
        groomerLevel: role === "GROOMER" ? groomerLevel : null,
        email: rest.email || null,
        passwordHash: await bcrypt.hash(password, 10),
      },
    });
  } catch {
    return { ok: false, error: "ชื่อผู้ใช้หรืออีเมลนี้มีอยู่แล้ว" };
  }
  revalidatePath("/settings/users");
  return { ok: true, message: "เพิ่มผู้ใช้งานเรียบร้อย" };
}

export async function createUser(input: unknown): Promise<ActionResult> {
  return localizeActionResult(await createUserImpl(input));
}

const userUpdateSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  email: z.string().optional(),
  role: z.enum(["MANAGER", "ADMIN", "USER", "GROOMER"]),
  active: z.coerce.boolean(),
  password: z.string().optional(),
  groomerLevel: z.enum(["JUNIOR", "SENIOR"]).optional(),
  branchId: z.string().optional().nullable(),
});

export async function updateUserImpl(input: unknown): Promise<ActionResult> {
  const me = await requireAdmin();
  const parsed = userUpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, password, groomerLevel, role, branchId, ...rest } = parsed.data;
  if (role === "GROOMER" && !groomerLevel) {
    return { ok: false, error: "กรุณาเลือกระดับช่างอาบน้ำ (Junior/Senior)" };
  }
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return { ok: false, error: "ไม่พบผู้ใช้งาน" };
  if (!isManagerRole(me.role) && target.branchId !== me.branchId) {
    return { ok: false, error: "ไม่มีสิทธิ์จัดการผู้ใช้สาขาอื่น" };
  }
  if ((role === "MANAGER" || target.role === "MANAGER") && !isManagerRole(me.role)) {
    return { ok: false, error: "ไม่มีสิทธิ์จัดการผู้ใช้สาขาอื่น" };
  }

  let assignedBranchId: string | null = target.branchId;
  if (role === "MANAGER") assignedBranchId = null;
  else if (isManagerRole(me.role)) {
    assignedBranchId = branchId || target.branchId;
    if (!assignedBranchId) return { ok: false, error: "กรุณาเลือกสาขา" };
  } else {
    assignedBranchId = me.branchId;
  }

  await prisma.user.update({
    where: { id },
    data: {
      ...rest,
      role,
      branchId: assignedBranchId,
      groomerLevel: role === "GROOMER" ? groomerLevel : null,
      email: rest.email || null,
      ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}),
    },
  });
  revalidatePath("/settings/users");
  return { ok: true, message: "อัปเดตผู้ใช้งานเรียบร้อย" };
}

export async function updateUser(input: unknown): Promise<ActionResult> {
  return localizeActionResult(await updateUserImpl(input));
}

export async function deleteUserImpl(id: string): Promise<ActionResult> {
  const me = await requireAdmin();
  if (me.id === id) return { ok: false, error: "ไม่สามารถลบบัญชีตัวเองได้" };
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return { ok: false, error: "ไม่พบผู้ใช้งาน" };
  if (!isManagerRole(me.role) && (target.role === "MANAGER" || target.branchId !== me.branchId)) {
    return { ok: false, error: "ไม่มีสิทธิ์จัดการผู้ใช้สาขาอื่น" };
  }
  await prisma.user.delete({ where: { id } });
  revalidatePath("/settings/users");
  return { ok: true, message: "ลบผู้ใช้งานเรียบร้อย" };
}

export async function deleteUser(id: string): Promise<ActionResult> {
  return localizeActionResult(await deleteUserImpl(id));
}

/* ---------------- วันหยุด / ค่าธรรมเนียมพิเศษ (ADMIN only) ---------------- */

const holidaySchema = z.object({
  id: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "รูปแบบวันที่ไม่ถูกต้อง"),
  title: z.string().min(1, "กรุณากรอกชื่อวันหยุด"),
  kind: z.enum(["NORMAL", "SPECIAL"]).default("SPECIAL"),
  extraCharge: z.coerce.number().int().min(0).default(0),
});

export async function upsertHolidayImpl(input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = holidaySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, date, ...fields } = parsed.data;
  // วันหยุดปกติไม่มีค่าธรรมเนียม
  const rest = { ...fields, extraCharge: fields.kind === "NORMAL" ? 0 : fields.extraCharge };
  const dateValue = new Date(`${date}T00:00:00+07:00`);
  const write = await requireWriteBranch();
  if (!write.ok) return write;

  try {
    if (id) {
      const existing = await prisma.holiday.findUnique({ where: { id } });
      if (!existing) return { ok: false, error: "ไม่พบวันหยุด" };
      if (!canMutateBranchRecord(user, existing.branchId)) {
        return { ok: false, error: "ไม่มีสิทธิ์แก้ไขออเดอร์ของสาขาอื่น" };
      }
      await prisma.holiday.update({ where: { id }, data: { ...rest, date: dateValue } });
    } else {
      await prisma.holiday.create({ data: { ...rest, date: dateValue, branchId: write.branchId } });
    }
  } catch (e) {
    // P2002 = ชนคีย์ไม่ซ้ำ (วันที่ซ้ำ) — error อื่นต้องไม่ถูกแปะป้ายว่า "ซ้ำ" ไม่งั้นหาสาเหตุจริงไม่เจอ
    if ((e as { code?: string }).code === "P2002") {
      return { ok: false, error: "มีวันหยุดของวันที่นี้อยู่แล้ว" };
    }
    console.error("upsertHoliday failed", e);
    return { ok: false, error: "บันทึกวันหยุดไม่สำเร็จ กรุณาลองใหม่" };
  }
  revalidatePath("/settings/holidays");
  return { ok: true, message: "บันทึกวันหยุดเรียบร้อย" };
}

export async function upsertHoliday(input: unknown): Promise<ActionResult> {
  return localizeActionResult(await upsertHolidayImpl(input));
}

export async function deleteHolidayImpl(id: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const existing = await prisma.holiday.findUnique({ where: { id } });
  if (!existing) return { ok: false, error: "ไม่พบวันหยุด" };
  if (!canMutateBranchRecord(user, existing.branchId)) {
    return { ok: false, error: "ไม่มีสิทธิ์แก้ไขออเดอร์ของสาขาอื่น" };
  }
  await prisma.holiday.delete({ where: { id } });
  revalidatePath("/settings/holidays");
  return { ok: true, message: "ลบวันหยุดเรียบร้อย" };
}

export async function deleteHoliday(id: string): Promise<ActionResult> {
  return localizeActionResult(await deleteHolidayImpl(id));
}

/* ---------------- ข้อมูลร้าน (ADMIN only) — ใช้แสดงบนใบเสร็จ ---------------- */

const shopInfoSchema = z.object({
  name: z.string().min(1, "กรุณากรอกชื่อร้าน"),
  address: z.string().optional(),
  taxId: z.string().optional(),
  lineId: z.string().optional(),
  phone: z.string().optional(),
  hours: z.string().optional(),
});

export async function upsertShopInfoImpl(input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = shopInfoSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { name, address, taxId, lineId, phone, hours } = parsed.data;
  const scope = await getBranchScope();

  // ชื่อร้าน / เลขผู้เสียภาษี / LINE / เวลาทำการ เป็นค่าร่วมทั้งระบบ
  await upsertSetting(SHOP_INFO_KEYS.name, name, null);
  await upsertSetting(SHOP_INFO_KEYS.taxId, taxId ?? "", null);
  await upsertSetting(SHOP_INFO_KEYS.lineId, lineId ?? "", null);
  await upsertSetting(SHOP_INFO_KEYS.hours, hours ?? "", null);

  // ที่อยู่และเบอร์โทรเป็นของสาขา — ผู้จัดการที่ดูทุกสาขาบันทึกเป็นค่าตั้งต้นทั้งระบบ
  const branchId = scope.writeBranchId;
  await upsertSetting(SHOP_INFO_KEYS.address, address ?? "", branchId);
  await upsertSetting(SHOP_INFO_KEYS.phone, phone ?? "", branchId);
  if (branchId) {
    await prisma.branch.update({
      where: { id: branchId },
      data: { address: address ?? null, phone: phone ?? null },
    });
  } else if (!isManagerRole(user.role) && user.branchId) {
    await prisma.branch.update({
      where: { id: user.branchId },
      data: { address: address ?? null, phone: phone ?? null },
    });
  }

  revalidatePath("/settings/shop-info");
  return { ok: true, message: "บันทึกข้อมูลร้านเรียบร้อย" };
}

export async function upsertShopInfo(input: unknown): Promise<ActionResult> {
  return localizeActionResult(await upsertShopInfoImpl(input));
}
