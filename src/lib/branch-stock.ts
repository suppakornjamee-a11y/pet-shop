import { prisma } from "@/lib/prisma";
import type { Prisma, StockMovementType } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

/** เรียกใน transaction ต้องส่ง tx มาด้วย — อ่านผ่าน connection อื่นจะค้างรอ transaction ตัวเอง */
export async function getProductStockQty(
  productId: string,
  branchId: string,
  db: Tx = prisma
): Promise<number> {
  const row = await db.productBranchStock.findUnique({
    where: { productId_branchId: { productId, branchId } },
    select: { stockQty: true },
  });
  return row?.stockQty ?? 0;
}

export async function getBranchStockMap(
  branchId: string | null
): Promise<Map<string, number>> {
  if (branchId) {
    const rows = await prisma.productBranchStock.findMany({
      where: { branchId },
      select: { productId: true, stockQty: true },
    });
    return new Map(rows.map((r) => [r.productId, r.stockQty]));
  }
  const rows = await prisma.productBranchStock.groupBy({
    by: ["productId"],
    _sum: { stockQty: true },
  });
  return new Map(rows.map((r) => [r.productId, r._sum.stockQty ?? 0]));
}

export async function ensureProductBranchStocks(
  tx: Tx,
  productId: string,
  initial?: { branchId: string; stockQty: number }
) {
  const branches = await tx.branch.findMany({ select: { id: true } });
  for (const branch of branches) {
    const qty = initial && initial.branchId === branch.id ? initial.stockQty : 0;
    await tx.productBranchStock.upsert({
      where: { productId_branchId: { productId, branchId: branch.id } },
      create: { productId, branchId: branch.id, stockQty: qty },
      update: initial && initial.branchId === branch.id ? { stockQty: qty } : {},
    });
  }
  await syncProductTotalStock(tx, productId);
}

export async function syncProductTotalStock(tx: Tx, productId: string) {
  const agg = await tx.productBranchStock.aggregate({
    where: { productId },
    _sum: { stockQty: true },
  });
  await tx.product.update({
    where: { id: productId },
    data: { stockQty: agg._sum.stockQty ?? 0 },
  });
}

export async function applyBranchStockChange(
  tx: Tx,
  params: {
    productId: string;
    branchId: string;
    type: StockMovementType;
    quantity: number;
    reason?: string | null;
    createdById?: string | null;
  }
): Promise<number> {
  const current = await tx.productBranchStock.findUnique({
    where: { productId_branchId: { productId: params.productId, branchId: params.branchId } },
  });
  let next = current?.stockQty ?? 0;
  if (params.type === "IN") next += params.quantity;
  else if (params.type === "OUT") next = Math.max(0, next - params.quantity);
  else next = params.quantity;

  await tx.productBranchStock.upsert({
    where: { productId_branchId: { productId: params.productId, branchId: params.branchId } },
    create: { productId: params.productId, branchId: params.branchId, stockQty: next },
    update: { stockQty: next },
  });
  await tx.stockMovement.create({
    data: {
      productId: params.productId,
      branchId: params.branchId,
      type: params.type,
      quantity: params.quantity,
      reason: params.reason ?? null,
      createdById: params.createdById ?? null,
    },
  });
  await syncProductTotalStock(tx, params.productId);
  return next;
}

export async function decrementBranchStock(
  tx: Tx,
  params: {
    productId: string;
    branchId: string;
    quantity: number;
    reason?: string | null;
    createdById?: string | null;
  }
) {
  await applyBranchStockChange(tx, { ...params, type: "OUT" });
}
