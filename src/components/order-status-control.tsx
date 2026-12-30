"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, PlayCircle, CheckCircle2, Ban, CalendarCheck, LogIn, Save } from "lucide-react";
import {
  updateOrderStatus,
  markGroomerFinished,
  approveOrderQueue,
  rejectOrderQueue,
} from "@/app/actions/orders";
import type { OrderStatus, Role } from "@/generated/prisma/enums";
import { canStartOrder, canCheckoutOrder, type OrderKind, type StatusBadgeInfo } from "@/lib/order-kind";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThaiDatePicker } from "@/components/thai-date-picker";
import { Textarea } from "@/components/ui/textarea";
import { notifyStaffAlertsChanged } from "@/lib/staff-alerts-signal";
import { useI18n } from "@/components/i18n-provider";
import { formatDateTime } from "@/lib/format";
import { toThaiDateStr, toThaiTimeStr } from "@/lib/slots";

export function OrderStatusControl({
  orderId,
  status,
  role,
  orderKind,
  isFullyPaid,
  roomLabel,
  petNames,
  iHaveStartedNotFinished,
  badgeInfo,
  beforeServiceDay = false,
  isShopOrder = false,
  bookedStay = null,
}: {
  orderId: string;
  status: OrderStatus;
  role: Role;
  orderKind: OrderKind;
  isFullyPaid: boolean;
  roomLabel: string | null;
  /** ชื่อสัตว์ที่พักในห้อง — ใช้ในข้อความเตือนยกเลิกแชร์กล้อง */
  petNames: string;
  iHaveStartedNotFinished: boolean;
  badgeInfo: StatusBadgeInfo;
  /** ยังไม่ถึงวันคิว/วันเช็คอิน — ทุกตำแหน่งกดเริ่ม/เสร็จสิ้นไม่ได้ (ยกเลิกยังกดได้) */
  beforeServiceDay?: boolean;
  /** บิลร้านอาหารไม่มีขั้นตอนดำเนินการ/เช็คเอ้าท์ — เหลือแค่ยกเลิกบิล */
  isShopOrder?: boolean;
  /** ออเดอร์ห้องพัก: เวลาที่จองไว้ (ISO) — แสดงในกล่องลงเวลาเช็คอิน/เช็คเอาท์จริง */
  bookedStay?: { checkInAt: string; checkOutAt: string } | null;
  /** ออเดอร์ที่อยู่ในคำขอจอง — อนุมัติ/แจ้งคิวไม่ว่างทำที่กล่องคำขอจองทั้งคำขอ ไม่ใช่ทีละใบ */
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [cctvOpen, setCctvOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  // กล่องลงวัน-เวลาเช็คอิน/เช็คเอาท์จริง (เฉพาะห้องพัก) — ค่าตั้งต้นคือเวลาตอนกดปุ่ม
  const [stayOpen, setStayOpen] = useState(false);
  const [stayTarget, setStayTarget] = useState<"IN_PROGRESS" | "COMPLETED">("IN_PROGRESS");
  const [stayDate, setStayDate] = useState("");
  const [stayTime, setStayTime] = useState("");

  function openStayDialog(target: "IN_PROGRESS" | "COMPLETED") {
    const now = new Date();
    setStayTarget(target);
    setStayDate(toThaiDateStr(now));
    setStayTime(toThaiTimeStr(now));
    setStayOpen(true);
  }

  function change(next: OrderStatus, at?: { date: string; time: string }) {
    startTransition(async () => {
      const res = await updateOrderStatus(orderId, next, at);
      if (!res.ok) toast.error(res.error);
      else {
        setStayOpen(false);
        toast.success(res.message);
        if (res.cctvReminder) setCctvOpen(true);
        router.refresh();
        notifyStaffAlertsChanged();
      }
    });
  }

  function approveQueue() {
    startTransition(async () => {
      const res = await approveOrderQueue(orderId);
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(res.message);
        router.refresh();
        notifyStaffAlertsChanged();
      }
    });
  }

  function rejectQueue(reason: string) {
    startTransition(async () => {
      const res = await rejectOrderQueue(orderId, reason);
      if (!res.ok) toast.error(res.error);
      else {
        setRejectOpen(false);
        setRejectReason("");
        toast.success(res.message);
        router.refresh();
        notifyStaffAlertsChanged();
      }
    });
  }

  function finishMyWork() {
    startTransition(async () => {
      const res = await markGroomerFinished(orderId);
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(res.message);
        router.refresh();
        notifyStaffAlertsChanged();
      }
    });
  }

  const cctvDialog = (
    // key คงที่ — ย้ายตำแหน่งตอนสถานะเปลี่ยนแล้วกล่องไม่ปิดเปิดใหม่ให้กระพริบ
    <Dialog key="cctv-reminder" open={cctvOpen} onOpenChange={setCctvOpen}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t.orders.cctvReminderTitle}</DialogTitle>
          <DialogDescription className="whitespace-pre-line">
            {t.orders.cctvReminderDescription(petNames, roomLabel ?? "")}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button onClick={() => setCctvOpen(false)}>{t.orders.cctvReminderAck}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  if (status === "COMPLETED" || status === "CANCELLED") {
    // เช็คเอ้าท์เสร็จแล้วปุ่มทั้งหมดหายไป แต่กล่องเตือนลบกล้องต้องค้างไว้จนกว่าพนักงานจะกดรับทราบ
    return <>{cctvDialog}</>;
  }

  // รอเช็คคิว = ยังไม่ผ่านการยืนยัน ห้ามข้ามไปเริ่มงาน/เช็คเอ้าท์ ต้องกดยืนยันคิวก่อนเท่านั้น
  const awaitingApproval = status === "PENDING_APPROVAL";

  const canStart = canStartOrder(orderKind, role);
  const canCheckout = canCheckoutOrder(orderKind, role);

  const isGroomerBath = orderKind === "BATH" && role === "GROOMER";

  // งานอาบน้ำ: ปุ่มเริ่มดำเนินการของ "ช่าง" ยังอยู่แม้สถานะเป็น IN_PROGRESS แล้ว เพื่อให้ช่างคนอื่นกดเพิ่ม log ได้อีก
  // แต่ถ้าช่างคนนี้กดเริ่มไปแล้วและยังไม่ได้กด "ทำรายการเสร็จสิ้น" ปุ่มนี้จะสลับเป็นปุ่มนั้นแทน (ดูด้านล่าง)
  const showStart =
    !awaitingApproval &&
    !isShopOrder &&
    canStart &&
    (isGroomerBath
      ? (status === "PAID" || status === "DEPOSIT_PAID" || status === "IN_PROGRESS") && !iHaveStartedNotFinished
      : status === "PAID" || status === "DEPOSIT_PAID");
  const showFinishMyWork = isGroomerBath && status === "IN_PROGRESS" && iHaveStartedNotFinished;
  const showCheckout = !awaitingApproval && !isShopOrder && canCheckout && status === "IN_PROGRESS";
  // badgeInfo มาจาก getStatusBadgeInfo ตัวเดียวกับที่ตัดสินใจ badge — เลยล็อกให้ปุ่มตรงกับ badge เสมอ
  const hideActionsForFinishedGroomer = badgeInfo.kind === "GROOMER_FINISHED";
  const checkoutBlocked = badgeInfo.kind === "AWAITING_PAYMENT";

  const isBoarding = orderKind === "BOARDING";
  const startBlocked = showStart && isBoarding && !isFullyPaid;
  const isCheckingOut = stayTarget === "COMPLETED";

  return (
    <>
      {!hideActionsForFinishedGroomer && (
        <div className="flex flex-wrap items-start justify-start gap-2 md:ml-auto md:justify-end">
          {/* ลูกค้าจองเองผ่าน LINE — ต้องกดยืนยันคิวก่อน ลูกค้าถึงจะเข้าหน้าชำระเงินได้ */}
          {awaitingApproval && role !== "GROOMER" && (
            <>
              <Button
                variant="outline"
                onClick={() => setRejectOpen(true)}
                disabled={isPending}
              >
                <Ban /> {t.orders.rejectQueue}
              </Button>
              <ConfirmButton
                title={t.orders.confirmApproveQueueTitle}
                confirmLabel={t.orders.approveQueue}
                onConfirm={approveQueue}
                disabled={isPending}
              >
                {isPending ? <Loader2 className="animate-spin" /> : <CalendarCheck />}
                {t.orders.approveQueue}
              </ConfirmButton>
            </>
          )}
          {showStart && (
            <div>
              <Button
                onClick={() => (isBoarding ? openStayDialog("IN_PROGRESS") : change("IN_PROGRESS"))}
                disabled={isPending || startBlocked || beforeServiceDay}
              >
                {isPending ? <Loader2 className="animate-spin" /> : isBoarding ? <LogIn /> : <PlayCircle />}
                {isBoarding ? t.orders.boardingCheckIn : t.orders.startWork}
              </Button>
              {startBlocked && (
                <p className="mt-1 text-xs text-muted-foreground">{t.orders.startBlockedNotFullyPaid}</p>
              )}
            </div>
          )}
          {showFinishMyWork && (
            <Button
              className="bg-sky-600 hover:bg-sky-700"
              onClick={finishMyWork}
              disabled={isPending || beforeServiceDay}
            >
              {isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
              {t.orders.finishMyWork}
            </Button>
          )}
          {showCheckout && isBoarding && (
            <Button
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={() => openStayDialog("COMPLETED")}
              disabled={isPending || checkoutBlocked || beforeServiceDay}
            >
              {isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
              {t.orders.finishWork}
            </Button>
          )}
          {showCheckout && !isBoarding && (
            <ConfirmButton
              className="bg-emerald-600 hover:bg-emerald-700"
              title={t.orders.confirmFinishTitle}
              description={t.orders.confirmFinishDescription}
              confirmLabel={t.orders.finishWork}
              onConfirm={() => change("COMPLETED")}
              disabled={isPending || checkoutBlocked || beforeServiceDay}
            >
              {isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
              {t.orders.finishWork}
            </ConfirmButton>
          )}
          {!awaitingApproval && (
          <ConfirmButton
            variant="outline"
            tone="danger"
            title={t.orders.confirmCancelTitle}
            description={t.orders.confirmCancelDescription}
            confirmLabel={t.common.yes}
            cancelLabel={t.common.no}
            onConfirm={() => change("CANCELLED")}
            disabled={isPending}
          >
            <Ban /> {t.orders.cancelOrder}
          </ConfirmButton>
          )}
        </div>
      )}

      {/* ปฏิเสธคิวต้องบอกเหตุผลเสมอ — ข้อความนี้ไปขึ้นเป็น popup บนหน้าจองของลูกค้าตรงๆ
          ปล่อยว่างไม่ได้ ไม่งั้นลูกค้าได้แค่ "คิวไม่ว่าง" โดยไม่รู้ว่าเพราะอะไร */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.orders.confirmRejectQueueTitle}</DialogTitle>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label className="text-xs">{t.orders.rejectQueueReasonLabel}</Label>
            <Textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)} disabled={isPending}>
              {t.common.cancel}
            </Button>
            <Button
              variant="destructive"
              onClick={() => rejectQueue(rejectReason.trim())}
              disabled={isPending || rejectReason.trim().length === 0}
            >
              {isPending ? <Loader2 className="animate-spin" /> : <Ban />}
              {t.orders.rejectQueue}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={stayOpen} onOpenChange={(open) => !isPending && setStayOpen(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isCheckingOut ? t.orders.finishWork : t.orders.boardingCheckIn}</DialogTitle>
            {bookedStay && (
              <DialogDescription>
                {t.orders.stayBookedAt(
                  formatDateTime(isCheckingOut ? bookedStay.checkOutAt : bookedStay.checkInAt, locale)
                )}
              </DialogDescription>
            )}
          </DialogHeader>
          <form
            id="stay-time-form"
            className="grid grid-cols-2 gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (stayDate && stayTime) change(stayTarget, { date: stayDate, time: stayTime });
            }}
          >
            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs">{t.orders.stayDate}</Label>
              <ThaiDatePicker
                aria-label={t.orders.stayDate}
                className="h-10"
                value={stayDate}
                min={bookedStay ? toThaiDateStr(new Date(bookedStay.checkInAt)) : undefined}
                max={toThaiDateStr(new Date())}
                clearable={false}
                onChange={(v) => v && setStayDate(v)}
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs" htmlFor="stay-time">
                {t.orders.stayTime}
              </Label>
              <Input
                id="stay-time"
                type="time"
                required
                className="h-10"
                value={stayTime}
                onChange={(e) => setStayTime(e.target.value)}
              />
            </div>
          </form>
          {isCheckingOut && <p className="text-xs text-muted-foreground">{t.orders.confirmFinishDescription}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setStayOpen(false)} disabled={isPending}>
              {t.common.cancel}
            </Button>
            <Button type="submit" form="stay-time-form" disabled={isPending || !stayDate || !stayTime}>
              {isPending ? <Loader2 className="animate-spin" /> : <Save />}
              {t.common.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {cctvDialog}
    </>
  );
}
