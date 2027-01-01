import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BedDouble,
  Bug,
  CalendarClock,
  PawPrint,
  Pencil,
  ReceiptText,
  Scissors,
  Syringe,
  UserCheck,
  UserRound,
  Video,
  VideoOff,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { allergyText, speciesWithBreed } from "@/lib/pet-notes";
import { normalizeBoardingOptions } from "@/lib/boarding-pricing";
import { requireUser } from "@/lib/auth-helpers";
import { branchDisplayName, canAccessBranch, canMutateBranchRecord } from "@/lib/branch";
import { BranchBadge } from "@/components/branch-badge";
import { MULTI_BRANCH_ENABLED } from "@/lib/branch-flag";
import { formatBaht, formatDate, formatDateTime } from "@/lib/format";
import { roomSentenceLabel, roomTitle } from "@/lib/room-label";
import { getOrderKind, getMyGroomerPhase, getStatusBadgeInfo, isBeforeServiceDay } from "@/lib/order-kind";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { SpeciesIcon } from "@/components/species-icon";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PaymentPanel } from "@/components/payment-panel";
import { OrderStatusControl } from "@/components/order-status-control";
import { DetailSection } from "@/components/order-detail-section";
// import { CustomerPreviewButton } from "@/components/customer-preview-dialog"; // ปิดปุ่ม "ดูข้อมูลลูกค้า" ไว้ก่อน
import { FleaTickStatusBlock } from "@/components/flea-tick-status";
import { SealLabel } from "@/components/verify-seal";
import { computeFleaTickStatus } from "@/lib/flea-tick";
import { BookingRequestPanel, type BookingRequestView } from "@/components/booking-request-panel";
import { amountDueNow } from "@/lib/booking-request";
import { thaiDayRange, toThaiDateStr } from "@/lib/slots";
import { OrderStatusBadges } from "@/components/order-status-badges";
import { OrderExtraCharges } from "@/components/order-extra-charges";
import { AddOrderItemForm } from "@/components/add-order-item-form";
import { OrderItemsRows } from "@/components/order-items-rows";
import { OrderExportImageButton, type OrderExportData } from "@/components/order-export-image-button";
import { StyleImagesViewer } from "@/components/style-images-viewer";
import { CameraRemovedButton } from "@/components/camera-removed-button";
import { FleaCheckPanel } from "@/components/flea-check-panel";
import { CAMERA_REMOVED_LOG, FLEA_STAFF_CHECKED_LOG, latestActualStay, parseFleaCheckLog } from "@/lib/order-log";
import { orderLogDisplayText } from "@/lib/order-log-display";
import { fleaCheckDisplayText } from "@/lib/flea-tick-check";
import { orderItemDisplayName } from "@/lib/order-item-label";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";

/** ไอคอนใบเสร็จ — ต้นฉบับเป็นเส้นสีเข้มสีเดียว ถ้าวางเป็น <img> ตรงๆ จะจมหายไปในธีมมืด
 *  จึงใช้เป็น mask แล้วเทสีตามสีตัวหนังสือของปุ่ม ทำให้เห็นชัดทั้งสองธีม */
function PrintIcon({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block shrink-0 bg-current", className)}
      style={{
        maskImage: "url(/images/icons/receipt.png)",
        WebkitMaskImage: "url(/images/icons/receipt.png)",
        maskSize: "contain",
        WebkitMaskSize: "contain",
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
        maskPosition: "center",
        WebkitMaskPosition: "center",
      }}
    />
  );
}

