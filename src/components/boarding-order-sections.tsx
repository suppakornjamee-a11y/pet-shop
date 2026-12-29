"use client";

import type { ReactNode } from "react";
import { Plus, Minus, Trash2, Gift, Check, X, Info, Heart } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatBaht, formatDate } from "@/lib/format";
import type { BoardingPackageBalance } from "@/lib/boarding-package";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DOG_WEIGHT_TIERS,
  NANNY_REGULAR_RATE,
  NANNY_VIP_RATE,
  CCTV_RATE,
  MEDICATION_RATE,
  FACE_WASH_RATE,
  rateKeyLabel,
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
    roomTitle: en ? "3. Room" : "3. ห้องพัก",
    addonsTitle: en ? "4. Add-on Services" : "4. บริการเสริม",
    servicesTitle: en ? "5. Services" : "5. บริการ",
    selectPetFirst: en ? "Please select a pet first to calculate the room price" : "กรุณาเลือกสัตว์เลี้ยงก่อน เพื่อคิดราคาห้องพัก",
    petWeight: (w: number | null) =>
      w == null ? (en ? "(No weight recorded)" : "(ยังไม่ได้บันทึกน้ำหนัก)") : en ? "(Last recorded weight " + w + " kg)" : "(น้ำหนักที่บันทึกล่าสุด " + w + " กิโลกรัม)",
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
    catAll: en ? "Cat (all sizes)" : "แมว (ทุกขนาดไซส์)",
    smallPetAll: en ? "Rabbit (all sizes)" : "กระต่าย (ทุกขนาดไซส์)",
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
    nanny: en ? "Special Nanny" : "พี่เลี้ยงดูแลพิเศษ",
    nannySub: en ? "Dedicated care throughout the stay" : "ดูแลใกล้ชิดตลอดการเข้าพัก",
    nannyNoneShort: en ? "None" : "ไม่มี",
    nannyRegularShort: en ? "Nanny" : "พี่เลี้ยง",
    nannyVipShort: "VIP",
    none: en ? "No Nanny" : "ไม่มีพี่เลี้ยง",
    regular: en ? "Add Nanny" : "เพิ่มพี่เลี้ยง",
    vip: en ? "Add Nanny VIP" : "เพิ่มพี่เลี้ยง VIP",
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
    stayDaily: (h: number) => (en ? "Daily (" + h + " hrs)" : "รายวัน (" + h + " ชม.)"),
    stayHourly: (h: number) => (en ? "Hourly (" + h + " hrs)" : "รายชั่วโมง (" + h + " ชม.)"),
    stayInvalid: en
      ? "Check-out must be after check-in"
      : "วัน-เวลาเช็คเอาท์ต้องอยู่หลังวัน-เวลาเช็คอิน",
    hoursShort: en ? "hrs" : "ชม.",
    lateNote: (late: "HALF" | "FULL", duration: string) =>
      en
        ? "Pick-up is " + duration + " late — " + (late === "FULL" ? "one extra full day" : "half the nightly rate") + " added"
        : "รับช้า " + duration + " (เกิน 24 ชม.) — คิดเพิ่ม" + (late === "FULL" ? "เต็มวัน" : "ครึ่งราคา"),
    cctvName: en ? "CCTV" : "กล้องวงจรปิด",
    cctvPrice: en ? "฿100/night" : "฿100/คืน",
    medName: en ? "Medication" : "ป้อนยา",
    medPrice: en ? "฿50/med/day" : "฿50/ยา/วัน",
    faceWashName: en ? "Face wash" : "ล้างหน้า",
    faceWashPrice: en ? "฿100/time" : "฿100/ครั้ง",
    addMedRow: en ? "Add medication" : "เพิ่มรายการยา",
    priceBaht: en ? "Price (฿)" : "ราคา (฿)",
    ownedPackages: en ? "Packages the customer already has" : "แพ็คเกจที่ลูกค้ามีอยู่",
    buyPackage: en ? "Buy a new package" : "ซื้อแพ็คเกจใหม่",
    usePackage: en ? "Use" : "ใช้แพ็คเกจนี้",
    usingPackage: en ? "Using" : "กำลังใช้",
    nightsLeft: (n: number, total: number) => (en ? n + " of " + total + " nights left" : "เหลือ " + n + " จาก " + total + " คืน"),
    packageExpires: (d: string) => (en ? "expires " + d : "หมดอายุ " + d),
    packageUnpaid: en ? "Not fully paid yet" : "ยังชำระเงินไม่ครบ",
    packageExpired: en ? "Expired" : "หมดอายุแล้ว",
    packageOtherRate: en ? "Different weight range" : "คนละช่วงน้ำหนัก",
    pkgInfo: en ? "Package details" : "รายละเอียดแพ็คเกจ",
    pkg9InfoTitle: en ? "Package 9 + 1 free" : "แพ็กเกจ 9 ฟรี 1",
    pkg9Info: en
      ? [
          "Can be purchased from the very first stay",
          "Equivalent to a 10% discount",
          "Can be shared when pets are in the same weight range",
          "Coupon is valid for 6 months",
          "Stay 9 times/nights and get 1 more time/night free",
        ]
      : [
          "ซื้อได้ตั้งแต่เข้าพักครั้งแรก",
          "เทียบเท่ากับส่วนลด 10%",
          "ใช้ร่วมกันได้ หากอยู่ในช่วงน้ำหนักเดียวกัน",
          "คูปองมีอายุการใช้งาน 6 เดือน",
          "เข้าพัก 9 ครั้ง/คืน รับฟรีทันทีอีก 1 ครั้ง/คืน",
        ],
    pkg5InfoTitle: en ? "Package 5 + 1 free" : "แพ็กเกจ 5 ฟรี 1",
    pkg5Info: en
      ? [
          "Sold only to customers who have stayed 3 times or more",
          "Equivalent to a ~17% discount",
          "Can be shared when pets are in the same weight range",
          "Coupon is valid for 6 months",
          "Stay 5 times/nights and get 1 more time/night free",
        ]
      : [
          "จำกัดการขายเฉพาะลูกค้าที่เคยพัก 3 ครั้งขึ้นไป",
          "เทียบเท่ากับส่วนลด ~17%",
          "ใช้ร่วมกันได้ หากอยู่ในช่วงน้ำหนักเดียวกัน",
          "คูปองมีอายุการใช้งาน 6 เดือน",
          "เข้าพัก 5 ครั้ง/คืน รับฟรีทันทีอีก 1 ครั้ง/คืน",
        ],
    pkgInfoFootnote: en
      ? "*You must choose when purchasing whether this package is for Daycare or Overnight"
      : "*จำเป็นต้องเลือกตั้งแต่ขั้นตอนการซื้อว่าแพ็กเกจนี้จะใช้สำหรับ Daycare หรือ Overnight",
    packageShareBlocked: en
      ? "Pets must be in the same weight range to share a package"
      : "สัตว์เลี้ยงต้องอยู่ในช่วงน้ำหนักเดียวกันจึงจะใช้แพ็คเกจร่วมกันได้",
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
      className={cn("h-8 w-16 px-2 text-center tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none", className)}
    />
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
        <CardTitle className="text-base">{t.weightTitle}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!pet ? (
          <p className="text-sm text-muted-foreground">{t.selectPetFirst}</p>
        ) : (
          <>
            {pet.species === "DOG" && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{pet.name}</span>
                <span>{t.petWeight(pet.weightKg)}</span>
              </div>
            )}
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
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** ใช้แพ็คเกจนี้กับการเข้าพักครั้งนี้ไม่ได้เพราะอะไร — null = ใช้ได้ (เงื่อนไขเดียวกับที่เซิร์ฟเวอร์เช็คตอนบันทึก) */
export function packageBlockedReason(
  p: BoardingPackageBalance,
  ctx: { overnight: boolean; rateKey: string | null; checkInMs: number },
  locale: string
): string | null {
  const t = boardingText(locale);
  if (!p.paid) return t.packageUnpaid;
  if (Date.parse(p.expiresAt) <= ctx.checkInMs) return t.packageExpired;
  if (p.rateKey !== ctx.rateKey) return t.packageOtherRate;
  if (!ctx.overnight) return t.pkgNeedsOvernight;
  return null;
}

