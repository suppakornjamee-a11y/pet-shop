"use client";

import type { ReactNode } from "react";
import { Plus, Scale, Trash2, Gift } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatBaht } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DOG_WEIGHT_TIERS,
  DOG_TIER_RATES,
  CAT_RATES,
  SMALL_PET_RATES,
  type BoardingBillingMode,
  type BoardingOptions,
  type BoardingPackage,
  type DogWeightTier,
  type PetSpecies,
} from "@/lib/boarding-pricing";

export type BoardingPetInfo = {
  id: string;
  name: string;
  species: PetSpecies;
  weightKg: number | null;
};

const TIER_RANGE: Record<DogWeightTier, string> = {
  SMALL: "0-9.9 KG",
  MEDIUM: "10-15.9 KG",
  LARGE: "16-25.9 KG",
  XLARGE: "26-50 KG",
};

export function boardingText(locale: string) {
  const en = locale === "en";
  return {
    weightTitle: en ? "2. Weight" : "2. น้ำหนัก",
    roomTitle: en ? "3. Room Type" : "3. ประเภทห้อง",
    addonsTitle: en ? "4. Add-on Services" : "4. บริการเสริม",
    servicesTitle: en ? "5. Services" : "5. บริการ",
    selectPetFirst: en ? "Please select a pet first to calculate the room price" : "กรุณาเลือกสัตว์เลี้ยงก่อน เพื่อคิดราคาห้องพัก",
    petWeight: (w: number | null) =>
      w == null ? (en ? "No weight recorded" : "ยังไม่ได้บันทึกน้ำหนัก") : en ? "Recorded weight " + w + " kg" : "น้ำหนักที่บันทึกไว้ " + w + " กก.",
    noWeightWarning: en
      ? "This dog has no recorded weight — please choose a weight tier"
      : "สุนัขตัวนี้ยังไม่ได้บันทึกน้ำหนัก — กรุณาเลือกช่วงน้ำหนัก",
    tierNames: {
      SMALL: en ? "Small" : "เล็ก",
      MEDIUM: en ? "Medium" : "กลาง",
      LARGE: en ? "Large" : "ใหญ่",
      XLARGE: en ? "Extra Large" : "ใหญ่พิเศษ",
    } as Record<DogWeightTier, string>,
    hourly: en ? "Hourly" : "รายชั่วโมง",
    daily: en ? "Daily" : "รายวัน",
    overnight: en ? "Overnight" : "ค้างคืน",
    catAll: en ? "Cat — all sizes" : "แมว — ทุกไซส์",
    smallPetAll: en ? "Rabbit / Small Pets — all sizes" : "กระต่าย / สัตว์เล็ก — ทุกไซส์",
    billingMode: en ? "Billing type" : "ประเภทการคิดราคา",
    modeOvernight: en ? "Overnight (24 hrs)" : "ค้างคืน (24 ชม.)",
    modeDaily: en ? "Daily (7 hrs)" : "รายวัน (7 ชม.)",
    modeHourly: en ? "Hourly" : "รายชั่วโมง",
    hours: en ? "Hours" : "จำนวนชั่วโมง",
    packages: en ? "Package" : "แพ็คเกจ",
    pkg5: "5 ฟรี 1",
    pkg9: "9 ฟรี 1",
    pkg5Note: en ? "(for customers with more than 3 stays)" : "(ใช้สำหรับลูกค้าที่เข้าพักเกิน 3 ครั้งขึ้นไป)",
    stayedCount: (n: number) => (en ? "Stayed " + n + " time(s)" : "เข้าพักแล้ว " + n + " ครั้ง"),
    pkg5Locked: en ? "Available after more than 3 stays" : "ใช้ได้เมื่อเข้าพักเกิน 3 ครั้ง",
    pkgNeedsOvernight: en ? "Packages apply to overnight stays only" : "แพ็คเกจใช้ได้เฉพาะแบบค้างคืน",
    pkg5NeedNights: en ? "6+ nights needed for 1 free night" : "ต้องเข้าพัก 6 คืนขึ้นไปจึงได้คืนฟรี",
    pkg9NeedNights: en ? "10+ nights needed for 1 free night" : "ต้องเข้าพัก 10 คืนขึ้นไปจึงได้คืนฟรี",
    freeNights: (n: number) => (en ? n + " free night(s)" : "ฟรี " + n + " คืน"),
    clearPackage: en ? "No package" : "ไม่ใช้แพ็คเกจ",
    nanny: en ? "Special Nanny (Nanny)" : "พี่เลี้ยงดูแลพิเศษ (Nanny)",
    none: en ? "None" : "ไม่มี",
    regular: en ? "Regular" : "ปกติ",
    vip: "VIP",
    perNight: en ? "/night" : "/คืน",
    nightsUnit: en ? "night(s)" : "คืน",
    daysUnit: en ? "day(s)" : "วัน",
    timesUnit: en ? "time(s)" : "ครั้ง",
    qty: en ? "Qty" : "จำนวน",
    cctv: en ? "CCTV (฿100)" : "กล้องวงจรปิด (฿100)",
    medication: en ? "Medication (฿50)/med/day" : "ป้อนยา (฿50)/ยา/วัน",
    brushing: en ? "Teeth brushing" : "แปรงฟัน",
    faceWash: en ? "Face wash ฿100/time" : "ล้างหน้า ฿100/ครั้ง",
    other: en ? "Other" : "อื่นๆ",
    itemName: en ? "Item name" : "ชื่อรายการ",
    price: en ? "Price" : "ราคา",
    note: en ? "Note" : "หมายเหตุ",
    addRow: en ? "Add row" : "เพิ่มรายการ",
    removeRow: en ? "Remove row" : "ลบรายการ",
    base: en ? "Base" : "ราคา Base",
    roomSurcharge: en ? "Room" : "ห้อง",
    perUnit: (mode: BoardingBillingMode) =>
      mode === "HOURLY" ? (en ? "/hr" : "/ชั่วโมง") : mode === "DAILY" ? (en ? "/day" : "/วัน") : en ? "/night" : "/คืน",
    pricePending: en ? "Select weight tier" : "เลือกช่วงน้ำหนัก",
  };
}

