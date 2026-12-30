"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Loader2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  QrCode,
  CreditCard,
  PawPrint,
  Wallet,
  Image as ImageIcon,
  Smartphone,
  Send,
} from "lucide-react";
import {
  regeneratePayment,
  sendPaymentToLineAction,
  verifyPayment,
  rejectPayment,
  createBalancePayment,
} from "@/app/actions/orders";
import type { PaymentStatus, PaymentPurpose, OrderStatus } from "@/generated/prisma/enums";
import { formatBaht } from "@/lib/format";
import { paymentStatusColor } from "@/lib/labels";
import { parseSlipUrls } from "@/lib/slip-urls";
import { PendingReviewIcon } from "@/components/pending-review-icon";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { notifyStaffAlertsChanged } from "@/lib/staff-alerts-signal";
import { useI18n } from "@/components/i18n-provider";

export type PaymentRow = {
  id: string;
  purpose: PaymentPurpose;
  amount: number;
  status: PaymentStatus;
  qrPayload: string | null;
  expiresAt: string | null;
  slipUrl: string | null;
  rejectReason: string | null;
  bankAccount: { bankName: string; accountName: string; accountNumber: string } | null;
};

type PaymentActionResult = Promise<{ ok: boolean; error?: string; message?: string }>;
/** การทำงานของปุ่มในแผงชำระเงิน — ค่าตั้งต้นคือของออเดอร์ · Pet Taxi ใช้หน้าตาเดียวกันแต่ส่งชุดของตัวเองมา */
export type PaymentPanelActions = {
  regenerate: (paymentId: string) => PaymentActionResult;
  sendToLine: (payment: { id: string; orderId: string }) => PaymentActionResult;
  verify: (paymentId: string) => PaymentActionResult;
  reject: (paymentId: string, reason: string) => PaymentActionResult;
};
const ORDER_PAYMENT_ACTIONS: PaymentPanelActions = {
  regenerate: regeneratePayment,
  sendToLine: ({ orderId }) => sendPaymentToLineAction(orderId),
  verify: verifyPayment,
  reject: rejectPayment,
};