/** แพ็คเกจ 5 ฟรี 1 / 9 ฟรี 1 */
export function BoardingPackagePicker({
  locale,
  value,
  onChange,
  pastStays,
  fiveEligible,
  overnight,
  freeUnits,
  shareBlocked = false,
  owned,
  usingOrderId,
  onUse,
}: {
  locale: string;
  value: BoardingPackage;
  onChange: (p: BoardingPackage) => void;
  pastStays: number;
  fiveEligible: boolean;
  overnight: boolean;
  nights: number;
  freeUnits: number;
  /** สัตว์เลี้ยงหลายตัวอยู่คนละช่วงน้ำหนัก → ใช้แพ็คเกจร่วมกันไม่ได้ */
  shareBlocked?: boolean;
  /** แพ็คเกจที่ซื้อไว้และยังมีคืนเหลือ + เหตุผลถ้าใช้กับครั้งนี้ไม่ได้ */
  owned: { pkg: BoardingPackageBalance; blocked: string | null }[];
  usingOrderId: string | null;
  onUse: (orderId: string | null) => void;
}) {
  const t = boardingText(locale);
  const fiveDisabled = !fiveEligible || !overnight || shareBlocked;
  const nineDisabled = !overnight || shareBlocked;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Label className="flex items-center gap-1.5 text-sm font-semibold text-[#E0457B] dark:text-primary">
          <Gift className="h-4 w-4" /> {t.packages}
        </Label>
        <span className="text-xs text-muted-foreground">{t.stayedCount(pastStays)}</span>
        {(value !== "NONE" || usingOrderId) && (
          <button
            type="button"
            onClick={() => {
              onChange("NONE");
              onUse(null);
            }}
            aria-label={t.clearPackage}
            title={t.clearPackage}
            className="ml-auto inline-flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-[#FFEBF2] hover:text-[#C84B7A] dark:hover:bg-primary/15 dark:hover:text-primary"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {owned.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-muted-foreground">{t.ownedPackages}</div>
          {owned.map(({ pkg, blocked }) => {
            const using = usingOrderId === pkg.orderId && !blocked;
            return (
              <button
                key={pkg.orderId}
                type="button"
                disabled={!!blocked}
                aria-pressed={using}
                onClick={() => onUse(using ? null : pkg.orderId)}
                className={cn(
                  "flex w-full flex-wrap items-center gap-x-3 gap-y-0.5 rounded-xl border px-4 py-2.5 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#E0457B]/30 disabled:cursor-not-allowed disabled:opacity-60",
                  blocked ? "border-border/60 bg-muted/30" : using ? pillOn : pillOff
                )}
              >
                <span className="font-semibold">
                  {(locale === "en" ? "Package " : "แพ็คเกจ ") + (pkg.package === "FIVE_FREE_ONE" ? t.pkg5 : t.pkg9)}
                </span>
                <span className="font-semibold text-primary tabular-nums">{t.nightsLeft(pkg.remaining, pkg.totalNights)}</span>
                <span className="text-xs text-muted-foreground">
                  {rateKeyLabel(pkg.rateKey, locale)} · {pkg.orderCode} · {t.packageExpires(formatDate(pkg.expiresAt, locale === "en" ? "en" : "th"))}
                </span>
                <span
                  className={cn(
                    "ml-auto text-xs font-semibold",
                    blocked ? "text-amber-600 dark:text-amber-400" : "text-primary"
                  )}
                >
                  {blocked ?? (using ? t.usingPackage : t.usePackage)}
                </span>
              </button>
            );
          })}
          <div className="pt-1 text-xs font-medium text-muted-foreground">{t.buyPackage}</div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <div
            className={cn(
              "flex w-full items-center rounded-xl border text-sm transition-colors",
              fiveDisabled ? "border-border/60 bg-muted/30" : (value === "FIVE_FREE_ONE" ? pillOn : pillOff)
            )}
          >
            <button
              type="button"
              disabled={fiveDisabled}
              onClick={() => onChange(value === "FIVE_FREE_ONE" ? "NONE" : "FIVE_FREE_ONE")}
              aria-pressed={value === "FIVE_FREE_ONE"}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-2.5 pl-4 pr-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#E0457B]/30 disabled:cursor-not-allowed disabled:opacity-50"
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
            <PackageInfoTip title={t.pkg5InfoTitle} items={t.pkg5Info} footnote={t.pkgInfoFootnote} label={t.pkgInfo} align="left" />
          </div>
        </div>
        <div className="space-y-1">
          <div
            className={cn(
              "flex w-full items-center rounded-xl border text-sm transition-colors",
              nineDisabled ? "border-border/60 bg-muted/30" : (value === "NINE_FREE_ONE" ? pillOn : pillOff)
            )}
          >
            <button
              type="button"
              disabled={nineDisabled}
              onClick={() => onChange(value === "NINE_FREE_ONE" ? "NONE" : "NINE_FREE_ONE")}
              aria-pressed={value === "NINE_FREE_ONE"}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-2.5 pl-4 pr-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#E0457B]/30 disabled:cursor-not-allowed disabled:opacity-50"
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
            <PackageInfoTip title={t.pkg9InfoTitle} items={t.pkg9Info} footnote={t.pkgInfoFootnote} label={t.pkgInfo} align="right" />
          </div>
        </div>
      </div>
      {shareBlocked && (
        <p className="px-1 text-[11px] font-medium text-amber-600 dark:text-amber-400" role="alert">
          {t.packageShareBlocked}
        </p>
      )}
    </div>
  );
}

/** ปุ่มวงกลม ⓘ ในแพ็คเกจ — เอาเมาส์ชี้หรือโฟกัสแล้วแสดงรายละเอียดแพ็คเกจ (กดแล้วไม่เปลี่ยนการเลือกแพ็คเกจ) */
function PackageInfoTip({
  title,
  items,
  footnote,
  label,
  align,
}: {
  title: string;
  items: string[];
  footnote: string;
  label: string;
  align: "left" | "right";
}) {
  return (
    <span className="group/pkginfo relative mr-3 inline-flex shrink-0">
      <button
        type="button"
        aria-label={label + ": " + title}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[#C84B7A] outline-none transition-colors hover:bg-[#FFEBF2] focus-visible:ring-2 focus-visible:ring-[#E0457B]/30 dark:text-primary dark:hover:bg-primary/15"
      >
        <Info className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
      </button>
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none invisible absolute bottom-full z-50 mb-2 w-72 max-w-[80vw] rounded-xl border border-[#F6CBDA] bg-white p-3 text-left text-xs font-normal text-gray-700 opacity-0 shadow-[0_8px_24px_rgba(200,75,122,0.16)] transition-opacity group-hover/pkginfo:visible group-hover/pkginfo:opacity-100 group-focus-within/pkginfo:visible group-focus-within/pkginfo:opacity-100 dark:border-border dark:bg-popover dark:text-popover-foreground",
          align === "right" ? "right-0" : "left-0 sm:left-auto sm:right-0"
        )}
      >
        <span className="mb-1.5 block text-sm font-semibold text-[#C84B7A] dark:text-primary">{title}</span>
        <span className="block space-y-1">
          {items.map((line) => (
            <span key={line} className="flex gap-1.5">
              <span aria-hidden="true" className="text-[#E0457B] dark:text-primary">•</span>
              <span>{line}</span>
            </span>
          ))}
        </span>
        <span className="mt-2 block text-[11px] text-muted-foreground">{footnote}</span>
      </span>
    </span>
  );
}

const addonFieldCls =
  "h-9 rounded-xl border-[#F2D5E0] bg-white text-xs shadow-none focus-visible:border-[#E0457B] focus-visible:ring-[#E0457B]/15 dark:border-border dark:bg-background";

/** การ์ดบริการเสริม 1 รายการ — ยังไม่เลือก = แถวเดียวเรียบ ๆ, เลือกแล้ว = กางตัวเลือกด้านล่าง */
function AddonCard({
  checked,
  onToggle,
  name,
  price,
  meta,
  subtotal,
  children,
}: {
  checked: boolean;
  onToggle: (v: boolean) => void;
  name: string;
  price?: string;
  meta?: string;
  subtotal?: number;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "py-3 transition-colors",
        checked && "-mx-3 rounded-xl bg-[#FFF8FA] px-3 dark:bg-primary/8"
      )}
    >
      <div
        role="checkbox"
        aria-checked={checked}
        tabIndex={0}
        onClick={() => onToggle(!checked)}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            onToggle(!checked);
          }
        }}
        className="flex cursor-pointer items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[#E0457B]/30"
      >
        <span
          aria-hidden="true"
          className={cn(
            "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-colors",
            checked
              ? "border-[#E0457B] bg-[#E0457B] text-white"
              : "border-gray-300 bg-white dark:border-border dark:bg-background"
          )}
        >
          {checked && <Check className="h-3 w-3" strokeWidth={3} />}
        </span>
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span
            className={cn(
              "text-sm transition-colors",
              checked ? "font-semibold text-gray-900 dark:text-foreground" : "font-medium text-gray-700 dark:text-foreground/90"
            )}
          >
            {name}
          </span>
          {(price || meta) && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {[price, meta].filter(Boolean).join(" · ")}
            </span>
          )}
        </span>
        {checked && subtotal != null && subtotal > 0 && (
          <span className="shrink-0 text-sm font-semibold text-[#C84B7A] tabular-nums dark:text-primary">
            {formatBaht(subtotal)}
          </span>
        )}
      </div>
      {checked && children && <div className="mt-2.5 space-y-2.5 pl-[30px]">{children}</div>}
    </div>
  );
}