const pillBase = "rounded-lg border px-3 py-2 text-center text-xs transition-colors";
const pillOn = "border-primary bg-primary/10 font-medium";
const pillOff = "hover:bg-accent";

function NumInput({
  value,
  onChange,
  min = 1,
  disabled,
  className,
  ariaLabel,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <Input
      type="number"
      inputMode="numeric"
      min={min}
      step={1}
      value={Number.isFinite(value) ? value : ""}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(e) => {
        const n = Math.floor(Number(e.target.value));
        onChange(Number.isFinite(n) ? Math.max(min, n) : min);
      }}
      className={cn("h-8 w-16 px-2 text-center tabular-nums", className)}
    />
  );
}

function priceLine(locale: string, r: { hourly: number; daily: number; overnight: number }) {
  const t = boardingText(locale);
  return (
    <div className="mt-0.5 space-y-px text-[10px] leading-tight text-muted-foreground">
      <div>
        {t.hourly} {formatBaht(r.hourly)}
      </div>
      <div>
        {t.daily} {formatBaht(r.daily)}
      </div>
      <div>
        {t.overnight} {formatBaht(r.overnight)}
      </div>
    </div>
  );
}

/** 2. น้ำหนัก — เลือกช่วงน้ำหนักสุนัข (เลือกอัตโนมัติจากน้ำหนักที่บันทึกไว้ ปรับเองได้) หรือแสดงราคาแมว/สัตว์เล็ก */
export function BoardingWeightSection({
  locale,
  pet,
  tier,
  autoTier,
  onTierChange,
}: {
  locale: string;
  pet: BoardingPetInfo | null;
  tier: DogWeightTier | null;
  autoTier: DogWeightTier | null;
  onTierChange: (tier: DogWeightTier) => void;
}) {
  const t = boardingText(locale);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Scale className="h-4 w-4" /> {t.weightTitle}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!pet ? (
          <p className="text-sm text-muted-foreground">{t.selectPetFirst}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{pet.name}</span>
              <span>·</span>
              {pet.species === "DOG" ? (
                <span>{t.petWeight(pet.weightKg)}</span>
              ) : (
                <span>{pet.species === "CAT" ? t.catAll : t.smallPetAll}</span>
              )}
            </div>
            {pet.species === "DOG" ? (
              <>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {DOG_WEIGHT_TIERS.map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => onTierChange(k)}
                      aria-pressed={tier === k}
                      className={cn(pillBase, "p-2.5", tier === k ? pillOn : pillOff)}
                    >
                      <div className="text-sm font-semibold">{TIER_RANGE[k]}</div>
                      <div className="text-[11px] text-muted-foreground">{t.tierNames[k]}</div>
                      {priceLine(locale, DOG_TIER_RATES[k])}
                    </button>
                  ))}
                </div>
                {!tier && (
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-400">{t.noWeightWarning}</p>
                )}
                {tier && autoTier && tier !== autoTier && (
                  <p className="text-xs text-muted-foreground">
                    {locale === "en" ? "Weight tier adjusted by staff" : "พนักงานปรับช่วงน้ำหนักเอง"}
                  </p>
                )}
              </>
            ) : (
              <div className={cn(pillBase, pillOn, "inline-block min-w-[12rem] p-3 text-left")}>
                <div className="text-sm font-semibold">{pet.species === "CAT" ? t.catAll : t.smallPetAll}</div>
                {priceLine(locale, pet.species === "CAT" ? CAT_RATES : SMALL_PET_RATES)}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** แบบคิดราคา (ค้างคืน / รายวัน / รายชั่วโมง) */
export function BoardingBillingModePicker({
  locale,
  mode,
  hours,
  onModeChange,
  onHoursChange,
}: {
  locale: string;
  mode: BoardingBillingMode;
  hours: number;
  onModeChange: (m: BoardingBillingMode) => void;
  onHoursChange: (h: number) => void;
}) {
  const t = boardingText(locale);
  const labels: Record<BoardingBillingMode, string> = {
    OVERNIGHT: t.modeOvernight,
    DAILY: t.modeDaily,
    HOURLY: t.modeHourly,
  };
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{t.billingMode}</Label>
      <div className="flex flex-wrap items-center gap-2">
        {(["OVERNIGHT", "DAILY", "HOURLY"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onModeChange(m)}
            aria-pressed={mode === m}
            className={cn(pillBase, "rounded-full px-4", mode === m ? pillOn : pillOff)}
          >
            {labels[m]}
          </button>
        ))}
        {mode === "HOURLY" && (
          <span className="flex items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">{t.hours}</span>
            <NumInput value={hours} onChange={onHoursChange} ariaLabel={t.hours} />
          </span>
        )}
      </div>
    </div>
  );
}

