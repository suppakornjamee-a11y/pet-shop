"use client";

import { Check, ChevronDown, ReceiptText } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatBaht } from "@/lib/format";
import {
  PET_TAXI_RATES,
  computePetTaxiFare,
  petTaxiDistanceFare,
  petTaxiTrafficFare,
  type PetTaxiFare,
  type PetTaxiTrip,
} from "@/lib/pet-taxi-fare";
import { useI18n } from "@/components/i18n-provider";

type TripKey = "pickup" | "dropoff";

/** ค่าที่กำลังกรอก — ตัวเลขเก็บเป็นข้อความตามที่พิมพ์ */
type TripDraft = {
  on: boolean;
  time: string;
  km: string;
  tollOn: boolean;
  toll: string;
  trafficOn: boolean;
  /** null = ใช้ราคาตามกฎร้าน (เปลี่ยนตามระยะทางให้เอง) */
  traffic: string | null;
};
export type FareDraft = Record<TripKey, TripDraft> & { messOn: boolean; mess: string };

const num = (v: string) => {
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const digits = (v: string) => v.replace(/\D/g, "").slice(0, 5);
/** ตัวเลขทศนิยมไม่เกิน 1 จุด 1 ตำแหน่ง เช่น 12.5 */
const kmText = (v: string) => /^\d{0,4}(?:\.\d?)?/.exec(v.replace(/[^\d.]/g, ""))?.[0] ?? "";

const DROPOFF_DEFAULT_TIME = "15:00";

export function fareDraftFrom(fare: PetTaxiFare | null | undefined): FareDraft {
  const trip = (t: PetTaxiTrip | null | undefined, time: string): TripDraft =>
    t
      ? {
          on: true,
          time: t.time,
          km: t.km > 0 ? String(t.km) : "",
          tollOn: t.toll > 0,
          toll: t.toll > 0 ? String(t.toll) : "",
          trafficOn: t.traffic > 0,
          traffic: t.traffic > 0 && t.traffic !== petTaxiTrafficFare(t.km) ? String(t.traffic) : null,
        }
      : { on: false, time, km: "", tollOn: false, toll: "", trafficOn: false, traffic: null };
  return {
    pickup: trip(fare?.pickup, ""),
    dropoff: trip(fare?.dropoff, DROPOFF_DEFAULT_TIME),
    messOn: (fare?.mess ?? 0) > 0,
    mess: String(fare && fare.mess > 0 ? fare.mess : PET_TAXI_RATES.messDefault),
  };
}

/** เที่ยวหลักใช้เวลาเดียวกับ "ช่วงเวลา" ของการจอง: ไปรับ หรือไปส่งเมื่อเลือกไปส่งอย่างเดียว */
const usesBookingTime = (d: FareDraft, key: TripKey) => key === "pickup" || !d.pickup.on;

/** เที่ยวที่ติ๊กไว้แต่ยังไม่ใส่ระยะทาง — ยังคิดราคาไม่ได้ */
export const fareMissingKm = (d: FareDraft) => (["pickup", "dropoff"] as const).some((k) => d[k].on && num(d[k].km) <= 0);

export function fareFromDraft(d: FareDraft, bookingTime: string): PetTaxiFare | null {
  const trip = (key: TripKey) => {
    const t = d[key];
    const km = num(t.km);
    if (!t.on || km <= 0) return null;
    return {
      time: usesBookingTime(d, key) ? bookingTime : t.time,
      km,
      toll: t.tollOn ? num(t.toll) : 0,
      traffic: t.trafficOn ? (t.traffic === null ? petTaxiTrafficFare(km) : num(t.traffic)) : 0,
    };
  };
  return computePetTaxiFare({ pickup: trip("pickup"), dropoff: trip("dropoff"), mess: d.messOn ? num(d.mess) : 0 });
}

function CheckCircle({ on, className }: { on: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
        on ? "bg-[#E62B7B] text-white" : "border-2 border-[#E3AFC5] bg-white dark:border-border dark:bg-card",
        className
      )}
    >
      {on && <Check className="h-4 w-4" strokeWidth={3.4} />}
    </span>
  );
}

const amountInput =
  "h-[38px] rounded-full border border-[#F0C6D8] bg-white text-center text-base font-semibold tabular-nums text-[#2B2230] outline-none focus-visible:border-[#EE8EAE] focus-visible:ring-3 focus-visible:ring-[#EE8EAE]/25 dark:border-border dark:bg-card dark:text-foreground";
const fieldBox =
  "h-11 w-full rounded-2xl border border-[#F0C6D8] bg-white text-[15px] text-[#2B2230] dark:border-border dark:bg-card dark:text-foreground";
const muted = "text-[#6B5A66] dark:text-muted-foreground";