function useCountdown(expiresAt: string | null) {
  const [remaining, setRemaining] = useState<number>(() =>
    expiresAt ? Math.max(0, new Date(expiresAt).getTime() - Date.now()) : 0
  );
  useEffect(() => {
    if (!expiresAt) return;
    const tick = () =>
      setRemaining(Math.max(0, new Date(expiresAt).getTime() - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);
  return remaining;
}

export function PaymentPanel({
  orderId,
  orderStatus,
  orderTotal,
  extraChargesTotal = 0,
  payments,
  isQueueBooking = false,
  isOnlineBooking = false,
  customerLineLinked = false,
}: {
  orderId: string;
  orderStatus: OrderStatus;
  orderTotal: number;
  /** ยอดค่าเสียหายเพิ่มเติมที่ยังไม่รวมอยู่ใน orderTotal — บวกรวมตอนเก็บยอดคงเหลือ */
  extraChargesTotal?: number;
  payments: PaymentRow[];
  isQueueBooking?: boolean;
  /** ลูกค้าจองเองผ่าน LINE — จ่ายเงินในแอปตัวเอง ฝั่งพนักงานไม่ต้องใช้ QR */
  isOnlineBooking?: boolean;
  /** ลูกค้าผูกบัญชี LINE (lineUserId) ไว้ในระบบแล้ว — ส่งยอดไปทางไลน์ได้ */
  customerLineLinked?: boolean;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const amountOwed = orderTotal + extraChargesTotal;
  const verifiedSum = payments
    .filter((p) => p.status === "VERIFIED")
    .reduce((sum, p) => sum + p.amount, 0);
  const fullyPaid = verifiedSum >= amountOwed && amountOwed > 0;
  // เช็คเฉพาะรายการล่าสุด (payments เรียงจากเก่า→ใหม่) — ถ้ารายการล่าสุดยืนยันแล้ว ถือว่าไม่มีอะไรค้าง
  // แม้จะมีรายการเก่าที่เคยถูกปฏิเสธค้างอยู่ก่อนหน้าก็ตาม (เช่น ปฏิเสธแล้วสร้าง QR ใหม่แยกรายการ)
  const latestPayment = payments[payments.length - 1] ?? null;
  const activePayment = latestPayment && latestPayment.status !== "VERIFIED" ? latestPayment : null;
  // รายการที่ถูกปฏิเสธไม่ต้องโชว์ในสรุปยอด — เหลือแค่รายการที่ยังมีผลอยู่จริง
  const visiblePayments = payments.filter((p) => p.status !== "REJECTED");
  const showPurposeLabel = visiblePayments.length > 1;
  // สลิปที่ลูกค้าแนบมา — เก็บไว้ดูย้อนหลังได้เสมอผ่านปุ่มนี้ แม้ออเดอร์จะจ่ายครบแล้วจนการ์ด QR หายไปก็ตาม
  const paymentsWithSlip = payments.filter((p) => p.slipUrl);

  return (
    // น้องหมาแมวโผล่เหนือขอบบนขวาของการ์ด — วางไว้นอก Card เพราะ Card ตัด overflow
    // แท็บเล็ต: การ์ดเลื่อนตามโดยเว้นที่ให้น้องหมาแมวไม่โดนแถบบนบัง · ถ้ามี QR/สลิปรออยู่ การ์ดสูงเกินจอ จึงปล่อยให้เลื่อนตามปกติ
    <div className={cn("relative mt-12 md:mt-10 xl:sticky xl:top-20", !activePayment && "md:sticky md:top-36")}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/peeking-pets.png"
        alt=""
        aria-hidden
        className="pointer-events-none absolute -top-[3.85rem] right-4 z-10 w-44 select-none"
      />
    <Card className="gap-4 rounded-3xl border-2 border-pink-200/80 bg-white px-5 py-5 shadow-sm dark:border-pink-900/50 dark:bg-card">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2 px-0">
        <CardTitle className="flex items-center gap-2 text-base font-bold">
          <CreditCard className="h-5 w-5 text-[#E93E8A]" />
          {t.orders.payment.title}
        </CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          {paymentsWithSlip.length > 0 && <SlipViewerDialog payments={paymentsWithSlip} />}
          {activePayment && (
            <Badge
              variant="outline"
              className={cn(
                "gap-[7px] rounded-full px-3.5 py-1 text-xs font-semibold",
                activePayment.status === "PENDING"
                  ? "border-transparent bg-[#EC4899] text-white"
                  : paymentStatusColor[activePayment.status]
              )}
            >
              {activePayment.status === "SUBMITTED" && <PendingReviewIcon className="h-3 w-3" />}
              {showPurposeLabel && `${t.labels.paymentPurpose[activePayment.purpose]} · `}
              {t.labels.paymentStatus[activePayment.status]}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4 px-0">
        {visiblePayments.length > 1 && (
          <div className="space-y-1.5 rounded-2xl border border-pink-100 bg-[#FFF5F9] p-3 text-xs dark:border-pink-900/40 dark:bg-pink-950/20">
            {visiblePayments.map((p) => (
              <div key={p.id} className="flex items-center justify-between">
                <span className="text-muted-foreground">{t.labels.paymentPurpose[p.purpose]}</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-medium">{formatBaht(p.amount)}</span>
                  <Badge variant="outline" className={cn("gap-1.5 text-[10px]", paymentStatusColor[p.status])}>
                    {p.status === "SUBMITTED" && <PendingReviewIcon className="h-[11px] w-[11px]" />}
                    {t.labels.paymentStatus[p.status]}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}

        {activePayment ? (
          <ActivePaymentPanel
            key={activePayment.id}
            orderStatus={orderStatus}
            payment={activePayment}
            showPurposeLabel={showPurposeLabel}
            isQueueBooking={isQueueBooking}
            isOnlineBooking={isOnlineBooking}
            orderId={orderId}
            customerLineLinked={customerLineLinked}
          />
        ) : fullyPaid ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-emerald-50 p-6 text-center dark:bg-emerald-950/40">
            <CheckCircle2 className="h-12 w-12 text-emerald-600" />
            <div className="font-medium text-emerald-700 dark:text-emerald-400">
              {t.orders.payment.fullyPaid}
            </div>
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl bg-teal-50 p-4 text-center dark:bg-teal-950/30">
            <Wallet className="mx-auto h-8 w-8 text-teal-600" />
            <div>
              <div className="font-medium text-teal-800 dark:text-teal-300">
                {t.orders.payment.depositPaidLabel(formatBaht(verifiedSum))}
              </div>
              <div className="text-sm text-teal-700/80 dark:text-teal-400/80">
                {t.orders.payment.remainingLabel(formatBaht(amountOwed - verifiedSum))}
              </div>
            </div>
            {/* เก็บยอดคงเหลือได้ตั้งแต่เริ่มดำเนินการแล้ว — พนักงานขอ QR ให้ลูกค้าจ่ายหน้างานได้เลย ไม่ต้องรอเช็คเอ้าท์ก่อน */}
            {orderStatus !== "COMPLETED" && orderStatus !== "IN_PROGRESS" ? null : (
              <Button
                className="w-full rounded-full"
                disabled={isPending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await createBalancePayment(orderId);
                    if (!res.ok) toast.error(res.error);
                    else {
                      toast.success(res.message);
                      router.refresh();
                    }
                  })
                }
              >
                {isPending ? <Loader2 className="animate-spin" /> : <QrCode />}
                {t.orders.payment.collectBalance}
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
    </div>
  );
}

/** สลิปของรายการชำระเงินเดียว — รูปเดียวแสดงเต็มความกว้างเหมือนเดิม · หลายรูป (โอนหลายรอบ) เรียงเป็นตารางพร้อมลำดับ */
function SlipImages({ raw, alt, single, multi }: { raw: string | null; alt: string; single: string; multi: string }) {
  const urls = parseSlipUrls(raw);
  if (urls.length <= 1) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={urls[0]} alt={alt} className={cn("mx-auto w-full rounded-lg border object-contain", single)} />
    );
  }
  return (
    <div className="grid grid-cols-2 gap-2">
      {urls.map((src, i) => (
        <figure key={i} className="space-y-1">
          <figcaption className="text-[11px] text-muted-foreground">
            {i + 1}/{urls.length}
          </figcaption>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} className={cn("w-full rounded-lg border bg-muted/30 object-contain", multi)} />
        </figure>
      ))}
    </div>
  );
}

export function SlipViewerDialog({ payments }: { payments: PaymentRow[] }) {
  const { t } = useI18n();
  const showPurposeLabel = payments.length > 1;

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm">
            <ImageIcon className="h-3.5 w-3.5" /> {t.orders.payment.viewSlipButton}
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t.orders.payment.viewSlipButton}</DialogTitle>
        </DialogHeader>
        <div className="max-h-[70vh] space-y-4 overflow-y-auto">
          {payments.map((p) => (
            <div key={p.id} className="space-y-1.5">
              {showPurposeLabel && (
                <div className="text-xs font-medium text-muted-foreground">
                  {t.labels.paymentPurpose[p.purpose]} · {formatBaht(p.amount)}
                </div>
              )}
              <SlipImages raw={p.slipUrl} alt={t.orders.payment.slipFromCustomer} single="" multi="max-h-[45vh]" />
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ActivePaymentPanel({
  orderStatus,
  payment,
  showPurposeLabel,
  isQueueBooking,
  isOnlineBooking,
  orderId,
  customerLineLinked,
  actions = ORDER_PAYMENT_ACTIONS,
  onChanged,
}: {
  orderStatus: OrderStatus;
  payment: PaymentRow;
  showPurposeLabel: boolean;
  isQueueBooking: boolean;
  isOnlineBooking: boolean;
  orderId: string;
  customerLineLinked: boolean;
  actions?: PaymentPanelActions;
  /** เรียกหลังทำรายการสำเร็จ — ใช้กับหน้าที่โหลดข้อมูลชำระเงินเอง (ป๊อปอัป Pet Taxi) */
  onChanged?: () => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const remaining = useCountdown(payment.expiresAt);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [isSendingLine, startSendLine] = useTransition();
  const [lineFeedback, setLineFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  function sendToLine() {
    setLineFeedback(null);
    startSendLine(async () => {
      const res = await actions.sendToLine({ id: payment.id, orderId });
      if (!res.ok) {
        setLineFeedback({ ok: false, text: res.error ?? "" });
        toast.error(res.error);
      } else {
        const text = res.message ?? t.orders.payment.sentToLine;
        setLineFeedback({ ok: true, text });
        toast.success(text);
        router.refresh();
        onChanged?.();
      }
    });
  }

  // สร้าง QR ฝั่งเบราว์เซอร์ จาก payload (เลี่ยงปัญหา serverless บน Vercel)
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!payment.qrPayload) return;
    let active = true;
    import("qrcode")
      .then((mod) =>
        mod.default.toDataURL(payment.qrPayload!, {
          errorCorrectionLevel: "M",
          margin: 1,
          width: 320,
          color: { dark: "#0f172a", light: "#ffffff" },
        })
      )
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [payment.qrPayload]);

  const isCancelled = orderStatus === "CANCELLED";
  // รอเช็คคิว = ลูกค้ายังเปิดหน้าชำระเงินไม่ได้เลย (liffSubmitPaymentSlip ปฏิเสธไว้) จึงยังไม่มีเงิน
  // เข้ามาให้ตรวจ — ซ่อน QR / ขอ QR ใหม่ / ปุ่มยืนยันการชำระเงิน แล้วบอกให้ไปกดยืนยันคิวก่อนแทน
  // ไม่งั้นพนักงานจะเผลอกด "ยืนยัน" ทั้งที่ยังไม่ได้รับเงินจริง แล้วออเดอร์จะกลายเป็นจ่ายครบทันที
  const awaitingApproval = orderStatus === "PENDING_APPROVAL";
  const isExpired =
    isCancelled === false &&
    payment.status !== "SUBMITTED" &&
    payment.expiresAt !== null &&
    remaining <= 0;
  // QR ใช้ไม่ได้แล้ว (หมดอายุ หรือ ออเดอร์ถูกยกเลิก) → เบลอทิ้ง
  // ลูกค้าจองผ่าน LINE จ่ายจากหน้าจอตัวเองอยู่แล้ว — เบลอ QR ฝั่งพนักงานไว้
  // กันสับสนว่าต้องยื่นจอให้ลูกค้าสแกน
  const isUnusable = isExpired || isCancelled || isOnlineBooking;
  const mm = Math.floor(remaining / 60000);
  const ss = Math.floor((remaining % 60000) / 1000);
  const account = payment.bankAccount;

  function run(fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, onDone?: () => void) {
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
      else {
        onDone?.();
        toast.success(res.message);
        router.refresh();
        // ยืนยัน/ปฏิเสธสลิปแล้ว รายการนี้หลุดจากงานค้าง — บอกกระดิ่งให้ลดเลขทันที
        notifyStaffAlertsChanged();
        onChanged?.();
      }
    });
  }

  return (
    <>
      <div className="relative overflow-hidden rounded-2xl bg-[#FFF0F6] px-4 py-3.5 text-center dark:bg-pink-950/30">
        <PawPrint aria-hidden className="pointer-events-none absolute top-1/2 left-3 h-9 w-9 -translate-y-1/2 -rotate-12 text-pink-200/80 dark:text-pink-900/60" />
        <PawPrint aria-hidden className="pointer-events-none absolute top-1/2 right-3 h-9 w-9 -translate-y-1/2 rotate-12 text-pink-200/80 dark:text-pink-900/60" />
        <div className="relative text-xs text-muted-foreground">
          {showPurposeLabel
            ? t.orders.payment.amountDueWithPurpose(t.labels.paymentPurpose[payment.purpose])
            : t.orders.payment.amountDue}
        </div>
        <div className="relative text-3xl font-extrabold text-[#E93E8A]">{formatBaht(payment.amount)}</div>
      </div>

      {isQueueBooking && payment.purpose === "DEPOSIT" && (
        <div className="rounded-2xl border-2 border-red-600 bg-red-50 p-3 text-center dark:bg-red-950/40">
          <p className="text-xs leading-snug font-extrabold text-red-600 dark:text-red-400">
            {t.orders.payment.depositQueueWarning}
          </p>
        </div>
      )}

      {/* QR แบบ Thai QR Payment / PromptPay — ลูกค้าแนบสลิปมาแล้ว (SUBMITTED) ไม่ต้องโชว์อีก
          เพราะรอพนักงานตรวจสลิปด้านล่างแทน ไม่ใช่รอให้จ่ายเพิ่ม */}
      {payment.status !== "SUBMITTED" && !awaitingApproval && (
        <div className="mx-auto w-full max-w-[290px] overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm dark:border-border">
          <div className="bg-white">
            <div className="flex items-center justify-center gap-2.5 bg-[#113566] px-4 py-2.5 text-white">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white/15">
                <QrCode className="h-4.5 w-4.5" />
              </span>
              <div className="text-left text-sm leading-tight font-extrabold tracking-wide">
                <div>THAI QR</div>
                <div>PAYMENT</div>
              </div>
            </div>

            <div className="flex flex-col items-center gap-0.5 pt-3">
              <span className="text-[9px] font-medium text-[#0b2f6b]">พร้อมเพย์</span>
              <div className="flex overflow-hidden rounded border border-[#0b2f6b] text-xs font-bold">
                <span className="px-1.5 py-0.5 text-[#0b2f6b]">Prompt</span>
                <span className="bg-[#0b2f6b] px-1.5 py-0.5 text-white">Pay</span>
              </div>
            </div>

            <div className="relative px-4 pt-3 pb-2">
              {qrDataUrl ? (
                <div className={cn("relative transition", isUnusable && "opacity-30 blur-[2px]")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrDataUrl}
                    alt="PromptPay QR"
                    width={220}
                    height={220}
                    className="mx-auto"
                  />
                  <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md border-2 border-[#0b2f6b] bg-white shadow">
                    <QrCode className="h-4 w-4 text-[#0b2f6b]" />
                  </div>
                </div>
              ) : (
                <div className="flex h-[220px] w-[220px] items-center justify-center text-center text-sm text-zinc-400">
                  {t.orders.payment.noQrYet}<br />{t.orders.payment.noQrHint}
                </div>
              )}
              {isUnusable && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-white/70 text-center">
                  {isCancelled ? (
                    <>
                      <XCircle className="h-8 w-8 text-rose-500" />
                      <span className="font-medium text-zinc-800">{t.orders.payment.orderCancelled}</span>
                    </>
                  ) : isOnlineBooking ? (
                    <>
                      <Smartphone className="h-8 w-8 text-zinc-500" />
                      <span className="font-medium text-zinc-800">
                        {t.orders.payment.paidOnlineNotice}
                      </span>
                    </>
                  ) : (
                    <>
                      <Clock className="h-8 w-8 text-zinc-500" />
                      <span className="font-medium text-zinc-800">{t.orders.payment.qrExpired}</span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Countdown อยู่ในการ์ด QR ใต้รูป QR */}
            {!isCancelled && !isOnlineBooking && payment.expiresAt && (
              <div className="flex items-center justify-center gap-1.5 px-4 pb-3 text-sm">
                <Clock className={cn("h-4 w-4", isExpired ? "text-zinc-400" : "text-[#E93E8A]")} />
                {isExpired ? (
                  <span className="font-bold text-[#E93E8A]">{t.orders.payment.qrExpired}</span>
                ) : (
                  <>
                    <span className="text-muted-foreground">{t.orders.payment.timeRemaining}</span>
                    <span className="font-mono font-bold tabular-nums text-[#E93E8A]">
                      {String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ข้อมูลบัญชีร้าน — ย้ายออกมาไว้นอกการ์ด QR */}
      {account && payment.status !== "SUBMITTED" && !awaitingApproval && (
        <div className="flex items-center gap-3 px-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/shop-pets-avatar.png"
            alt=""
            aria-hidden
            className="h-12 w-12 shrink-0 rounded-full object-cover"
          />
          <div className="min-w-0 text-sm leading-snug">
            <div className="truncate font-bold text-foreground">{account.bankName || account.accountName}</div>
            <div className="text-xs text-muted-foreground">
              {t.orders.payment.accountLabel}{account.accountName}
            </div>
            <div className="text-xs tracking-wide text-muted-foreground">
              {t.orders.payment.refNumber}{account.accountNumber}
            </div>
          </div>
        </div>
      )}

      {!isCancelled && !awaitingApproval && !isOnlineBooking && payment.status !== "SUBMITTED" && (
        <Button
          variant="outline"
          className="h-10 w-full rounded-full border-pink-300/90 bg-[#FFF5F9] font-medium text-gray-800 hover:bg-pink-100/70 hover:text-gray-800 dark:border-pink-800 dark:bg-pink-950/30 dark:text-foreground"
          onClick={() => run(() => actions.regenerate(payment.id))}
          disabled={isPending}
        >
          {isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          {t.orders.payment.regenerateQr}
        </Button>
      )}

      {/* ส่งยอดชำระเงินไปที่ LINE ของลูกค้า — สำหรับลูกค้าที่ให้พนักงานคีย์การจองให้ ส่งได้เฉพาะลูกค้าที่ผูก LINE ไว้แล้ว */}
      {!isCancelled && !awaitingApproval && payment.status !== "SUBMITTED" && (
        <div className="space-y-1.5">
          <Button
            variant="outline"
            className="h-10 w-full rounded-full border-[#86EFAC] bg-[#F0FDF4] font-medium text-[#15803D] hover:bg-[#DCFCE7] hover:text-[#15803D] dark:border-green-800 dark:bg-green-950/30 dark:text-green-400"
            onClick={sendToLine}
            disabled={!customerLineLinked || isSendingLine || isPending}
          >
            {isSendingLine ? <Loader2 className="animate-spin" /> : <Send />}
            {isSendingLine ? t.orders.payment.sendingToLine : t.orders.payment.sendToLine}
          </Button>
          {!customerLineLinked ? (
            <p className="text-center text-xs text-muted-foreground">{t.orders.payment.lineNotLinked}</p>
          ) : lineFeedback ? (
            <p
              className={cn(
                "text-center text-xs",
                lineFeedback.ok ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
              )}
            >
              {lineFeedback.text}
            </p>
          ) : null}
        </div>
      )}

      {payment.rejectReason && payment.status === "REJECTED" && (
        <div className="rounded-2xl bg-rose-50 p-3 text-center text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-400">
          {t.orders.payment.rejectedReason(payment.rejectReason)}
        </div>
      )}

      {/* สลิปที่ลูกค้าแนบมาเอง (ผ่านหน้าจ่ายเงินฝั่ง LINE) — เผื่อกรณี API เช็คสลิปอัตโนมัติใช้งานไม่ได้
          พนักงานยังตรวจด้วยตาตรงนี้ได้เสมอ ก่อนกดยืนยัน/ปฏิเสธด้านล่าง */}
      {payment.slipUrl && (
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-muted-foreground">{t.orders.payment.slipFromCustomer}</div>
          <SlipImages raw={payment.slipUrl} alt={t.orders.payment.slipFromCustomer} single="max-h-80" multi="max-h-56" />
        </div>
      )}

      {/* Admin actions — แสดงได้ตราบใดที่มี payment ค้างอยู่และออเดอร์ยังไม่ถูกยกเลิก (แม้งานจะเสร็จ/เช็คเอาท์ไปแล้วก็ยืนยันยอดคงเหลือย้อนหลังได้) */}
      {orderStatus !== "CANCELLED" && !awaitingApproval && (
        <div className="space-y-2 border-t border-pink-100 pt-3 dark:border-pink-900/40">
          <div className="text-xs font-medium text-muted-foreground">
            {t.orders.payment.adminVerification}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <ConfirmButton
              className="h-10 rounded-full bg-[#16A34A] font-semibold text-white hover:bg-[#15803D]"
              title={t.orders.payment.confirmVerifyTitle}
              confirmLabel={t.orders.payment.verify}
              onConfirm={() => run(() => actions.verify(payment.id))}
              disabled={isPending}
            >
              <CheckCircle2 /> {t.orders.payment.verify}
            </ConfirmButton>
            <Button
              variant="outline"
              className="h-10 rounded-full border-rose-200 bg-[#FFF1F2] font-semibold text-rose-600 hover:bg-rose-100 hover:text-rose-600 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-400"
              onClick={() => setRejectOpen(true)}
              disabled={isPending}
            >
              <XCircle /> {t.orders.payment.reject}
            </Button>
          </div>
        </div>
      )}

      {/* ปฏิเสธสลิปต้องบอกเหตุผลเสมอ — ข้อความนี้ไปขึ้นบนหน้าชำระเงินของลูกค้าใน LINE ตรงๆ
          ลูกค้าจะได้รู้ว่าต้องแก้อะไรก่อนแนบใหม่ (ไม่ได้ส่งเป็นข้อความ LINE แล้ว) */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.orders.payment.confirmRejectTitle}</DialogTitle>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label className="text-xs">{t.orders.payment.rejectReasonLabel}</Label>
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
              onClick={() =>
                run(
                  () => actions.reject(payment.id, rejectReason.trim()),
                  () => {
                    setRejectOpen(false);
                    setRejectReason("");
                  }
                )
              }
              disabled={isPending || rejectReason.trim().length === 0}
            >
              {isPending ? <Loader2 className="animate-spin" /> : <XCircle />}
              {t.orders.payment.reject}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
