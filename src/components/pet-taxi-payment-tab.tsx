"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CreditCard, Loader2 } from "lucide-react";
import {
  getPetTaxiPayments,
  regeneratePetTaxiPayment,
  rejectPetTaxiPayment,
  sendPetTaxiPaymentToLine,
  verifyPetTaxiPayment,
  type PetTaxiPaymentsResult,
} from "@/app/actions/pet-taxi-payments";
import { formatBaht } from "@/lib/format";
import { paymentStatusColor } from "@/lib/labels";
import type { PetTaxiFare, PetTaxiPaymentInfo } from "@/lib/pet-taxi-fare";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
import { ActivePaymentPanel, SlipViewerDialog, type PaymentPanelActions } from "@/components/payment-panel";
import { PetTaxiFareSummary } from "@/components/pet-taxi-fare-tab";
import { Badge } from "@/components/ui/badge";

/** ถามสถานะซ้ำระหว่างเปิดป๊อปอัป — ลูกค้าแนบสลิปเมื่อไหร่ พนักงานเห็นเองโดยไม่ต้องรีเฟรช */
const POLL_MS = 8000;

const ACTIONS: PaymentPanelActions = {
  regenerate: regeneratePetTaxiPayment,
  sendToLine: ({ id }) => sendPetTaxiPaymentToLine(id),
  verify: verifyPetTaxiPayment,
  reject: rejectPetTaxiPayment,
};

type Loaded = Extract<PetTaxiPaymentsResult, { unchanged: false }>;

/** แท็บ "ชำระเงิน" ในป๊อปอัปรายละเอียดการจอง Pet Taxi — ขั้นตอนเดียวกับหน้าออเดอร์โรงแรม แต่ข้อมูลแยกกัน */
export function PetTaxiPaymentTab({
  reminderId,
  fare,
  timeLabel,
  onInfoChange,
}: {
  reminderId: string;
  fare: PetTaxiFare;
  timeLabel: (time: string) => string;
  /** สถานะเงินเปลี่ยน — ให้หน้าที่เปิดป๊อปอัปอัปเดตป้ายตาม */
  onInfoChange: (info: PetTaxiPaymentInfo | null) => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const signature = useRef<string | null>(null);
  const infoChanged = useRef(onInfoChange);
  useEffect(() => {
    infoChanged.current = onInfoChange;
  });

  const load = useCallback(async () => {
    try {
      const res = await getPetTaxiPayments(reminderId, signature.current);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (res.unchanged) return;
      const isUpdate = signature.current !== null;
      signature.current = res.signature;
      setError(null);
      setData(res);
      infoChanged.current(res.info);
      if (isUpdate) router.refresh();
    } catch {
      // เน็ตหลุดชั่วคราว — รอบหน้าค่อยถามใหม่
    }
  }, [reminderId, router]);

  const paid = data?.info?.state === "PAID";
  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    if (paid) return () => clearTimeout(first);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load, paid]);

  const active = data?.payments.filter((p) => p.status !== "VERIFIED").at(-1) ?? null;
  const withSlip = data?.payments.filter((p) => p.slipUrl) ?? [];
  const paidAmount = data?.info?.paidAmount ?? 0;

  return (
    <div className="space-y-3.5">
      <div className="space-y-4 rounded-2xl border border-[#F8DCE8] bg-white p-4 shadow-sm dark:border-border dark:bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-base font-bold text-[#2B2230] dark:text-foreground">
            <CreditCard className="h-5 w-5 text-[#F0357F]" />
            {t.orders.payment.title}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {withSlip.length > 0 && <SlipViewerDialog payments={withSlip} />}
            {active && (
              <Badge
                variant="outline"
                className={cn("rounded-full px-3 py-1 text-xs font-semibold", paymentStatusColor[active.status])}
              >
                {t.labels.paymentStatus[active.status]}
              </Badge>
            )}
          </div>
        </div>

        {error ? (
          <p className="py-6 text-center text-sm text-destructive">{error}</p>
        ) : !data ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-7 w-7 animate-spin text-[#F0357F]" />
          </div>
        ) : (
          <>
            {active && paidAmount > 0 && (
              <p className="text-center text-sm text-emerald-700 dark:text-emerald-400">
                {t.petTaxi.alreadyPaid(formatBaht(paidAmount))}
              </p>
            )}
            {active && data.canManage ? (
              <ActivePaymentPanel
                key={`${active.id}-${active.amount}`}
                orderStatus="PENDING_PAYMENT"
                payment={active}
                showPurposeLabel={false}
                isQueueBooking={false}
                isOnlineBooking={false}
                orderId={reminderId}
                customerLineLinked={data.lineLinked}
                actions={ACTIONS}
                onChanged={() => void load()}
              />
            ) : paid ? (
              <div className="flex flex-col items-center gap-2 rounded-2xl bg-emerald-50 p-6 text-center dark:bg-emerald-950/40">
                <CheckCircle2 className="h-12 w-12 text-emerald-600" />
                <div className="font-medium text-emerald-700 dark:text-emerald-400">
                  {t.orders.payment.fullyPaid} {formatBaht(paidAmount)}
                </div>
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {data.info ? t.petTaxi.paymentState[data.info.state] : "-"}
              </p>
            )}
          </>
        )}
      </div>
      <PetTaxiFareSummary fare={fare} timeLabel={timeLabel} />
    </div>
  );
}
