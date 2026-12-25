"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireManager } from "@/lib/auth-helpers";
import { localizeActionResult } from "@/lib/server-messages";
import type { ActionResult } from "./customers";

const branchSchema = z.object({
  id: z.string().optional(),
  code: z
    .string()
    .trim()
    .min(2, "รหัสสาขาอย่างน้อย 2 ตัวอักษร")
    .max(8, "รหัสสาขายาวเกินไป")
    .regex(/^[A-Za-z0-9]+$/, "รหัสสาขาใช้ได้เฉพาะตัวอักษรและตัวเลข"),
  name: z.string().trim().min(1, "กรุณากรอกชื่อสาขา"),
  nameEn: z.string().trim().min(1, "กรุณากรอกชื่อสาขาภาษาอังกฤษ"),
  address: z.string().optional(),
  phone: z.string().optional(),
  isActive: z.coerce.boolean().default(true),
});

export async function upsertBranchImpl(input: unknown): Promise<ActionResult> {
  await requireManager();
  const parsed = branchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, code, name, nameEn, address, phone, isActive } = parsed.data;
  const normalizedCode = code.toUpperCase();

  try {
    if (id) {
      await prisma.branch.update({
        where: { id },
        data: {
          code: normalizedCode,
          name,
          nameEn,
          address: address?.trim() || null,
          phone: phone?.trim() || null,
          isActive,
        },
      });
    } else {
      const created = await prisma.branch.create({
        data: {
          code: normalizedCode,
          name,
          nameEn,
          address: address?.trim() || null,
          phone: phone?.trim() || null,
          isActive,
        },
      });
      const products = await prisma.product.findMany({ select: { id: true } });
      if (products.length > 0) {
        await prisma.productBranchStock.createMany({
          data: products.map((p) => ({ productId: p.id, branchId: created.id, stockQty: 0 })),
          skipDuplicates: true,
        });
      }
    }
  } catch {
    return { ok: false, error: "รหัสสาขานี้มีอยู่แล้ว" };
  }

  revalidatePath("/settings/branches");
  revalidatePath("/", "layout");
  return { ok: true, message: "บันทึกสาขาเรียบร้อย" };
}

export async function upsertBranch(input: unknown): Promise<ActionResult> {
  return localizeActionResult(await upsertBranchImpl(input));
}