/** แพ็คเกจ 5 ฟรี 1 / 9 ฟรี 1 */
export function BoardingPackagePicker({
  locale,
  value,
  onChange,
  pastStays,
  fiveEligible,
  overnight,
  nights,
  freeUnits,
}: {
  locale: string;
  value: BoardingPackage;
  onChange: (p: BoardingPackage) => void;
  pastStays: number;
  fiveEligible: boolean;
  overnight: boolean;
  nights: number;
  freeUnits: number;
}) {
  const t = boardingText(locale);
  const fiveDisabled = !fiveEligible || !overnight;
  const nineDisabled = !overnight;
  const hint = (p: BoardingPackage) => {
    if (value !== p) return null;
    if (freeUnits > 0) return <span className="text-primary">{t.freeNights(freeUnits)}</span>;
    return <span>{p === "FIVE_FREE_ONE" ? t.pkg5NeedNights : t.pkg9NeedNights}</span>;
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Label className="flex items-center gap-1.5 text-sm font-semibold text-[#E0457B] dark:text-primary">
          <Gift className="h-4 w-4" /> {t.packages}
        </Label>
        <span className="text-xs text-muted-foreground">{t.stayedCount(pastStays)}</span>
        {value !== "NONE" && (
          <button
            type="button"
            onClick={() => onChange("NONE")}
            className="ml-auto text-xs text-muted-foreground underline-offset-2 hover:underline"
          >
            {t.clearPackage}
          </button>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <button
            type="button"
            disabled={fiveDisabled}
            onClick={() => onChange(value === "FIVE_FREE_ONE" ? "NONE" : "FIVE_FREE_ONE")}
            aria-pressed={value === "FIVE_FREE_ONE"}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
              value === "FIVE_FREE_ONE" ? pillOn : pillOff
            )}
          >
            <span
              className={cn(
                "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2",
                value === "FIVE_FREE_ONE" ? "border-primary" : "border-muted-foreground/50"
              )}
            >
              {value === "FIVE_FREE_ONE" && <span className="h-2 w-2 rounded-full bg-primary" />}
            </span>
            <span className="font-semibold">{t.pkg5}</span>
          </button>
          <p className="px-1 text-[11px] text-red-500 dark:text-red-400">
            {t.pkg5Note}{" "}
            {!fiveEligible && <span className="text-muted-foreground">· {t.pkg5Locked}</span>}
            {fiveEligible && !overnight && <span className="text-muted-foreground">· {t.pkgNeedsOvernight}</span>}
            {hint("FIVE_FREE_ONE")}
          </p>
        </div>
        <div className="space-y-1">
          <button
            type="button"
            disabled={nineDisabled}
            onClick={() => onChange(value === "NINE_FREE_ONE" ? "NONE" : "NINE_FREE_ONE")}
            aria-pressed={value === "NINE_FREE_ONE"}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
              value === "NINE_FREE_ONE" ? pillOn : pillOff
            )}
          >
            <span
              className={cn(
                "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2",
                value === "NINE_FREE_ONE" ? "border-primary" : "border-muted-foreground/50"
              )}
            >
              {value === "NINE_FREE_ONE" && <span className="h-2 w-2 rounded-full bg-primary" />}
            </span>
            <span className="font-semibold">{t.pkg9}</span>
          </button>
          <p className="px-1 text-[11px] text-muted-foreground">
            {!overnight ? t.pkgNeedsOvernight : null} {hint("NINE_FREE_ONE")}
            {overnight && nights > 0 ? null : null}
          </p>
        </div>
      </div>
    </div>
  );
}