/** แท็บ "คิดค่าใช้จ่าย" ในป๊อปอัปจอง Pet Taxi */
export function PetTaxiFareTab({
  draft,
  onChange,
  bookingTime,
  onBookingTimeChange,
  slots,
}: {
  draft: FareDraft;
  onChange: (next: FareDraft) => void;
  bookingTime: string;
  onBookingTimeChange: (time: string) => void;
  /** ช่วงเวลาที่เลือกได้ + ข้อความที่แสดง */
  slots: { value: string; label: string }[];
}) {
  const { t } = useI18n();
  const p = t.petTaxi;
  const r = PET_TAXI_RATES;
  const setTrip = (key: TripKey, patch: Partial<TripDraft>) => onChange({ ...draft, [key]: { ...draft[key], ...patch } });
  const fare = fareFromDraft(draft, bookingTime);

  return (
    <div
      className="relative space-y-3.5"
      // กด Enter/ถัดไปบนแป้นพิมพ์ในช่องตัวเลขแค่ปิดแป้น ไม่ใช่บันทึกการจองทั้งที่ยังกรอกไม่เสร็จ
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          e.target.blur();
        }
      }}
    >
      <div className="flex items-center gap-2">
        <ReceiptText className="h-5 w-5 text-[#F0357F]" strokeWidth={2.2} />
        <p className="text-base font-bold text-[#2B2230] dark:text-foreground">{p.fareTab}</p>
      </div>

      <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
        {(["pickup", "dropoff"] as const).map((key) => {
          const trip = draft[key];
          const label = key === "pickup" ? p.tripPickup : p.tripDropoff;
          const km = num(trip.km);
          const saved = fare?.[key] ?? null;
          const bound = usesBookingTime(draft, key);
          const time = bound ? bookingTime : trip.time;
          const options = slots.some((s) => s.value === time) ? slots : [...slots, { value: time, label: time }];
          return (
            <div
              key={key}
              className={cn(
                "rounded-2xl border px-3.5 pt-1.5 pb-2",
                trip.on
                  ? "border-[#F2A9C6] bg-[#FFF9FB] dark:border-primary/50 dark:bg-primary/10"
                  : "border-[#F0DCE5] bg-white dark:border-border dark:bg-card"
              )}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={trip.on}
                onClick={() => setTrip(key, { on: !trip.on })}
                className="flex h-11 w-full items-center gap-2.5 text-left text-[#2B2230] dark:text-foreground"
              >
                <CheckCircle on={trip.on} />
                <span className="flex-1 text-[17px] font-bold">{label}</span>
                {saved && (
                  <span className="text-[17px] font-bold tabular-nums text-[#C42A6E] dark:text-primary">
                    {formatBaht(saved.distanceFare + saved.toll + saved.traffic)}
                  </span>
                )}
              </button>
              {trip.on && (
                <div className="space-y-2 pt-1">
                  <div className="relative">
                    <select
                      aria-label={`${p.time} ${label}`}
                      value={time}
                      onChange={(e) =>
                        bound ? onBookingTimeChange(e.target.value) : setTrip(key, { time: e.target.value })
                      }
                      className={cn(fieldBox, "appearance-none pr-10 pl-4 tabular-nums")}
                    >
                      {options.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2" />
                  </div>
                  <label className={cn(fieldBox, "flex items-center gap-2 px-4 focus-within:border-[#EE8EAE] focus-within:ring-3 focus-within:ring-[#EE8EAE]/25")}>
                    <span className={muted}>{p.distance}</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0"
                      value={trip.km}
                      onChange={(e) => setTrip(key, { km: kmText(e.target.value) })}
                      className="w-0 min-w-0 flex-1 bg-transparent text-right text-[17px] font-bold tabular-nums outline-none"
                    />
                    <span className={muted}>{p.km}</span>
                  </label>
                  <div className="flex min-h-[21px] justify-between gap-2 text-sm">
                    <span className={muted}>
                      {km > 0
                        ? `${r.base} + (${km} × ${r.perKm})${km > r.farOverKm ? ` + ${r.farFee}` : ""}`
                        : p.enterDistance}
                    </span>
                    {km > 0 && <span className="font-semibold tabular-nums">{formatBaht(petTaxiDistanceFare(km))}</span>}
                  </div>
                  <div className="border-t border-[#F8DCE8] dark:border-border">
                    <ExtraRow
                      label={p.toll}
                      on={trip.tollOn}
                      value={trip.toll}
                      onToggle={() => setTrip(key, { tollOn: !trip.tollOn })}
                      onValue={(v) => setTrip(key, { toll: v })}
                      unit={p.baht}
                    />
                    <ExtraRow
                      label={p.traffic}
                      on={trip.trafficOn}
                      value={trip.traffic ?? (km > 0 ? String(petTaxiTrafficFare(km)) : "")}
                      onToggle={() => setTrip(key, { trafficOn: !trip.trafficOn, traffic: null })}
                      onValue={(v) => setTrip(key, { traffic: v })}
                      unit={p.baht}
                    />
                    {trip.trafficOn && <p className={cn("pb-1.5 text-[13px] leading-snug", muted)}>{p.trafficRule}</p>}
                    {trip.trafficOn && trip.traffic !== null && (
                      <button
                        type="button"
                        onClick={() => setTrip(key, { traffic: null })}
                        className="mb-1 h-9 w-full rounded-full bg-[#FFE4EE] text-sm font-medium text-[#A81F58] transition-colors hover:bg-[#FFD6E6] dark:bg-primary/15 dark:text-primary"
                      >
                        {p.useRulePrice}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div
        className={cn(
          "flex items-center gap-2 rounded-2xl border py-1.5 pr-4 pl-3.5",
          draft.messOn
            ? "border-[#F2A9C6] bg-[#FFF9FB] dark:border-primary/50 dark:bg-primary/10"
            : "border-[#F0DCE5] bg-white dark:border-border dark:bg-card"
        )}
      >
        <button
          type="button"
          role="checkbox"
          aria-checked={draft.messOn}
          onClick={() => onChange({ ...draft, messOn: !draft.messOn })}
          className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 text-left text-[#2B2230] dark:text-foreground"
        >
          <CheckCircle on={draft.messOn} />
          <span className="min-w-0">
            <span className="block text-[15px] leading-snug font-semibold">{p.mess}</span>
            <span className={cn("block text-sm leading-snug", muted)}>{p.messHint}</span>
          </span>
        </button>
        <input
          type="text"
          inputMode="numeric"
          aria-label={`${p.mess} (${p.baht})`}
          value={draft.mess}
          onChange={(e) => onChange({ ...draft, mess: digits(e.target.value) })}
          className={cn(amountInput, "w-[78px]")}
        />
        <span className={cn("text-sm", muted)}>{p.baht}</span>
      </div>
    </div>
  );
}

function ExtraRow({
  label,
  on,
  value,
  onToggle,
  onValue,
  unit,
}: {
  label: string;
  on: boolean;
  value: string;
  onToggle: () => void;
  onValue: (v: string) => void;
  unit: string;
}) {
  return (
    <div className="flex h-[46px] items-center gap-1.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={on}
        onClick={onToggle}
        className="flex h-11 flex-1 items-center gap-2 text-left text-[15px] text-[#2B2230] dark:text-foreground"
      >
        <CheckCircle on={on} className="h-[22px] w-[22px]" />
        {label}
      </button>
      {on && (
        <>
          <input
            type="text"
            inputMode="numeric"
            placeholder="0"
            aria-label={`${label} (${unit})`}
            value={value}
            onChange={(e) => onValue(digits(e.target.value))}
            className={cn(amountInput, "w-[66px]")}
          />
          <span className={cn("text-sm", muted)}>{unit}</span>
        </>
      )}
    </div>
  );
}

/** สรุปค่าใช้จ่ายในป๊อปอัปรายละเอียดการจอง */
export function PetTaxiFareSummary({ fare, timeLabel }: { fare: PetTaxiFare; timeLabel: (time: string) => string }) {
  const { t } = useI18n();
  const p = t.petTaxi;
  const rows: { key: string; label: string; sub?: string; amount: number }[] = [];
  for (const key of ["pickup", "dropoff"] as const) {
    const trip = fare[key];
    if (!trip) continue;
    const label = key === "pickup" ? p.tripPickup : p.tripDropoff;
    rows.push({ key, label, sub: `${timeLabel(trip.time)} · ${trip.km} ${p.km}`, amount: trip.distanceFare });
    if (trip.toll > 0) rows.push({ key: `${key}-toll`, label: `${p.toll} (${label})`, amount: trip.toll });
    if (trip.traffic > 0) rows.push({ key: `${key}-traffic`, label: `${p.traffic} (${label})`, amount: trip.traffic });
  }
  if (fare.mess > 0) rows.push({ key: "mess", label: p.mess, amount: fare.mess });
  return (
    <div className="rounded-2xl border border-[#F8DCE8] bg-white p-4 shadow-sm dark:border-border dark:bg-card">
      <p className="text-base font-bold text-[#2B2230] dark:text-foreground">{p.fareSummary}</p>
      <dl className="mt-3 space-y-2 text-[15px] text-[#2B2230] dark:text-foreground">
        {rows.map((row) => (
          <div key={row.key} className="flex items-baseline justify-between gap-3">
            <dt className="min-w-0">
              {row.label}
              {row.sub && <span className={cn("ml-2 text-sm tabular-nums", muted)}>{row.sub}</span>}
            </dt>
            <dd className="shrink-0 font-medium tabular-nums">{formatBaht(row.amount)}</dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-3 border-t border-[#F8DCE8] pt-2.5 dark:border-border">
          <dt className="font-bold">{p.fareSum}</dt>
          <dd className="text-xl font-bold tabular-nums text-[#C42A6E] dark:text-primary">{formatBaht(fare.total)}</dd>
        </div>
      </dl>
    </div>
  );
}
