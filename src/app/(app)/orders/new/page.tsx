import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { isSlotAvailable } from "@/lib/booking";
import { isValidDateStr, isValidTimeStr, isPastSlot } from "@/lib/slots";
import { PageHeader } from "@/components/page-header";
import { OrderForm } from "@/components/order-form";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { requireStaffUser } from "@/lib/auth-helpers";

export default async function NewOrderPage(props: PageProps<"/orders/new">) {
  await requireStaffUser();
  const searchParams = await props.searchParams;
  const customerId =
    typeof searchParams.customerId === "string" ? searchParams.customerId : undefined;
  const date = typeof searchParams.date === "string" ? searchParams.date : "";
  const time = typeof searchParams.time === "string" ? searchParams.time : "";
  const roomId = typeof searchParams.roomId === "string" ? searchParams.roomId : "";
  const roomUnitId = typeof searchParams.roomUnitId === "string" ? searchParams.roomUnitId : "";
  const checkIn = typeof searchParams.checkIn === "string" ? searchParams.checkIn : "";
  const queueType =
    searchParams.queueType === "OTHER" ? "OTHER" : searchParams.queueType === "PET_TAXI" ? "PET_TAXI" : "BATH";
  const calendarPath =
    queueType === "OTHER" ? "/calendar-other" : queueType === "PET_TAXI" ? "/calendar-pet-taxi" : "/calendar";

  const hasQueueEntry = isValidDateStr(date) && isValidTimeStr(time);
  const hasRoomEntry = roomId.length > 0;

  // ต้องมาจาก /calendar (จองอาบน้ำ), /calendar-other (จองบริการอื่นๆ), /calendar-pet-taxi (จองเพ็ทแท็กซี่) หรือ /boarding (จองห้อง/พื้นที่) อย่างใดอย่างหนึ่งเสมอ
  if (!hasQueueEntry && !hasRoomEntry) {
    redirect("/calendar");
  }
  if (hasQueueEntry) {
    // จองย้อนหลังไม่ได้
    if (isPastSlot(date, time)) redirect(`${calendarPath}?date=${date}`);
    // ถ้าช่วงเวลาถูกจองไปแล้ว ให้กลับไปเลือกใหม่
    if (!(await isSlotAvailable(date, time, undefined, queueType))) {
      redirect(`${calendarPath}?date=${date}`);
    }
  }

  const [services, rooms, products, preselected] = await Promise.all([
    prisma.service.findMany({
      where: {
        active: true,
        // มาจากปฏิทิน "จองอาบน้ำ" → เฉพาะอาบน้ำ/ตัดขน, "จองบริการอื่นๆ" → เฉพาะหมวดอื่นๆ (เทรนนิ่ง/ฟิตเนส)
        ...(hasQueueEntry
          ? queueType === "OTHER"
            ? { category: "OTHER" as const }
            : queueType === "PET_TAXI"
              ? { category: "PET_TAXI" as const }
              : { category: { in: ["BATH", "GROOMING"] } }
          : {}),
      },
      orderBy: { category: "asc" },
    }),
    prisma.room.findMany({
      where: { active: true, category: { active: true } },
      include: { category: true, units: { where: { active: true }, orderBy: { sortOrder: "asc" } } },
      orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    }),
    prisma.product.findMany({
      where: { active: true, target: "PET" },
      orderBy: { name: "asc" },
    }),
    customerId
      ? prisma.customer.findUnique({ where: { id: customerId }, include: { pets: true } })
      : Promise.resolve(null),
  ]);

  const locale = await getLocale();
  const t = getDictionary(locale);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t.orders.createTitle} />
      <OrderForm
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
        preselected={
          preselected
            ? {
                ...preselected,
                pets: preselected.pets.map((p) => ({
                  ...p,
                  lastFleaTickAt: p.lastFleaTickAt?.toISOString() ?? null,
                })),
              }
            : null
        }
        appointmentDate={hasQueueEntry ? date : undefined}
        appointmentTime={hasQueueEntry ? time : undefined}
        queueType={queueType}
        boardingFlow={hasRoomEntry}
        initial={
          hasRoomEntry
            ? { roomId, roomUnitId: roomUnitId || undefined, checkInDate: isValidDateStr(checkIn) ? checkIn : undefined }
            : undefined
        }
      />
    </div>
  );
}