export default async function OrderDetailPage(props: PageProps<"/orders/[id]">) {
  const user = await requireUser();
  const { id } = await props.params;

  const [order, services] = await Promise.all([
    prisma.order.findUnique({
      where: { id },
      include: {
        customer: true,
        branch: { select: { name: true, nameEn: true, code: true } },
        pet: { include: { fleaTickProduct: true } },
        room: { include: { category: true } },
        roomUnit: true,
        items: { orderBy: { createdAt: "asc" } },
        payments: { orderBy: { createdAt: "asc" }, include: { bankAccount: true } },
        extraCharges: { orderBy: { createdAt: "desc" }, include: { createdBy: true } },
        activityLogs: { orderBy: { createdAt: "desc" }, include: { createdBy: true } },
        bookingRequest: {
          include: {
            orders: {
              orderBy: { createdAt: "asc" },
              select: {
                id: true,
                code: true,
                status: true,
                total: true,
                depositAmount: true,
                appointmentAt: true,
                checkInAt: true,
                checkOutAt: true,
                pet: { select: { name: true, species: true } },
                room: { select: { name: true, category: { select: { name: true } } } },
              roomUnit: { select: { name: true } },
                items: { orderBy: { createdAt: "asc" }, select: { name: true } },
              },
            },
          },
        },
      },
    }),
    prisma.service.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);

  if (!order) notFound();
  if (!canAccessBranch(user, order.branchId)) notFound();

  // สัตว์เลี้ยงตัวที่ 2 ขึ้นไปที่แชร์ห้องเดียวกัน (เก็บไว้ใน boardingOptions.extraPets)
  const extraPetIds = normalizeBoardingOptions(order.boardingOptions).extraPets.map((e) => e.petId);
  const extraPets =
    order.boardingOptions && extraPetIds.length > 0
      ? await prisma.pet.findMany({
          where: { id: { in: extraPetIds } },
          select: { id: true, name: true, species: true },
        })
      : [];

  const extraChargesTotal = order.extraCharges.reduce((sum, c) => sum + c.amount, 0);
  const isShopOrder = order.orderType === "SHOP";
  const verifiedSum = order.payments
    .filter((p) => p.status === "VERIFIED")
    .reduce((sum, p) => sum + p.amount, 0);
  // แก้ไข/เพิ่มรายการในออเดอร์ได้ตราบใดที่ยังไม่ยกเลิกและยอดคงเหลือ (รวมค่าเสียหายเพิ่มเติม) ยังไม่ชำระครบ
  const canMutateOrder = canMutateBranchRecord(user, order.branchId);
  const canEditItems =
    canMutateOrder && order.status !== "CANCELLED" && verifiedSum < order.total + extraChargesTotal;
  const isGroomer = user.role === "GROOMER";
  const orderKind = getOrderKind(order);
  const isFullyPaid = verifiedSum >= order.total + extraChargesTotal;
  const { startedNotFinished: iHaveStartedNotFinished } = getMyGroomerPhase(order.activityLogs, user.id);
  // badge สถานะแบบ personalize (ช่างที่ทำเสร็จแล้ว / รอลูกค้าชำระเงิน) — ใช้ฟังก์ชันเดียวกับหน้าปฏิทินคิว กันขึ้นไม่ตรงกัน
  const badgeInfo = getStatusBadgeInfo(order, user);
  const locale = await getLocale();
  const t = getDictionary(locale);
  // รายชื่อคนที่กด "เริ่มดำเนินการ" ไปแล้ว (ไม่ซ้ำ) — ใช้แสดงผลยืนยันให้ช่างเห็นว่าการกดมีผลจริง
  // (ต้องอยู่หลัง t เพราะเติมคำนำหน้า "ช่าง" จากไฟล์ภาษา)
  const activeWorkers = [
    ...new Set(
      order.activityLogs
        .filter((l) => l.action.endsWith("เริ่มดำเนินการ") && l.createdBy)
        .map((l) => `${t.orders.groomerPrefix}${l.createdBy!.name}`)
    ),
  ];
  const intlLocale = locale === "th" ? "th-TH" : "en-US";
  // คำขอจองจาก LINE ที่ออเดอร์นี้อยู่ — แสดงทุกรายการในคำขอ (อนุมัติคิวทีละรายการด้วยปุ่มของออเดอร์)
  const requestView: BookingRequestView | null = order.bookingRequest
    ? (() => {
        const live = order.bookingRequest.orders.filter((o) => o.status !== "CANCELLED");
        return {
          id: order.bookingRequest.id,
          code: order.bookingRequest.code,
          status: order.bookingRequest.status,
          rescheduleReason: order.bookingRequest.rescheduleReason,
          totalEstimate: live.reduce((s, o) => s + o.total, 0),
          dueNow: live.reduce((s, o) => s + amountDueNow(o), 0),
          items: order.bookingRequest.orders.map((o) => ({
            orderId: o.id,
            orderCode: o.code,
            isCurrent: o.id === order.id,
            petName: o.pet?.name ?? null,
            species: o.pet?.species ?? null,
            summary: [o.room ? roomTitle(o.room, o.roomUnit?.name, locale) : null, ...o.items.map((i) => orderItemDisplayName(i.name, locale))]
              .filter(Boolean)
              .join(" · "),
            when: o.appointmentAt
              ? formatDateTime(o.appointmentAt, locale)
              : o.checkInAt
                ? `${formatDateTime(o.checkInAt, locale)}${o.checkOutAt ? ` – ${formatDateTime(o.checkOutAt, locale)}` : ""}`
                : "-",
            total: o.total,
            dueNow: amountDueNow(o),
            cancelled: o.status === "CANCELLED",
            status: o.status,
          })),
        };
      })()
    : null;
  // ผลตรวจยาเห็บหมัดที่ระบบสรุปไว้ตอนลูกค้าจอง (ประวัติเรียงใหม่สุดก่อน จึงเจอรายการล่าสุดก่อน)
  const fleaCheck = order.activityLogs.map((l) => parseFleaCheckLog(l.action)).find((c) => c !== null) ?? null;
  const fleaStaffChecked = order.activityLogs.some((l) => l.action === FLEA_STAFF_CHECKED_LOG);
  // ส่วน "ยาเห็บหมัด" แสดงเมื่อมีอะไรให้โชว์จริง: บล็อกสถานะยา (มีข้อมูลยา หรือรอเช็คคิวของงานคิว) และ/หรือผลตรวจตอนจอง
  const fleaAlwaysShow = order.status === "PENDING_APPROVAL" && !order.roomId;
  const fleaStatusShown =
    !!order.pet && (!!(order.pet.lastFleaTickAt || order.pet.fleaTickMedicine || order.pet.fleaTickProduct) || fleaAlwaysShow);
  const showFleaSection = fleaStatusShown || !!fleaCheck;
  const ownerPetPaired = !showFleaSection;
  // ตราไอคอนยืนยันที่หัวข้อ "ยาเห็บหมัด" — ขึ้นเมื่อสถานะยาของสัตว์ตัวนี้ครอบคลุมถึงวันบริการ (ข้อความเดียวกับป้าย "ผ่านการตรวจสอบ")
  const fleaPassed =
    !!order.pet &&
    computeFleaTickStatus({
      givenAt: order.pet.lastFleaTickAt,
      product: order.pet.fleaTickProduct,
      petSpecies: order.pet.species,
      serviceDate: toThaiDateStr(order.appointmentAt ?? order.checkInAt ?? new Date()),
    }).kind === "COVERED";
  // เวลาเช็คอิน/เช็คเอาท์จริงที่พนักงานลงไว้ตอนกดปุ่ม (ออเดอร์ห้องพัก)
  const actualCheckInAt = latestActualStay(order.activityLogs, "IN");
  const actualCheckOutAt = latestActualStay(order.activityLogs, "OUT");
  // ห้องกล้องที่เช็คเอ้าท์แล้วแต่ยังไม่ได้ยืนยันว่ายกเลิกแชร์กล้อง — เงื่อนไขเดียวกับการ์ดแจ้งเตือนหน้าแรก
  const cameraPending =
    order.cctvRequested &&
    order.status === "COMPLETED" &&
    actualCheckOutAt !== null &&
    !order.activityLogs.some((l) => l.action === CAMERA_REMOVED_LOG);
  const backHref = order.roomId
    ? "/boarding"
    : order.queueType === "OTHER" || order.queueType === "PET_TAXI"
      ? "/orders/other"
        : "/orders/bath";

  // ---------- ข้อมูลใบงานสำหรับปุ่ม "Export เป็นภาพ" (จัดรูปแบบเป็นข้อความตั้งแต่ฝั่งเซิร์ฟเวอร์) ----------
  const exportStatusLabel = (() => {
    switch (badgeInfo.kind) {
      case "SHOP_PAID":
        return t.orders.shopPaidBadge;
      case "SLIP_SUBMITTED":
        return t.orders.slipPendingReviewBadge;
      case "BATHING_IN_PROGRESS":
        return t.orders.bathingInProgressBadge;
      case "GROOMER_FINISHED":
        return t.orders.myWorkDoneBadge;
      case "AWAITING_PAYMENT":
        return t.orders.workDoneBadge + " · " + t.orders.awaitingPaymentTag;
      default:
        return badgeInfo.status === "PENDING_APPROVAL"
          ? t.orders.pendingReview
          : t.labels.orderStatus[badgeInfo.status];
    }
  })();
  const exportBooking: OrderExportData["booking"] = [];
  if (order.appointmentAt) {
    exportBooking.push({
      label: locale === "en" ? "Queue" : "คิว",
      value:
        new Intl.DateTimeFormat(intlLocale, {
          dateStyle: "long",
          timeStyle: "short",
          timeZone: "Asia/Bangkok",
        }).format(order.appointmentAt) + (locale === "en" ? "" : " น."),
    });
  }
  if (order.room && order.checkInAt && order.checkOutAt) {
    exportBooking.push({
      label: locale === "en" ? "Room" : "ห้องพัก",
      value:
        roomTitle(order.room, order.roomUnit?.name, locale) +
        (order.nights > 0 ? " · " + t.orders.nightsLabel(order.nights) : ""),
    });
    exportBooking.push({ label: t.orders.checkIn, value: formatDateTime(order.checkInAt, locale) });
    exportBooking.push({ label: t.orders.checkOut, value: formatDateTime(order.checkOutAt, locale) });
    if (order.nannyType !== "NONE") {
      exportBooking.push({
        label: locale === "en" ? "Nanny" : "พี่เลี้ยง",
        value: order.nannyType === "VIP" ? t.orders.nannyVipBadge : t.orders.nannyBadge,
      });
    }
    if (order.cctvRequested) exportBooking.push({ label: locale === "en" ? "CCTV" : "กล้องวงจรปิด", value: t.orders.cctvBadge });
    exportBooking.push({
      label: locale === "en" ? "Vaccine" : "วัคซีน",
      value: order.vaccineComplete ? t.orders.vaccineComplete : t.orders.vaccineIncomplete,
    });
  }
  const exportPet: NonNullable<OrderExportData["pet"]> | null = order.pet
    ? (() => {
        const pet = order.pet;
        const rows: NonNullable<OrderExportData["pet"]> = [
          {
            label: locale === "en" ? "Name" : "ชื่อ",
            value: [pet.name, speciesWithBreed(t.labels.species[pet.species], pet.breed, locale)].join(" · "),
          },
        ];
        if (pet.gender !== "UNKNOWN") rows.push({ label: locale === "en" ? "Gender" : "เพศ", value: t.labels.gender[pet.gender] });
        if (pet.weightKg) rows.push({ label: t.orders.petWeightLabel, value: t.orders.petWeightValue(pet.weightKg) });
        const allergies = allergyText(pet.allergies);
        if (allergies) rows.push({ label: locale === "en" ? "Allergies / Health" : "อาการแพ้/สุขภาพ", value: allergies, alert: true });
        const cautions = allergyText(pet.groomingCautions);
        if (cautions) rows.push({ label: t.liffBook.cautions, value: cautions, alert: true });
        if (pet.hasChronicDisease) {
          rows.push({ label: t.liffBook.disease, value: pet.chronicDiseaseNote || t.liffBook.diseaseYes, alert: true });
        }
        const meaningful = (v: string | null | undefined) => {
          const x = v?.trim();
          return x && !["-", "--"].includes(x) ? x : null;
        };
        const aggressive = meaningful(pet.aggressiveNotes);
        if (aggressive) rows.push({ label: locale === "en" ? "Aggression" : "ความก้าวร้าว", value: aggressive, alert: true });
        const medication = meaningful(pet.medicationNote);
        if (medication) rows.push({ label: locale === "en" ? "Medication" : "การให้ยา", value: medication, alert: true });
        const food = meaningful(pet.foodNote);
        if (food) rows.push({ label: locale === "en" ? "Feeding" : "การให้อาหาร", value: food });
        const personality = meaningful(pet.personality);
        if (personality) rows.push({ label: locale === "en" ? "Personality" : "นิสัย", value: personality });
        const petNote = meaningful(pet.note);
        if (petNote) rows.push({ label: locale === "en" ? "Pet notes" : "หมายเหตุสัตว์เลี้ยง", value: petNote });
        return rows;
      })()
    : null;
  const exportFlea: OrderExportData["flea"] = (() => {
    if (!order.pet || !showFleaSection) return null;
    const pet = order.pet;
    const rows: NonNullable<OrderExportData["flea"]> = [];
    const hasData = !!(pet.lastFleaTickAt || pet.fleaTickMedicine || pet.fleaTickProduct);
    if (hasData || fleaAlwaysShow) {
      const st = computeFleaTickStatus({
        givenAt: pet.lastFleaTickAt,
        product: pet.fleaTickProduct,
        petSpecies: pet.species,
        serviceDate: toThaiDateStr(order.appointmentAt ?? order.checkInAt ?? new Date()),
      });
      rows.push({ label: locale === "en" ? "Status" : "สถานะ", value: t.fleaTick.status[st.kind], alert: st.kind !== "COVERED" });
      if (hasData) {
        rows.push({ label: t.fleaTick.medicineLabel, value: pet.fleaTickProduct?.name ?? pet.fleaTickMedicine ?? "-" });
        if (pet.lastFleaTickAt) rows.push({ label: t.fleaTick.lastGivenLabel, value: formatDate(pet.lastFleaTickAt, locale) });
      }
      if (st.nextDueDate) {
        rows.push({ label: t.fleaTick.nextDueLabel, value: formatDate(thaiDayRange(st.nextDueDate).start, locale) });
      }
      if (hasData && pet.fleaTickSource === "STAFF_CHECKED") {
        rows.push({ label: locale === "en" ? "Source" : "แหล่งข้อมูล", value: t.fleaTick.source.STAFF_CHECKED });
      }
      if (pet.fleaTickProduct?.bathNote) rows.push({ label: locale === "en" ? "Restrictions" : "ข้อจำกัด", value: pet.fleaTickProduct.bathNote, alert: true });
    }
    if (fleaCheck) {
      rows.push({
        label: locale === "en" ? "Check at booking" : "ผลตรวจตอนจอง",
        value:
          t.fleaTick.check.level[fleaCheck.level] +
          (fleaCheck.text ? " — " + fleaCheckDisplayText(fleaCheck.text, locale) : "") +
          (fleaStaffChecked ? " (" + t.fleaTick.check.checked + ")" : ""),
        alert: fleaCheck.level !== "GREEN",
      });
    }
    return rows.length > 0 ? rows : null;
  })();
  const exportAdjustments: OrderExportData["adjustments"] = [];
  if (order.discount > 0) {
    exportAdjustments.push({ label: locale === "en" ? "Discount" : "ส่วนลด", value: "-" + formatBaht(order.discount) });
  }
  if (order.holidaySurcharge > 0) {
    exportAdjustments.push({
      label: t.orders.holidaySurchargeLabel(order.holidayLabel ?? ""),
      value: "+" + formatBaht(order.holidaySurcharge),
      alert: true,
    });
  }
  const exportGrand = order.total + extraChargesTotal;
  const exportRemaining = Math.max(0, exportGrand - verifiedSum);
  const exportPayment: OrderExportData["payment"] = [];
  // มัดจำที่ชำระและยืนยันแล้วครบพอดี → รวมเป็นบรรทัดเดียว "มัดจำ (ชำระแล้ว)" ไม่ต้องมีบรรทัด "ชำระแล้ว" ซ้ำ
  // ถ้ายอดที่ยืนยันแล้วไม่เท่ามัดจำ (ไม่มีมัดจำ / จ่ายเกิน / ยังจ่ายไม่ครบ) ยังต้องแสดงบรรทัดยอดชำระเดิมไว้
  const depositSettled = order.depositAmount > 0 && verifiedSum === order.depositAmount;
  if (order.depositAmount > 0) {
    const depositLabel = locale === "en" ? "Deposit" : "มัดจำ";
    const paidSuffix = locale === "en" ? " (paid)" : " (ชำระแล้ว)";
    exportPayment.push({
      label: depositLabel + (depositSettled ? paidSuffix : ""),
      value: formatBaht(order.depositAmount),
    });
  }
  if (order.payments.length > 0 || verifiedSum > 0) {
    if (!depositSettled) {
      exportPayment.push({ label: locale === "en" ? "Paid (verified)" : "ชำระแล้ว (ยืนยันแล้ว)", value: formatBaht(verifiedSum) });
    }
    exportPayment.push({ label: locale === "en" ? "Remaining" : "คงเหลือ", value: formatBaht(exportRemaining) });
  }
  const exportData: OrderExportData = {
    code: order.code,
    createdAt: formatDateTime(order.createdAt, locale),
    statusLabel: exportStatusLabel,
    booking: exportBooking,
    owner: isShopOrder
      ? null
      : [
          { label: t.orders.ownerName, value: order.customer?.name ?? "-" },
          { label: t.orders.ownerPhone, value: order.customer?.phone ?? "-" },
        ],
    pet: isShopOrder ? null : exportPet,
    flea: isShopOrder ? null : exportFlea,
    styleNote: order.groomingStyleNote?.trim() || null,
    items: [
      ...order.items.map((it) => ({
        name: orderItemDisplayName(it.name, locale),
        quantity: it.quantity,
        price: formatBaht(it.unitPrice),
        subtotal: formatBaht(it.subtotal),
      })),
      ...order.extraCharges.map((c) => ({
        name: c.description + " (" + t.orders.extraCharges.title + ")",
        quantity: 1,
        price: formatBaht(c.amount),
        subtotal: formatBaht(c.amount),
      })),
    ],
    adjustments: exportAdjustments,
    grandTotal: formatBaht(exportGrand),
    payment: exportPayment,
    note: order.note?.trim() || null,
    locale,
  };

  return (
    <div className="mx-auto max-w-5xl">
      {/* ข้อความ/ป้ายสาขา แสดงเฉพาะตอนเปิดระบบหลายสาขา */}
      {MULTI_BRANCH_ENABLED && !canMutateOrder && (
        <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
          {t.branch.viewOnlyOtherBranch}
        </div>
      )}
      {MULTI_BRANCH_ENABLED && (
        <div className="mb-3">
          <BranchBadge label={branchDisplayName(order.branch, locale)} />
        </div>
      )}
      <PageHeader
        title={order.code}
        description={t.orders.detailCreatedAt(formatDateTime(order.createdAt, locale))}
        action={
          <>
            <Button render={<Link href={backHref} />} nativeButton={false} variant="outline" className="rounded-full border-pink-100 bg-white shadow-xs hover:bg-pink-50 dark:border-pink-900/50 dark:bg-card">
              <ArrowLeft /> {t.common.back}
            </Button>
            {/* หน้าแก้ไขออเดอร์เป็นฟอร์มลูกค้า+สัตว์เลี้ยง บิลร้านอาหารไม่มีข้อมูลพวกนี้ จึงไม่มีปุ่ม */}
            {!isShopOrder &&
              canMutateOrder &&
              (order.status === "PENDING_PAYMENT" || order.status === "PENDING_APPROVAL") &&
              !isGroomer && (
              <Button
                render={<Link href={`/orders/${order.id}/edit`} />}
                nativeButton={false}
                variant="outline"
                className="rounded-full border-pink-100 bg-white shadow-xs hover:bg-pink-50 dark:border-pink-900/50 dark:bg-card"
              >
                <Pencil /> {t.orders.editOrder}
              </Button>
            )}
            {["PAID", "IN_PROGRESS", "COMPLETED"].includes(order.status) && (
              <Button
                render={<Link href={`/print/orders/${order.id}`} target="_blank" />}
                nativeButton={false}
                variant="outline"
                className="rounded-full border-pink-100 bg-white shadow-xs hover:bg-pink-50 dark:border-pink-900/50 dark:bg-card"
              >
                <PrintIcon className="h-4 w-4" /> {t.orders.printDocument}
              </Button>
            )}
            {/* ดาวน์โหลดใบงานเป็นภาพ PNG พื้นขาว สำหรับส่งให้ทีมพิมพ์แนบไปกับงาน */}
            <OrderExportImageButton data={exportData} />
          </>
        }
      />

      {/* แท็บเล็ต (768–1279px): รายละเอียดซ้าย การชำระเงินขวาความกว้างคงที่ · จอคอมแบ่ง 2:1 เหมือนเดิม */}
      <div className={cn("grid gap-6 md:gap-5 xl:gap-6", !isGroomer && "md:grid-cols-[minmax(0,1fr)_17.5rem] xl:grid-cols-3")}>
        <div className={cn("min-w-0 space-y-6 md:space-y-5 xl:space-y-6", !isGroomer && "xl:col-span-2")}>
          {requestView && <BookingRequestPanel request={requestView} canManage={!isGroomer && canMutateOrder} />}
          <Card className="rounded-3xl border-pink-100 dark:border-pink-900/40">
            <CardHeader>
              {/* ชื่อ + ป้ายสถานะอยู่ซ้าย ปุ่มดำเนินการชิดขวาในแถวเดียวกัน · จอแคบ: ปุ่มลงมาอยู่ใต้ชื่อ ชิดซ้าย */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="whitespace-nowrap text-base">{t.orders.orderDetails}</CardTitle>
                  <OrderStatusBadges info={badgeInfo} t={t} />
                </div>
                {canMutateOrder && <OrderStatusControl
                  isShopOrder={isShopOrder}
                  orderId={order.id}
                  status={order.status}
                  role={user.role}
                  orderKind={orderKind}
                  isFullyPaid={isFullyPaid}
                  roomLabel={order.room ? roomSentenceLabel(order.room.name, order.roomUnit?.name, locale) : null}
                  petNames={[order.pet?.name, ...extraPetIds.map((id) => extraPets.find((x) => x.id === id)?.name)]
                    .filter(Boolean)
                    .join(", ")}
                  iHaveStartedNotFinished={iHaveStartedNotFinished}
                  badgeInfo={badgeInfo}
                  beforeServiceDay={isBeforeServiceDay(order)}
                  bookedStay={
                    order.checkInAt && order.checkOutAt
                      ? { checkInAt: order.checkInAt.toISOString(), checkOutAt: order.checkOutAt.toISOString() }
                      : null
                  }
                />}
              </div>
              {orderKind === "BATH" && activeWorkers.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {t.orders.activeWorkersLabel}:{" "}
                  <span className="font-medium text-foreground">{activeWorkers.join(", ")}</span>
                </p>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              {order.appointmentAt && (
                <div className="flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-sm font-medium text-primary">
                  <CalendarClock className="h-4 w-4" />
                  {t.orders.queueLabel(
                    new Intl.DateTimeFormat(intlLocale, {
                      dateStyle: "long",
                      timeStyle: "short",
                      timeZone: "Asia/Bangkok",
                    }).format(order.appointmentAt)
                  )}
                </div>
              )}

              {order.room && order.checkInAt && order.checkOutAt && (
                <div className="space-y-2 rounded-2xl border border-pink-100 bg-[#FFF8FB] p-3 text-sm dark:border-pink-900/40 dark:bg-pink-950/20">
                  <div className="flex items-center gap-2 font-medium">
                    <BedDouble className="h-4 w-4 text-[#E93E8A]" />
                    {roomTitle(order.room, order.roomUnit?.name, locale)}
                    {order.nights > 0 && ` · ${t.orders.nightsLabel(order.nights)}`}
                  </div>
                  <div className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                    <div>
                      {t.orders.checkIn}:{" "}
                      {new Intl.DateTimeFormat(intlLocale, {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: "Asia/Bangkok",
                      }).format(order.checkInAt)}
                    </div>
                    <div>
                      {t.orders.checkOut}:{" "}
                      {new Intl.DateTimeFormat(intlLocale, {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: "Asia/Bangkok",
                      }).format(order.checkOutAt)}
                    </div>
                    {(actualCheckInAt || actualCheckOutAt) && (
                      <>
                        <div>
                          {t.orders.actualCheckIn}:{" "}
                          <span className="font-semibold text-foreground">
                            {actualCheckInAt ? formatDateTime(actualCheckInAt, locale) : "-"}
                          </span>
                        </div>
                        <div>
                          {t.orders.actualCheckOut}:{" "}
                          <span className="font-semibold text-foreground">
                            {actualCheckOutAt ? formatDateTime(actualCheckOutAt, locale) : "-"}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1 text-xs">
                    {order.nannyType !== "NONE" && (
                      <Badge variant="secondary" className="gap-1">
                        <UserCheck className="h-3 w-3" />
                        {order.nannyType === "VIP" ? t.orders.nannyVipBadge : t.orders.nannyBadge}
                      </Badge>
                    )}
                    {order.cctvRequested && (
                      <Badge variant="secondary" className="gap-1">
                        <Video className="h-3 w-3" /> {t.orders.cctvBadge}
                      </Badge>
                    )}
                    <Badge variant={order.vaccineComplete ? "secondary" : "outline"} className="gap-1">
                      <Syringe className="h-3 w-3" />
                      {order.vaccineComplete ? t.orders.vaccineComplete : t.orders.vaccineIncomplete}
                    </Badge>
                    {order.depositAmount > 0 && (
                      <Badge variant="outline">{t.orders.depositBadge(formatBaht(order.depositAmount))}</Badge>
                    )}
                  </div>
                  {cameraPending && canMutateOrder && !isGroomer && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs dark:bg-rose-950/40">
                      <span className="flex items-center gap-1.5 font-medium text-rose-700 dark:text-rose-300">
                        <VideoOff className="h-4 w-4 shrink-0" />
                        {t.notifications.cameraLabel}
                      </span>
                      <CameraRemovedButton orderId={order.id} className="h-8 rounded-full" />
                    </div>
                  )}
                </div>
              )}
              {/* บิลร้านอาหารเป็น walk-in ไม่ผูกลูกค้า/สัตว์เลี้ยง จึงไม่ต้องมีบล็อกนี้ */}
              {!isShopOrder && (
                // แท็บเล็ต: เจ้าของกับสัตว์เลี้ยงอยู่คู่กัน — ยกเว้นมีเรื่องยาเห็บหมัด ซึ่งต้องใช้เต็มความกว้าง
                <div className={cn("space-y-4", ownerPetPaired && "md:grid md:grid-cols-2 md:gap-4 md:space-y-0 xl:block xl:space-y-4")}>
                  <DetailSection title={t.orders.owner} icon={UserRound}>
                    <dl
                      className={cn(
                        "grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2",
                        ownerPetPaired && "md:grid-cols-1 xl:grid-cols-2"
                      )}
                    >
                      <div>
                        <dt className="text-xs font-light text-foreground/80">{t.orders.ownerName}</dt>
                        <dd className="mt-0.5 font-semibold">{order.customer?.name ?? "-"}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-light text-foreground/80">{t.orders.ownerPhone}</dt>
                        <dd className="mt-0.5 font-semibold">{order.customer?.phone ?? "-"}</dd>
                      </div>
                    </dl>
                    {/* ปิดปุ่ม "ดูข้อมูลลูกค้า" ไว้ก่อน — เปิดกลับได้โดยเอาคอมเมนต์ออกพร้อม import ด้านบน
                    {order.customer && (
                      <div className="mt-3">
                        <CustomerPreviewButton customerId={order.customer.id} highlightPetId={order.pet?.id ?? null} />
                      </div>
                    )} */}
                  </DetailSection>

                  {/* สัตว์เลี้ยง + ยาเห็บหมัดอยู่ส่วนเดียวกัน: ซ้ายข้อมูลสัตว์ ขวาเรื่องยาเห็บหมัด (จอแคบเรียงต่อกัน) */}
                  <DetailSection title={t.orders.pet} icon={PawPrint}>
                    {order.pet ? (
                      <div className={cn("grid gap-4", showFleaSection && "xl:grid-cols-2")}>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                            <SpeciesIcon species={order.pet.species} className="h-4 w-4" /> {order.pet.name}
                            {allergyText(order.pet.allergies) && (
                              <span className="text-xs font-normal text-rose-600">({allergyText(order.pet.allergies)})</span>
                            )}
                          </div>
                          {extraPets.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                              <span className="text-xs font-light text-foreground/80">
                                {locale === "en" ? "Sharing room with" : "พักห้องเดียวกันกับ"}
                              </span>
                              {extraPetIds.map((id) => {
                                const ep = extraPets.find((x) => x.id === id);
                                return ep ? (
                                  <span key={id} className="flex items-center gap-1.5 font-medium">
                                    <SpeciesIcon species={ep.species} className="h-4 w-4" /> {ep.name}
                                  </span>
                                ) : null;
                              })}
                            </div>
                          )}
                          {/* ข้อมูลที่ลูกค้ากรอกจากหน้าจอง LINE — น้ำหนัก / ข้อควรระวังระหว่างกรูมมิ่ง / โรคประจำตัว */}
                          <dl className="mt-2 space-y-1 text-xs">
                            {order.pet.weightKg ? (
                              <div>
                                <dt className="inline font-light text-foreground/80">{t.orders.petWeightLabel}</dt>{" "}
                                <dd className="inline font-semibold">{t.orders.petWeightValue(order.pet.weightKg)}</dd>
                              </div>
                            ) : null}
                            {allergyText(order.pet.groomingCautions) && (
                              <div>
                                <dt className="inline font-light text-foreground/80">{t.liffBook.cautions}</dt>{" "}
                                <dd className="inline font-semibold">{allergyText(order.pet.groomingCautions)}</dd>
                              </div>
                            )}
                            {order.pet.hasChronicDisease && (
                              <div>
                                <dt className="inline font-light text-foreground/80">{t.liffBook.disease}</dt>{" "}
                                <dd className="inline font-semibold">{order.pet.chronicDiseaseNote || t.liffBook.diseaseYes}</dd>
                              </div>
                            )}
                          </dl>
                        </div>

                        {showFleaSection && (
                          <div className="space-y-2 border-t pt-4 xl:border-l xl:border-t-0 xl:pl-4 xl:pt-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                                <Bug className="h-3.5 w-3.5" />
                              </span>
                              <h4 className="text-sm font-semibold">{t.fleaTick.title}</h4>
                              {fleaPassed && <SealLabel>{t.liffBook.fleaPassed}</SealLabel>}
                            </div>
                            <FleaTickStatusBlock
                              className="mt-0"
                              t={t}
                              locale={locale}
                              pet={order.pet}
                              serviceDate={toThaiDateStr(order.appointmentAt ?? order.checkInAt ?? new Date())}
                              alwaysShow={fleaAlwaysShow}
                            />
                            {fleaCheck && (
                              <FleaCheckPanel
                                className="mt-0"
                                orderId={order.id}
                                level={fleaCheck.level}
                                text={fleaCheckDisplayText(fleaCheck.text, locale)}
                                evidence={fleaCheck.level === "GREEN" ? [] : (order.pet.fleaTickEvidenceUrls ?? [])}
                                checked={fleaStaffChecked}
                                canAct={!isGroomer && order.status !== "CANCELLED" && fleaCheck.level !== "GREEN"}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-sm">-</div>
                    )}
                  </DetailSection>
                </div>
              )}

              {/* ทรงที่ลูกค้าต้องการ (จองอาบน้ำผ่าน LINE) — ข้อความ + ภาพตัวอย่างที่แนบมา */}
              {(order.groomingStyleNote || order.groomingStyleImages.length > 0) && (
                <DetailSection title={t.liffBook.styleTitle} icon={Scissors} className="space-y-2">
                  {order.groomingStyleNote && <p className="whitespace-pre-wrap text-sm">{order.groomingStyleNote}</p>}
                  {order.groomingStyleImages.length > 0 && (
                    <StyleImagesViewer images={order.groomingStyleImages} title={t.liffBook.styleImages} />
                  )}
                </DetailSection>
              )}

              <DetailSection title={t.orders.columnItem} icon={ReceiptText}>
              <div className="overflow-hidden rounded-xl border border-pink-100 bg-card dark:border-pink-900/40">
                <table className="w-full text-sm">
                  <thead className="bg-[#FFF0F6] text-gray-700 dark:bg-pink-950/30 dark:text-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">{t.orders.columnItem}</th>
                      <th className="px-3 py-2 text-center font-medium">{t.orders.columnQty}</th>
                      <th className="px-3 py-2 text-right font-medium">{t.orders.columnPrice}</th>
                      <th className="px-3 py-2 text-right font-medium">{t.orders.columnSubtotal}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    <OrderItemsRows items={order.items} canEdit={canEditItems} />
                    {order.extraCharges.map((c) => (
                      <tr key={c.id} className="text-red-600">
                        <td className="px-3 py-2">
                          {c.description} ({t.orders.extraCharges.title})
                        </td>
                        <td className="px-3 py-2 text-center">1</td>
                        <td className="px-3 py-2 text-right">{formatBaht(c.amount)}</td>
                        <td className="px-3 py-2 text-right font-medium">
                          {formatBaht(c.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-pink-100 bg-[#FFF0F6] dark:border-pink-900/40 dark:bg-pink-950/30">
                    {order.holidaySurcharge > 0 && (
                      <tr>
                        <td colSpan={3} className="px-3 py-2 text-right font-semibold text-red-600">
                          {t.orders.holidaySurchargeLabel(order.holidayLabel ?? "")}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-red-600">
                          +{formatBaht(order.holidaySurcharge)}
                        </td>
                      </tr>
                    )}
                    <tr>
                      <td colSpan={3} className="px-3 py-2.5 text-right font-bold">
                        {t.orders.grandTotal}
                      </td>
                      <td className="px-3 py-2.5 text-right text-base font-extrabold text-[#E93E8A]">
                        {formatBaht(order.total + extraChargesTotal)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              </DetailSection>

              {order.note && (
                <div className="rounded-lg bg-muted/40 p-3 text-sm">
                  <span className="text-muted-foreground">{t.orders.noteLabel}</span>
                  {order.note}
                </div>
              )}
            </CardContent>
          </Card>

          {/* เพิ่มบริการเข้าออเดอร์ใช้กับงานบริการเท่านั้น บิลร้านอาหารเพิ่มของผ่านหน้าเมนู */}
          {canMutateOrder && !isShopOrder && (isGroomer || canEditItems) && order.status !== "CANCELLED" && (
            <Card className="rounded-3xl border-pink-100 dark:border-pink-900/40">
              <CardHeader>
                <CardTitle className="text-base">{t.orders.addItem.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <AddOrderItemForm
                  orderId={order.id}
                  services={services.filter(
                    (s) => !order.items.some((it) => it.refId === s.id)
                  )}
                />
              </CardContent>
            </Card>
          )}

          {/* ค่าเสียหายเพิ่มเติมใช้กับงานบริการ/ห้องพักเท่านั้น */}
          {canMutateOrder && !isShopOrder && (
          <OrderExtraCharges
            orderId={order.id}
            charges={order.extraCharges.map((c) => ({
              id: c.id,
              amount: c.amount,
              description: c.description,
              createdAt: c.createdAt.toISOString(),
              createdByName: c.createdBy?.name ?? null,
            }))}
            canEdit={canEditItems}
          />
          )}

          {order.activityLogs.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t.orders.activityLog.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {order.activityLogs.map((log) => {
                  const displayAction = orderLogDisplayText(log.action, locale);
                  const parenIndex = displayAction.lastIndexOf(" (");
                  const title = parenIndex >= 0 ? displayAction.slice(0, parenIndex) : displayAction;
                  const amountText = parenIndex >= 0 ? displayAction.slice(parenIndex) : "";
                  const titleColor = log.action.startsWith("เพิ่ม")
                    ? "text-emerald-600 dark:text-emerald-400"
                    : log.action.startsWith("ลบ")
                      ? "text-red-600 dark:text-red-400"
                      : log.action.startsWith("แก้ไข")
                        ? "text-amber-600 dark:text-amber-400"
                        : "";
                  return (
                    <div key={log.id} className="flex items-center justify-between text-sm">
                      <span>
                        <span className={titleColor}>{title}</span>
                        {amountText}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {log.createdBy?.name ?? "-"} · {formatDateTime(log.createdAt, locale)}
                      </span>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}
        </div>

        {!isGroomer && canMutateOrder && (
          <div className="min-w-0">
            {order.payments.length > 0 ? (
              <PaymentPanel
                orderId={order.id}
                orderStatus={order.status}
                orderTotal={order.total}
                extraChargesTotal={extraChargesTotal}
                isQueueBooking={Boolean(order.appointmentAt) && order.queueType !== "OTHER" && order.queueType !== "PET_TAXI"}
                isOnlineBooking={order.createdVia === "LIFF"}
                customerLineLinked={Boolean(order.customer?.lineUserId)}
                payments={order.payments.map((p) => ({
                  id: p.id,
                  purpose: p.purpose,
                  amount: p.amount,
                  status: p.status,
                  qrPayload: p.qrPayload,
                  expiresAt: p.expiresAt?.toISOString() ?? null,
                  slipUrl: p.slipUrl,
                  rejectReason: p.rejectReason,
                  bankAccount: p.bankAccount
                    ? {
                        bankName: p.bankAccount.bankName,
                        accountName: p.bankAccount.accountName,
                        accountNumber: p.bankAccount.accountNumber,
                      }
                    : null,
                }))}
              />
            ) : (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  <PawPrint className="mx-auto mb-2 h-8 w-8 opacity-40" />
                  {t.orders.noPaymentData}
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
