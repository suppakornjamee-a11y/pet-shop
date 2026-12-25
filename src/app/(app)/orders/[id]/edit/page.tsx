import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { toThaiDateStr, toThaiTimeStr } from "@/lib/slots";
import { PageHeader } from "@/components/page-header";
import { OrderForm } from "@/components/order-form";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { requireStaffUser } from "@/lib/auth-helpers";
import { canMutateBranchRecord } from "@/lib/branch";
import { getBranchStockMap } from "@/lib/branch-stock";

export default async function EditOrderPage(props: PageProps<"/orders/[id]/edit">) {
  const user = await requireStaffUser();
  const { id } = await props.params;

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      customer: { include: { pets: true } },
      items: true,
    },
  });
  // บิลร้านอาหารไม่ผูกลูกค้า จึงไม่มีอะไรให้แก้ในฟอร์มนี้
  if (!order || !order.customer) notFound();
  if (!canMutateBranchRecord(user, order.branchId)) redirect(`/orders/${id}`);

  // แก้ไขได้เฉพาะออเดอร์ที่ยังรอชำระเงิน
  // แก้ไขได้ทั้งตอนรอเช็คคิวและรอชำระเงิน — สองสถานะนี้ยังไม่มีเงินเข้ามาเกี่ยวข้อง
  if (order.status !== "PENDING_PAYMENT" && order.status !== "PENDING_APPROVAL") {
    redirect(`/orders/${id}`);
  }

  const [services, rooms, products] = await Promise.all([
    prisma.service.findMany({ where: { active: true }, orderBy: { category: "asc" } }),
    prisma.room.findMany({
      // ห้อง/หมวดที่ปิดใช้งานแล้วไม่ให้เลือกใหม่ — แต่คงห้องเดิมของออเดอร์ไว้ให้แก้รายการอื่นได้
      where: {
        branchId: order.branchId,
        OR: [
          { active: true, category: { active: true } },
          ...(order.roomId ? [{ id: order.roomId }] : []),
        ],
      },
      include: { category: true, units: { where: { active: true }, orderBy: { sortOrder: "asc" } } },
      orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    }),
    prisma.product.findMany({ where: { active: true, target: "PET" }, orderBy: { name: "asc" } }).then(async (products) => {
      const stockMap = await getBranchStockMap(order.branchId);
      return products.map((p) => ({ ...p, stockQty: stockMap.get(p.id) ?? 0 }));
    }),
  ]);

  const productQty: Record<string, number> = {};
  for (const it of order.items) {
    if (it.itemType === "PRODUCT" && it.refId) productQty[it.refId] = it.quantity;
  }
  const serviceIds = order.items
    .filter((i) => i.itemType === "SERVICE" && i.refId)
    .map((i) => i.refId as string);
  const t = getDictionary(await getLocale());

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title={t.orders.editTitle(order.code)}
        description={t.orders.editDescription}
      />
      <OrderForm
        mode="edit"
        boardingFlow={!!order.roomId}
        orderId={order.id}
        services={services}
        rooms={rooms.map((r) => ({
          id: r.id,
          categoryId: r.categoryId,
          categoryName: r.category.name,
          billingUnit: r.category.billingUnit,
          name: r.name,
          pricePerNight: r.pricePerNight,
          hasAir: r.hasAir,
          hasFan: r.hasFan,
          equipment: r.equipment,
          units: r.units.map((u) => ({ id: u.id, name: u.name })),
        }))}
        products={products}
        preselected={{
          id: order.customer.id,
          name: order.customer.name,
          phone: order.customer.phone,
          pets: order.customer.pets.map((p) => ({
            id: p.id,
            name: p.name,
            species: p.species,
            weightKg: p.weightKg,
            vaccineComplete: p.vaccineComplete,
            lastFleaTickAt: p.lastFleaTickAt?.toISOString() ?? null,
            fleaTickMedicine: p.fleaTickMedicine,
          })),
        }}
        appointmentDate={order.appointmentAt ? toThaiDateStr(order.appointmentAt) : undefined}
        appointmentTime={order.appointmentAt ? toThaiTimeStr(order.appointmentAt) : undefined}
        queueType={
          order.queueType === "OTHER" || order.queueType === "PET_TAXI" ? "OTHER" : "BATH"
        }
        initial={{
          petId: order.petId,
          serviceIds,
          roomId: order.roomId,
          roomUnitId: order.roomUnitId,
          checkInDate: order.checkInAt ? toThaiDateStr(order.checkInAt) : undefined,
          checkInTime: order.checkInAt ? toThaiTimeStr(order.checkInAt) : undefined,
          checkOutDate: order.checkOutAt ? toThaiDateStr(order.checkOutAt) : undefined,
          checkOutTime: order.checkOutAt ? toThaiTimeStr(order.checkOutAt) : undefined,
          nannyType: order.nannyType,
          cctvRequested: order.cctvRequested,
          boardingOptions: order.boardingOptions ?? undefined,
          depositAmount: order.depositAmount,
          vaccineComplete: order.vaccineComplete,
          productQty,
          note: order.note,
        }}
      />
    </div>
  );
}
