"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2, MapPin, PartyPopper, XCircle } from "lucide-react";
import { getLiffPetTaxiPayment, liffSubmitPetTaxiSlip } from "@/app/actions/liff-pet-taxi";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/components/i18n-provider";
import { LiffGate, handleLiffAuthExpiry, useLiff } from "@/components/liff-provider";
import { QrBlock } from "@/components/liff-payment-view";
import { PageHeader } from "@/components/page-header";
import { PetTaxiFareSummary } from "@/components/pet-taxi-fare-tab";
import { slotLabel, slotOf } from "@/lib/pet-taxi-slots";

const POLL_MS = 8000;
type Data = Extract<Awaited<ReturnType<typeof getLiffPetTaxiPayment>>, { ok: true }>;

const paidSum = (d: Data) => d.payments.filter((p) => p.status === "VERIFIED").reduce((s, p) => s + p.amount, 0);
const isPaid = (d: Data) => !!d.fare && paidSum(d) >= d.fare.total;

/** หน้าชำระค่า Pet Taxi ของลูกค้า (เปิดจากลิงก์ใน LINE) — ดูยอด/QR และแนบสลิป */
function Body({ reminderId }: { reminderId: string }) {
  const { t, locale } = useI18n();
  const { idToken } = useLiff();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!idToken) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const res = await getLiffPetTaxiPayment(idToken!, reminderId);
        if (!active) return;
        if (!res.ok) {
          handleLiffAuthExpiry(res);
          setError(res.error);
          return;
        }
        setData(res);
        if (isPaid(res) || !res.fare) return;
      } catch {
        // เน็ตหลุดชั่วคราว — ถามใหม่รอบหน้า
        if (!active) return;
      }
      timer = setTimeout(poll, POLL_MS);
    }
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [idToken, reminderId]);

  if (error) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 p-6 text-center">
        <XCircle className="h-10 w-10 text-destructive" />
        <p className="text-sm text-muted-foreground">{error}</p>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">{t.liff.loadingTitle}</p>
      </div>
    );
  }

  const active = data.payments.filter((p) => p.status !== "VERIFIED").at(-1) ?? null;
  return (
    <div className="space-y-5">
      <PageHeader title={t.liff.payPageTitle} description={["Pet Taxi", data.petName].filter(Boolean).join(" · ")} />
      <div className="space-y-2 rounded-xl border p-4 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <Clock className="h-4 w-4 shrink-0 text-primary" />
          {formatDateTime(data.scheduledAt, locale)}
        </p>
        {data.pickupLocation?.trim() && (
          <p className="flex items-start gap-2 text-muted-foreground">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span className="whitespace-pre-line">{data.pickupLocation}</span>
          </p>
        )}
      </div>
      {data.fare && (
        <PetTaxiFareSummary
          fare={data.fare}
          timeLabel={(time) => {
            const slot = slotOf(time);
            return slot ? slotLabel(slot) : time;
          }}
        />
      )}
      {active ? (
        <QrBlock
          key={`${active.id}-${active.amount}`}
          payment={active}
          orderStatus="PENDING_PAYMENT"
          submitSlip={liffSubmitPetTaxiSlip}
          statusLabels={{ pending: t.petTaxi.paymentState.PENDING, submitted: t.petTaxi.paymentState.SUBMITTED }}
        />
      ) : isPaid(data) ? (
        <div className="flex flex-col items-center gap-3 rounded-lg bg-emerald-50 p-8 text-center dark:bg-emerald-950/40">
          <PartyPopper className="h-12 w-12 text-emerald-600" />
          <div className="font-medium text-emerald-700 dark:text-emerald-400">{t.orders.payment.fullyPaid}</div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-lg bg-muted/40 p-8 text-center">
          <CheckCircle2 className="h-10 w-10 text-muted-foreground" />
          <div className="text-sm text-muted-foreground">{t.petTaxi.nothingToPay}</div>
        </div>
      )}
    </div>
  );
}

export function LiffPetTaxiPaymentView({ reminderId }: { reminderId: string }) {
  return (
    <LiffGate>
      <Body reminderId={reminderId} />
    </LiffGate>
  );
}