function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex min-w-0 items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 shrink-0 rounded accent-primary"
      />
      {children}
    </label>
  );
}

function NoteInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <Input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      className="h-8 min-w-[7rem] flex-1 text-xs"
    />
  );
}

function RoundButton({ onClick, label, children }: { onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/40 text-primary transition-colors hover:bg-primary/10"
    >
      {children}
    </button>
  );
}

/** 4. บริการเสริม */
export function BoardingAddonsSection({
  locale,
  nannyType,
  onNannyChange,
  cctvRequested,
  onCctvChange,
  options,
  onOptionsChange,
  defaultUnits,
}: {
  locale: string;
  nannyType: "NONE" | "REGULAR" | "VIP";
  onNannyChange: (n: "NONE" | "REGULAR" | "VIP") => void;
  cctvRequested: boolean;
  onCctvChange: (v: boolean) => void;
  options: BoardingOptions;
  onOptionsChange: (patch: Partial<BoardingOptions>) => void;
  defaultUnits: number;
}) {
  const t = boardingText(locale);
  const meds = options.medications;
  const others = options.others;
  const setMed = (i: number, patch: Partial<BoardingOptions["medications"][number]>) =>
    onOptionsChange({ medications: meds.map((m, idx) => (idx === i ? { ...m, ...patch } : m)) });
  const setOther = (i: number, patch: Partial<BoardingOptions["others"][number]>) =>
    onOptionsChange({ others: others.map((m, idx) => (idx === i ? { ...m, ...patch } : m)) });
  const medRows = meds.length > 0 ? meds : [{ enabled: false, days: Math.max(1, defaultUnits), note: "" }];
  const otherRows = others.length > 0 ? others : [{ enabled: false, name: "", price: 0, qty: 1, note: "" }];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t.addonsTitle}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* พี่เลี้ยงดูแลพิเศษ */}
        <div className="space-y-1.5">
          <Label className="text-sm">{t.nanny}</Label>
          <div className="flex flex-wrap items-center gap-3">
            <div className="grid flex-1 grid-cols-3 gap-2 sm:max-w-md">
              {(["NONE", "REGULAR", "VIP"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onNannyChange(opt)}
                  aria-pressed={nannyType === opt}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-center text-xs transition-colors",
                    nannyType === opt ? pillOn : pillOff
                  )}
                >
                  <div>{opt === "NONE" ? t.none : opt === "REGULAR" ? t.regular : t.vip}</div>
                  {opt !== "NONE" && (
                    <div className="text-muted-foreground">
                      {formatBaht(opt === "REGULAR" ? 300 : 400)}
                      {t.perNight}
                    </div>
                  )}
                </button>
              ))}
            </div>
            {nannyType !== "NONE" && (
              <span className="flex items-center gap-1.5 text-xs">
                <span className="text-muted-foreground">{t.qty}</span>
                <NumInput
                  value={options.nannyNights}
                  onChange={(n) => onOptionsChange({ nannyNights: n })}
                  ariaLabel={t.qty}
                />
                <span>{t.nightsUnit}</span>
              </span>
            )}
          </div>
        </div>

        {/* กล้องวงจรปิด */}
        <div className="flex flex-wrap items-center gap-3 border-t pt-3">
          <div className="w-full sm:w-64">
            <Check checked={cctvRequested} onChange={onCctvChange}>
              <span>{t.cctv}</span>
            </Check>
          </div>
          <NumInput
            value={options.cctvNights}
            onChange={(n) => onOptionsChange({ cctvNights: n })}
            disabled={!cctvRequested}
            ariaLabel={t.nightsUnit}
          />
          <span className="text-xs">{t.nightsUnit}</span>
          <span className="text-xs text-muted-foreground">(16.00-10.00)</span>
        </div>

        {/* ป้อนยา */}
        <div className="space-y-2 border-t pt-3">
          {medRows.map((m, i) => (
            <div key={i} className="flex flex-wrap items-center gap-3">
              <div className="w-full sm:w-64">
                {i === 0 ? (
                  <Check
                    checked={m.enabled}
                    onChange={(v) => {
                      if (meds.length === 0) onOptionsChange({ medications: [{ ...m, enabled: v }] });
                      else setMed(i, { enabled: v });
                    }}
                  >
                    <span>{t.medication}</span>
                  </Check>
                ) : (
                  <span className="pl-6 text-sm text-muted-foreground">
                    {t.medication} #{i + 1}
                  </span>
                )}
              </div>
              <NumInput value={m.days} onChange={(n) => (meds.length === 0 ? onOptionsChange({ medications: [{ ...m, days: n }] }) : setMed(i, { days: n }))} disabled={!m.enabled} ariaLabel={t.daysUnit} />
              <span className="text-xs">{t.daysUnit}</span>
              <NoteInput
                value={m.note}
                onChange={(v) => (meds.length === 0 ? onOptionsChange({ medications: [{ ...m, note: v }] }) : setMed(i, { note: v }))}
                placeholder={t.note}
              />
              {i > 0 && (
                <RoundButton label={t.removeRow} onClick={() => onOptionsChange({ medications: meds.filter((_, idx) => idx !== i) })}>
                  <Trash2 className="h-3.5 w-3.5" />
                </RoundButton>
              )}
              {i === medRows.length - 1 && (
                <RoundButton
                  label={t.addRow}
                  onClick={() =>
                    onOptionsChange({
                      medications: [
                        ...(meds.length === 0 ? medRows : meds),
                        { enabled: true, days: Math.max(1, defaultUnits), note: "" },
                      ],
                    })
                  }
                >
                  <Plus className="h-4 w-4" />
                </RoundButton>
              )}
            </div>
          ))}
        </div>

        {/* แปรงฟัน */}
        <div className="flex flex-wrap items-center gap-3 border-t pt-3">
          <div className="w-full sm:w-40">
            <Check
              checked={options.brushing.enabled}
              onChange={(v) => onOptionsChange({ brushing: { ...options.brushing, enabled: v } })}
            >
              <span>{t.brushing}</span>
            </Check>
          </div>
          <div className="flex items-center gap-2">
            {([50, 100] as const).map((p) => (
              <button
                key={p}
                type="button"
                disabled={!options.brushing.enabled}
                onClick={() => onOptionsChange({ brushing: { ...options.brushing, price: p } })}
                aria-pressed={options.brushing.price === p}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors disabled:opacity-50",
                  options.brushing.price === p ? pillOn : pillOff
                )}
              >
                <span
                  className={cn(
                    "flex h-3.5 w-3.5 items-center justify-center rounded-full border-2",
                    options.brushing.price === p ? "border-primary" : "border-muted-foreground/50"
                  )}
                >
                  {options.brushing.price === p && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                </span>
                {formatBaht(p)}
              </button>
            ))}
          </div>
          <NumInput
            value={options.brushing.times}
            onChange={(n) => onOptionsChange({ brushing: { ...options.brushing, times: n } })}
            disabled={!options.brushing.enabled}
            ariaLabel={t.timesUnit}
          />
          <span className="text-xs">{t.timesUnit}</span>
          <NoteInput
            value={options.brushing.note}
            onChange={(v) => onOptionsChange({ brushing: { ...options.brushing, note: v } })}
            placeholder={t.note}
          />
        </div>

        {/* ล้างหน้า */}
        <div className="flex flex-wrap items-center gap-3 border-t pt-3">
          <div className="w-full sm:w-64">
            <Check
              checked={options.faceWash.enabled}
              onChange={(v) => onOptionsChange({ faceWash: { ...options.faceWash, enabled: v } })}
            >
              <span>{t.faceWash}</span>
            </Check>
          </div>
          <NumInput
            value={options.faceWash.times}
            onChange={(n) => onOptionsChange({ faceWash: { ...options.faceWash, times: n } })}
            disabled={!options.faceWash.enabled}
            ariaLabel={t.timesUnit}
          />
          <span className="text-xs">{t.timesUnit}</span>
          <NoteInput
            value={options.faceWash.note}
            onChange={(v) => onOptionsChange({ faceWash: { ...options.faceWash, note: v } })}
            placeholder={t.note}
          />
        </div>

        {/* อื่นๆ */}
        <div className="space-y-2 border-t pt-3">
          {otherRows.map((o, i) => (
            <div key={i} className="flex flex-wrap items-center gap-3">
              <div className="w-full sm:w-28">
                {i === 0 ? (
                  <Check
                    checked={o.enabled}
                    onChange={(v) => {
                      if (others.length === 0) onOptionsChange({ others: [{ ...o, enabled: v }] });
                      else setOther(i, { enabled: v });
                    }}
                  >
                    <span>{t.other}</span>
                  </Check>
                ) : (
                  <span className="pl-6 text-sm text-muted-foreground">
                    {t.other} #{i + 1}
                  </span>
                )}
              </div>
              <Input
                value={o.name}
                onChange={(e) =>
                  others.length === 0
                    ? onOptionsChange({ others: [{ ...o, name: e.target.value }] })
                    : setOther(i, { name: e.target.value })
                }
                placeholder={t.itemName}
                aria-label={t.itemName}
                disabled={!o.enabled}
                className="h-8 w-36 text-xs"
              />
              <Input
                type="number"
                min={0}
                value={o.price || ""}
                onChange={(e) => {
                  const n = Math.max(0, Math.floor(Number(e.target.value) || 0));
                  if (others.length === 0) onOptionsChange({ others: [{ ...o, price: n }] });
                  else setOther(i, { price: n });
                }}
                placeholder={t.price}
                aria-label={t.price}
                disabled={!o.enabled}
                className="h-8 w-20 text-center text-xs tabular-nums"
              />
              <NumInput
                value={o.qty}
                onChange={(n) => (others.length === 0 ? onOptionsChange({ others: [{ ...o, qty: n }] }) : setOther(i, { qty: n }))}
                disabled={!o.enabled}
                ariaLabel={t.timesUnit}
              />
              <span className="text-xs">{t.timesUnit}</span>
              <NoteInput
                value={o.note}
                onChange={(v) => (others.length === 0 ? onOptionsChange({ others: [{ ...o, note: v }] }) : setOther(i, { note: v }))}
                placeholder={t.note}
              />
              {i > 0 && (
                <RoundButton label={t.removeRow} onClick={() => onOptionsChange({ others: others.filter((_, idx) => idx !== i) })}>
                  <Trash2 className="h-3.5 w-3.5" />
                </RoundButton>
              )}
              {i === otherRows.length - 1 && (
                <RoundButton
                  label={t.addRow}
                  onClick={() =>
                    onOptionsChange({
                      others: [...(others.length === 0 ? otherRows : others), { enabled: true, name: "", price: 0, qty: 1, note: "" }],
                    })
                  }
                >
                  <Plus className="h-4 w-4" />
                </RoundButton>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