/** ปุ่ม - / ตัวเลข / + ในกรอบแคปซูลสีขาว (พิมพ์ตัวเลขเองได้) */
function QtyStepper({
  value,
  onChange,
  unit,
  ariaLabel,
}: {
  value: number;
  onChange: (n: number) => void;
  unit: string;
  ariaLabel?: string;
}) {
  const v = Number.isFinite(value) ? value : 1;
  const btn =
    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#C84B7A] transition-colors hover:bg-[#FFF3F7] disabled:opacity-40 disabled:hover:bg-transparent dark:text-primary dark:hover:bg-primary/15";
  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-flex items-center rounded-full border border-[#F3D5E1] bg-white p-0.5 dark:border-border dark:bg-background">
        <button type="button" className={btn} onClick={() => onChange(Math.max(1, v - 1))} disabled={v <= 1} aria-label="-">
          <Minus className="h-3.5 w-3.5" />
        </button>
        <NumInput
          value={v}
          onChange={onChange}
          ariaLabel={ariaLabel ?? unit}
          className="h-8 w-10 rounded-none border-0 bg-transparent px-0 text-sm font-semibold shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
        <button type="button" className={btn} onClick={() => onChange(v + 1)} aria-label="+">
          <Plus className="h-3.5 w-3.5" />
        </button>
      </span>
      <span className="text-xs text-muted-foreground">{unit}</span>
    </span>
  );
}

function AddonNoteInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <Input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      className={cn(addonFieldCls, "min-w-[8rem] flex-1")}
    />
  );
}

function RemoveRowButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-500/10"
    >
      <Trash2 className="h-4 w-4" />
    </button>
  );
}

function AddRowButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#F3D5E1] bg-[#FFF3F7] px-3 text-xs font-medium text-[#C84B7A] transition-colors hover:border-[#E0457B]/50 hover:bg-[#FFEBF2] dark:border-primary/30 dark:bg-primary/10 dark:text-primary"
    >
      <Plus className="h-3.5 w-3.5" />
      {label}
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

  // การ์ด "เปิด" เมื่อมีอย่างน้อย 1 แถวที่เปิดใช้ (ตรงกับที่ระบบคิดเงิน) — ออเดอร์เดิมที่บันทึกไว้จึงกางออกพร้อมค่าที่บันทึก
  const medOn = medRows.some((m) => m.enabled);
  const otherOn = otherRows.some((o) => o.enabled);
  const toggleMeds = (v: boolean) =>
    onOptionsChange({ medications: (meds.length === 0 ? medRows : meds).map((m) => ({ ...m, enabled: v })) });
  const toggleOthers = (v: boolean) =>
    onOptionsChange({ others: (others.length === 0 ? otherRows : others).map((o) => ({ ...o, enabled: v })) });

  const nannyRate = nannyType === "VIP" ? NANNY_VIP_RATE : NANNY_REGULAR_RATE;
  const cctvTotal = CCTV_RATE * Math.max(1, options.cctvNights);
  const medTotal = medRows.reduce((s, m) => (m.enabled ? s + MEDICATION_RATE * Math.max(1, m.days) : s), 0);
  const brushTotal = options.brushing.price * Math.max(1, options.brushing.times);
  const faceTotal = FACE_WASH_RATE * Math.max(1, options.faceWash.times);
  // ตรงกับเงื่อนไขคิดเงินใน computeBoarding: ต้องเปิดใช้ + มีชื่อ + ราคา > 0 + จำนวน >= 1
  const otherTotal = otherRows.reduce(
    (s, o) => (o.enabled && o.name.trim() && o.price > 0 && o.qty >= 1 ? s + o.price * o.qty : s),
    0
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t.addonsTitle}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* พี่เลี้ยงดูแลพิเศษ */}
        <div className="rounded-2xl border border-[#F3D5E1] bg-[#FFFBFD] px-4 py-3.5 dark:border-border dark:bg-card/60">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFEBF2] text-[#C84B7A] dark:bg-primary/15 dark:text-primary"
              >
                <Heart className="h-4 w-4" strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <Label className="block text-sm font-semibold text-gray-900 dark:text-foreground">
                  {t.nanny}
                </Label>
                <p className="text-xs text-muted-foreground">{t.nannySub}</p>
              </div>
            </div>
            <div
              role="radiogroup"
              aria-label={t.nanny}
              className="inline-flex flex-wrap items-center gap-1 rounded-full bg-[#F8EFF3] p-1 dark:bg-muted/60"
            >
              {(["NONE", "REGULAR", "VIP"] as const).map((opt) => {
                const active = nannyType === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onNannyChange(opt)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs whitespace-nowrap transition-all",
                      active
                        ? "bg-white font-semibold text-[#C84B7A] shadow-[0_1px_3px_rgba(0,0,0,0.08)] dark:bg-background dark:text-primary"
                        : "font-medium text-gray-600 hover:text-gray-900 dark:text-muted-foreground dark:hover:text-foreground"
                    )}
                  >
                    <span>
                      {opt === "NONE"
                        ? t.nannyNoneShort
                        : opt === "REGULAR"
                          ? t.nannyRegularShort
                          : t.nannyVipShort}
                    </span>
                    {opt !== "NONE" && (
                      <span
                        className={cn(
                          "text-[11px] tabular-nums",
                          active ? "text-[#C84B7A]/80 dark:text-primary/80" : "text-muted-foreground"
                        )}
                      >
                        {formatBaht(opt === "REGULAR" ? NANNY_REGULAR_RATE : NANNY_VIP_RATE)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          {nannyType !== "NONE" && (
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F4E8ED] pt-3 dark:border-border/50">
              <span className="text-xs text-muted-foreground sm:pl-12">{t.qty}</span>
              <span className="flex items-center gap-3">
                <QtyStepper
                  value={options.nannyNights}
                  onChange={(n) => onOptionsChange({ nannyNights: n })}
                  unit={t.nightsUnit}
                  ariaLabel={t.qty}
                />
                <span className="text-sm font-semibold text-[#C84B7A] tabular-nums dark:text-primary">
                  {formatBaht(nannyRate * Math.max(1, options.nannyNights))}
                </span>
              </span>
            </div>
          )}
        </div>

        <div className="divide-y divide-[#F4E8ED] border-t border-[#F4E8ED] dark:divide-border/50 dark:border-border/50">
          {/* กล้องวงจรปิด */}
          <AddonCard
            checked={cctvRequested}
            onToggle={onCctvChange}
            name={t.cctvName}
            meta="(16.00-10.00)"
            subtotal={cctvTotal}
          >
            <div className="flex flex-wrap items-center gap-2">
              <QtyStepper
                value={options.cctvNights}
                onChange={(n) => onOptionsChange({ cctvNights: n })}
                unit={t.nightsUnit}
              />
              <AddonNoteInput
                value={options.cctvNote}
                onChange={(v) => onOptionsChange({ cctvNote: v })}
                placeholder={t.note}
              />
            </div>
          </AddonCard>

          {/* ป้อนยา */}
          <AddonCard
            checked={medOn}
            onToggle={toggleMeds}
            name={t.medName}
            subtotal={medTotal}
          >
            {medRows.map((m, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                {medRows.length > 1 && (
                  <span className="w-6 shrink-0 text-xs font-medium text-[#C84B7A] dark:text-primary">#{i + 1}</span>
                )}
                <QtyStepper
                  value={m.days}
                  onChange={(n) => (meds.length === 0 ? onOptionsChange({ medications: [{ ...m, days: n }] }) : setMed(i, { days: n }))}
                  unit={t.daysUnit}
                />
                <AddonNoteInput
                  value={m.note}
                  onChange={(v) => (meds.length === 0 ? onOptionsChange({ medications: [{ ...m, note: v }] }) : setMed(i, { note: v }))}
                  placeholder={t.note}
                />
                {i > 0 && (
                  <RemoveRowButton
                    label={t.removeRow}
                    onClick={() => onOptionsChange({ medications: meds.filter((_, idx) => idx !== i) })}
                  />
                )}
              </div>
            ))}
            <AddRowButton
              label={t.addMedRow}
              onClick={() =>
                onOptionsChange({
                  medications: [
                    ...(meds.length === 0 ? medRows : meds),
                    { enabled: true, days: Math.max(1, defaultUnits), note: "" },
                  ],
                })
              }
            />
          </AddonCard>

          {/* แปรงฟัน */}
          <AddonCard
            checked={options.brushing.enabled}
            onToggle={(v) => onOptionsChange({ brushing: { ...options.brushing, enabled: v } })}
            name={t.brushing}
            subtotal={brushTotal}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full border border-[#F3D5E1] bg-white p-0.5 dark:border-border dark:bg-background">
                {([50, 100] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onOptionsChange({ brushing: { ...options.brushing, price: p } })}
                    aria-pressed={options.brushing.price === p}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-semibold tabular-nums transition-colors",
                      options.brushing.price === p
                        ? "bg-[#E0457B] text-white shadow-sm"
                        : "text-muted-foreground hover:text-[#C84B7A]"
                    )}
                  >
                    {formatBaht(p)}
                  </button>
                ))}
              </span>
              <QtyStepper
                value={options.brushing.times}
                onChange={(n) => onOptionsChange({ brushing: { ...options.brushing, times: n } })}
                unit={t.timesUnit}
              />
              <AddonNoteInput
                value={options.brushing.note}
                onChange={(v) => onOptionsChange({ brushing: { ...options.brushing, note: v } })}
                placeholder={t.note}
              />
            </div>
          </AddonCard>

          {/* ล้างหน้า */}
          <AddonCard
            checked={options.faceWash.enabled}
            onToggle={(v) => onOptionsChange({ faceWash: { ...options.faceWash, enabled: v } })}
            name={t.faceWashName}
            subtotal={faceTotal}
          >
            <div className="flex flex-wrap items-center gap-2">
              <QtyStepper
                value={options.faceWash.times}
                onChange={(n) => onOptionsChange({ faceWash: { ...options.faceWash, times: n } })}
                unit={t.timesUnit}
              />
              <AddonNoteInput
                value={options.faceWash.note}
                onChange={(v) => onOptionsChange({ faceWash: { ...options.faceWash, note: v } })}
                placeholder={t.note}
              />
            </div>
          </AddonCard>

          {/* อื่นๆ */}
          <AddonCard checked={otherOn} onToggle={toggleOthers} name={t.other} subtotal={otherTotal}>
            {otherRows.map((o, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <Input
                  value={o.name}
                  onChange={(e) =>
                    others.length === 0
                      ? onOptionsChange({ others: [{ ...o, name: e.target.value }] })
                      : setOther(i, { name: e.target.value })
                  }
                  placeholder={t.itemName}
                  aria-label={t.itemName}
                  className={cn(addonFieldCls, "min-w-[8rem] flex-1")}
                />
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={o.price || ""}
                  onChange={(e) => {
                    const n = Math.max(0, Math.floor(Number(e.target.value) || 0));
                    if (others.length === 0) onOptionsChange({ others: [{ ...o, price: n }] });
                    else setOther(i, { price: n });
                  }}
                  placeholder={t.priceBaht}
                  aria-label={t.priceBaht}
                  className={cn(addonFieldCls, "w-24 text-center tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none")}
                />
                <QtyStepper
                  value={o.qty}
                  onChange={(n) => (others.length === 0 ? onOptionsChange({ others: [{ ...o, qty: n }] }) : setOther(i, { qty: n }))}
                  unit={t.timesUnit}
                />
                <AddonNoteInput
                  value={o.note}
                  onChange={(v) => (others.length === 0 ? onOptionsChange({ others: [{ ...o, note: v }] }) : setOther(i, { note: v }))}
                  placeholder={t.note}
                />
                {i > 0 && (
                  <RemoveRowButton
                    label={t.removeRow}
                    onClick={() => onOptionsChange({ others: others.filter((_, idx) => idx !== i) })}
                  />
                )}
              </div>
            ))}
            <AddRowButton
              label={t.addRow}
              onClick={() =>
                onOptionsChange({
                  others: [...(others.length === 0 ? otherRows : others), { enabled: true, name: "", price: 0, qty: 1, note: "" }],
                })
              }
            />
          </AddonCard>
        </div>
      </CardContent>
    </Card>
  );
}
