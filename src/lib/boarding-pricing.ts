/**
 * ราคาค่าห้องพักโรงแรมสัตว์เลี้ยง (Pawsome Space) — คิดตามชนิดสัตว์ + น้ำหนัก (เฉพาะสุนัข)
 * ใช้ร่วมกันทั้งฝั่งหน้าจอ (order-form.tsx) และฝั่งเซิร์ฟเวอร์ (order-plan.ts) เพื่อให้ยอดตรงกัน 100%
 */

export type PetSpecies = "DOG" | "CAT" | "SMALL_PET";
export type DogWeightTier = "SMALL" | "MEDIUM" | "LARGE" | "XLARGE";
export type BoardingBillingMode = "OVERNIGHT" | "DAILY" | "HOURLY";
export type BoardingPackage = "NONE" | "FIVE_FREE_ONE" | "NINE_FREE_ONE";

export type BoardingRates = { hourly: number; daily: number; overnight: number };

export const DOG_WEIGHT_TIERS: DogWeightTier[] = ["SMALL", "MEDIUM", "LARGE", "XLARGE"];

export const DOG_TIER_RATES: Record<DogWeightTier, BoardingRates> = {
  SMALL: { hourly: 70, daily: 250, overnight: 450 }, // 0 - 9.9 kg
  MEDIUM: { hourly: 110, daily: 290, overnight: 490 }, // 10 - 15.9 kg
  LARGE: { hourly: 210, daily: 390, overnight: 590 }, // 16 - 25.9 kg
  XLARGE: { hourly: 310, daily: 490, overnight: 690 }, // 26 - 50 kg
};

export const CAT_RATES: BoardingRates = { hourly: 70, daily: 200, overnight: 350 };
export const SMALL_PET_RATES: BoardingRates = { hourly: 50, daily: 150, overnight: 250 };

export const NANNY_REGULAR_RATE = 300; // ต่อคืน
export const NANNY_VIP_RATE = 400; // ต่อคืน
export const CCTV_RATE = 100; // ต่อคืน
export const MEDICATION_RATE = 50; // ต่อยา ต่อวัน
export const FACE_WASH_RATE = 100; // ต่อครั้ง
export const BRUSHING_PRICES = [50, 100] as const;

/** แพ็คเกจ 5 ฟรี 1 ใช้ได้เมื่อลูกค้าเข้าพักมาแล้ว "เกิน 3 ครั้ง" */
export const FIVE_FREE_ONE_MIN_PAST_STAYS = 3;

export function isDogWeightTier(v: unknown): v is DogWeightTier {
  return v === "SMALL" || v === "MEDIUM" || v === "LARGE" || v === "XLARGE";
}

/** ช่วงน้ำหนักสุนัขจากน้ำหนักที่บันทึกไว้ — < 10 / < 16 / < 26 / >= 26 */
export function dogTierFromWeight(weightKg: number | null | undefined): DogWeightTier | null {
  if (weightKg == null || !Number.isFinite(weightKg) || weightKg <= 0) return null;
  if (weightKg < 10) return "SMALL";
  if (weightKg < 16) return "MEDIUM";
  if (weightKg < 26) return "LARGE";
  return "XLARGE";
}

export function boardingRatesFor(species: PetSpecies, tier: DogWeightTier | null): BoardingRates | null {
  if (species === "CAT") return CAT_RATES;
  if (species === "SMALL_PET") return SMALL_PET_RATES;
  return tier ? DOG_TIER_RATES[tier] : null;
}

/** ระยะเวลาเข้าพักวันเดียวกันตั้งแต่กี่ชั่วโมงขึ้นไป → คิดแบบ "รายวัน" (ต่ำกว่านั้นคิด "รายชั่วโมง") */
export const DAILY_MIN_HOURS = 7;

/** ราคาค้างคืน 1 คืน = 24 ชม. นับจากเวลาเช็คอิน — รับช้าเกินเวลานี้ (นาที) จึงเริ่มคิดเพิ่ม */
export const LATE_GRACE_MINUTES = 30;
/** รับช้าไม่เกินกี่ชั่วโมงคิดเพิ่มครึ่งราคา — เกินกว่านี้คิดเพิ่มเต็มวัน */
export const LATE_HALF_DAY_HOURS = 12;

/** ค่าฝากเกินเวลาแบบค้างคืน: NONE = ไม่คิด, HALF = ครึ่งราคาต่อคืน, FULL = เต็มราคาต่อคืน */
export type LateCheckout = "NONE" | "HALF" | "FULL";

export function lateCheckoutFor(lateMinutes: number): LateCheckout {
  if (lateMinutes <= LATE_GRACE_MINUTES) return "NONE";
  return lateMinutes <= LATE_HALF_DAY_HOURS * 60 ? "HALF" : "FULL";
}

export type BoardingStayDetection =
  | {
      ok: true;
      billingMode: BoardingBillingMode;
      nights: number;
      hours: number;
      /** นาทีที่รับช้ากว่าเวลาครบคืนสุดท้าย (เฉพาะค้างคืน) */
      lateMinutes: number;
      late: LateCheckout;
    }
  | { ok: false; reason: "INVALID" | "CHECKOUT_NOT_AFTER_CHECKIN" };

function calendarDayDiff(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}

/**
 * ตรวจแบบคิดราคาอัตโนมัติจากวัน-เวลาเช็คอิน → เช็คเอาท์ (เวลาไทย +07:00 เหมือน buildSlotDate)
 * - คนละวัน (เช็คเอาท์หลังเช็คอิน) → ค้างคืน, nights = จำนวนวันที่ต่างกัน
 *   แต่ละคืนครอบคลุม 24 ชม. จากเวลาเช็คอิน เกินจากนั้นคิดเพิ่มตาม lateCheckoutFor
 *   เช่น ส่ง 13:00 รับ 14:00 วันถัดไป = 1 คืน + ครึ่งราคา / ส่ง 9:00 รับ 22:00 วันถัดไป = 1 คืน + เต็มวัน
 * - วันเดียวกัน → ปัดชั่วโมงขึ้น: >= 7 ชม. = รายวัน, < 7 ชม. = รายชั่วโมง (nights = 0)
 * - เวลาเช็คเอาท์ไม่อยู่หลังเช็คอิน → ไม่ถูกต้อง
 * ใช้ร่วมกันทั้งฝั่งหน้าจอ (order-form.tsx) และฝั่งเซิร์ฟเวอร์ (order-plan.ts)
 */
export function detectBoardingStay(
  checkInDate: string,
  checkInTime: string,
  checkOutDate: string,
  checkOutTime: string,
): BoardingStayDetection {
  const ci = Date.parse(checkInDate + "T" + checkInTime + ":00+07:00");
  const co = Date.parse(checkOutDate + "T" + checkOutTime + ":00+07:00");
  if (!Number.isFinite(ci) || !Number.isFinite(co)) return { ok: false, reason: "INVALID" };
  if (checkOutDate > checkInDate) {
    if (co <= ci) return { ok: false, reason: "CHECKOUT_NOT_AFTER_CHECKIN" };
    const nights = Math.max(1, calendarDayDiff(checkInDate, checkOutDate));
    const lateMinutes = Math.max(0, Math.round((co - ci) / 60_000) - nights * 24 * 60);
    return {
      ok: true,
      billingMode: "OVERNIGHT",
      nights,
      hours: 0,
      lateMinutes,
      late: lateCheckoutFor(lateMinutes),
    };
  }
  if (checkOutDate < checkInDate || co <= ci) return { ok: false, reason: "CHECKOUT_NOT_AFTER_CHECKIN" };
  const hours = Math.max(1, Math.ceil((co - ci) / 3_600_000));
  return { ok: true, billingMode: hours >= DAILY_MIN_HOURS ? "DAILY" : "HOURLY", nights: 0, hours, lateMinutes: 0, late: "NONE" };
}

export function rateForMode(rates: BoardingRates, mode: BoardingBillingMode): number {
  return mode === "HOURLY" ? rates.hourly : mode === "DAILY" ? rates.daily : rates.overnight;
}

export type MedicationRow = { enabled: boolean; days: number; note: string };
export type BrushingAddon = { enabled: boolean; price: 50 | 100; times: number; note: string };
export type FaceWashAddon = { enabled: boolean; times: number; note: string };
export type OtherAddonRow = { enabled: boolean; name: string; price: number; qty: number; note: string };
/** สัตว์เลี้ยงตัวที่ 2 ขึ้นไปที่เข้าพักในห้องเดียวกัน (ตัวแรกเก็บใน Order.petId ตามเดิม) */
export type BoardingExtraPet = { petId: string; weightTier: DogWeightTier | null };

/** ออเดอร์นี้ "ซื้อ" แพ็คเกจ — ฝั่งเซิร์ฟเวอร์เป็นคนใส่เสมอ (ดู src/lib/boarding-package.ts) */
export type BoardingPackageSale = { nights: number; rateKey: string; surcharge: number };
/** ออเดอร์นี้ "ใช้" คืนจากแพ็คเกจที่ซื้อไว้ในออเดอร์ orderId */
export type BoardingPackageUse = { orderId: string; nights: number };

export type BoardingOptions = {
  billingMode: BoardingBillingMode;
  hours: number;
  weightTier: DogWeightTier | null;
  package: BoardingPackage;
  nannyNights: number;
  cctvNights: number;
  cctvNote: string;
  medications: MedicationRow[];
  brushing: BrushingAddon;
  faceWash: FaceWashAddon;
  others: OtherAddonRow[];
  extraPets: BoardingExtraPet[];
  packageSale: BoardingPackageSale | null;
  packageUse: BoardingPackageUse | null;
};

export function defaultBoardingOptions(stayUnits = 1): BoardingOptions {
  const n = Math.max(1, stayUnits);
  return {
    billingMode: "OVERNIGHT",
    hours: 1,
    weightTier: null,
    package: "NONE",
    nannyNights: n,
    cctvNights: n,
    cctvNote: "",
    medications: [],
    brushing: { enabled: false, price: 50, times: 1, note: "" },
    faceWash: { enabled: false, times: 1, note: "" },
    others: [],
    extraPets: [],
    packageSale: null,
    packageUse: null,
  };
}

const toInt = (v: unknown, fallback: number, min = 0) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.floor(n));
};
const toStr = (v: unknown) => (typeof v === "string" ? v.slice(0, 200) : "");

/** อ่านค่า boardingOptions ที่บันทึกไว้ (Json) หรือที่ส่งมาจากฟอร์ม ให้เป็นรูปแบบมาตรฐานเสมอ */
export function normalizeBoardingOptions(raw: unknown, stayUnits = 1): BoardingOptions {
  const d = defaultBoardingOptions(stayUnits);
  if (!raw || typeof raw !== "object") return d;
  const o = raw as Record<string, unknown>;
  const mode = o.billingMode;
  const pkg = o.package;
  const brushing = (o.brushing ?? {}) as Record<string, unknown>;
  const faceWash = (o.faceWash ?? {}) as Record<string, unknown>;
  const sale = (o.packageSale ?? {}) as Record<string, unknown>;
  const use = (o.packageUse ?? {}) as Record<string, unknown>;
  return {
    billingMode: mode === "DAILY" || mode === "HOURLY" ? mode : "OVERNIGHT",
    hours: toInt(o.hours, 1, 1),
    weightTier: isDogWeightTier(o.weightTier) ? o.weightTier : null,
    package: pkg === "FIVE_FREE_ONE" || pkg === "NINE_FREE_ONE" ? pkg : "NONE",
    nannyNights: toInt(o.nannyNights, d.nannyNights, 1),
    cctvNights: toInt(o.cctvNights, d.cctvNights, 1),
    cctvNote: toStr(o.cctvNote),
    medications: Array.isArray(o.medications)
      ? o.medications.slice(0, 20).map((m) => {
          const r = (m ?? {}) as Record<string, unknown>;
          return { enabled: r.enabled !== false, days: toInt(r.days, 1, 1), note: toStr(r.note) };
        })
      : [],
    brushing: {
      enabled: brushing.enabled === true,
      price: Number(brushing.price) === 100 ? 100 : 50,
      times: toInt(brushing.times, 1, 1),
      note: toStr(brushing.note),
    },
    faceWash: {
      enabled: faceWash.enabled === true,
      times: toInt(faceWash.times, 1, 1),
      note: toStr(faceWash.note),
    },
    others: Array.isArray(o.others)
      ? o.others.slice(0, 20).map((m) => {
          const r = (m ?? {}) as Record<string, unknown>;
          return {
            enabled: r.enabled !== false,
            name: toStr(r.name),
            price: toInt(r.price, 0, 0),
            qty: toInt(r.qty, 1, 1),
            note: toStr(r.note),
          };
        })
      : [],
    extraPets: Array.isArray(o.extraPets)
      ? o.extraPets.slice(0, 10).flatMap((m) => {
          const r = (m ?? {}) as Record<string, unknown>;
          const petId = typeof r.petId === "string" ? r.petId.trim() : "";
          return petId ? [{ petId, weightTier: isDogWeightTier(r.weightTier) ? r.weightTier : null }] : [];
        })
      : [],
    packageSale:
      typeof sale.rateKey === "string" && sale.rateKey && toInt(sale.nights, 0) > 0
        ? { nights: toInt(sale.nights, 0), rateKey: sale.rateKey, surcharge: toInt(sale.surcharge, 0) }
        : null,
    packageUse:
      typeof use.orderId === "string" && use.orderId ? { orderId: use.orderId, nights: toInt(use.nights, 0) } : null,
  };
}

/** "เรทน้ำหนัก" ของสัตว์เลี้ยง 1 ตัว ใช้เช็คว่าสัตว์หลายตัวอยู่เรทเดียวกันไหม (แชร์แพ็คเกจได้เฉพาะเรทเดียวกัน) */
export function boardingRateKey(
  species: PetSpecies,
  weightKg: number | null | undefined,
  weightTier: DogWeightTier | null | undefined
): string | null {
  if (species === "CAT") return "CAT";
  if (species === "SMALL_PET") return "SMALL_PET";
  const tier = weightTier ?? dogTierFromWeight(weightKg);
  return tier ? "DOG:" + tier : null;
}

/** ชื่อเรทแบบอ่านง่าย เช่น "สุนัข 10-15.9 กก." — ใช้บอกว่าแพ็คเกจใช้กับสัตว์เลี้ยงแบบไหน */
export function rateKeyLabel(rateKey: string, locale: string): string {
  const en = locale === "en";
  if (rateKey === "CAT") return en ? "Cat" : "แมว";
  if (rateKey === "SMALL_PET") return en ? "Rabbit" : "กระต่าย";
  const ranges: Record<string, string> = { SMALL: "0-9.9", MEDIUM: "10-15.9", LARGE: "16-25.9", XLARGE: "26-50" };
  const range = ranges[rateKey.replace("DOG:", "")];
  return (en ? "Dog" : "สุนัข") + (range ? " " + range + (en ? " kg" : " กก.") : "");
}

/** ทุกตัวอยู่เรทเดียวกันไหม — ถ้ามีตัวไหนยังไม่รู้เรท (สุนัขยังไม่ระบุน้ำหนัก) ถือว่ายังแชร์ไม่ได้ */
export function sameBoardingRateTier(keys: (string | null)[]): boolean {
  if (keys.length <= 1) return true;
  if (keys.some((k) => !k)) return false;
  return keys.every((k) => k === keys[0]);
}

export type BoardingLine = {
  key: string;
  refId: string;
  itemType: "ROOM" | "SERVICE";
  name: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  /** ข้อความอธิบายใต้ชื่อในสรุปออเดอร์ */
  detail?: string;
};

export type BoardingCalcInput = {
  species: PetSpecies | null;
  petWeightKg: number | null;
  options: BoardingOptions;
  nannyType: "NONE" | "REGULAR" | "VIP";
  cctvRequested: boolean;
  roomName: string;
  roomId: string;
  /** ค่าห้องเพิ่มจากราคา Base (Room.pricePerNight เช่น VIP 200 / VVIP 300) */
  roomSurcharge: number;
  /** จำนวนคืน (ค้างคืน) หรือจำนวนวัน (รายวัน) */
  stayUnits: number;
  /** จำนวนออเดอร์ฝากเลี้ยงที่ชำระเงินครบแล้วและไม่ถูกยกเลิก — ใช้ปลดล็อกแพ็คเกจ 5 ฟรี 1 */
  pastBoardingStays: number;
  /** ค่าฝากเกินเวลา จาก detectBoardingStay (มีผลเฉพาะแบบค้างคืน) */
  late: LateCheckout;
  lateMinutes: number;
  /** ใช้คืนจากแพ็คเกจที่ซื้อไว้ (ตรวจสิทธิ์มาแล้ว) — surcharge = ค่าห้องเพิ่มที่รวมในราคาแพ็คเกจตอนซื้อ */
  packageCredit?: { orderCode: string; remaining: number; surcharge: number } | null;
};

/** แพ็คเกจซื้อเหมา: จ่าย paid คืน พักได้ paid + 1 คืน — ราคา = ราคาต่อคืนตามน้ำหนัก × paid */
export const BOARDING_PACKAGES: Record<Exclude<BoardingPackage, "NONE">, { paid: number; label: string }> = {
  FIVE_FREE_ONE: { paid: 5, label: "แพ็คเกจ 5 ฟรี 1" },
  NINE_FREE_ONE: { paid: 9, label: "แพ็คเกจ 9 ฟรี 1" },
};

/** "1 ชม." / "1 ชม. 30 นาที" / "45 นาที" */
export function lateDurationText(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h > 0 ? h + " ชม." : "", m > 0 ? m + " นาที" : ""].filter(Boolean).join(" ");
}

export type BoardingCalcResult = {
  tier: DogWeightTier | null;
  rates: BoardingRates | null;
  baseRate: number;
  surcharge: number;
  effectiveRate: number;
  quantity: number;
  roomTotal: number;
  packageApplied: BoardingPackage;
  freeUnits: number;
  /** จำนวนคืนที่คิดเงินจากแพ็คเกจ (0 = ไม่ได้ใช้แพ็คเกจ) */
  packagePaidNights: number;
  /** จำนวนคืนที่ตัดจากแพ็คเกจที่ซื้อไว้ก่อนหน้า */
  packageUsedNights: number;
  /** ค่าฝากเกินเวลา (บาท) */
  lateFee: number;
  fiveFreeOneEligible: boolean;
  lines: BoardingLine[];
  total: number;
  /** ปัญหาที่ทำให้ยังคิดราคาไม่ได้ */
  problem: "NO_PET" | "NO_WEIGHT_TIER" | null;
};

const baht = (n: number) => "฿" + n.toLocaleString("en-US");

export function computeBoarding(input: BoardingCalcInput): BoardingCalcResult {
  const { options, species } = input;
  const mode = options.billingMode;
  const tier =
    species === "DOG" ? (options.weightTier ?? dogTierFromWeight(input.petWeightKg)) : null;
  const rates = species ? boardingRatesFor(species, tier) : null;
  const problem: BoardingCalcResult["problem"] = !species ? "NO_PET" : !rates ? "NO_WEIGHT_TIER" : null;

  const baseRate = rates ? rateForMode(rates, mode) : 0;
  // ค่าห้องเพิ่ม (VIP/VVIP ฯลฯ) คิดต่อคืน เฉพาะแบบค้างคืน
  const surcharge = mode === "OVERNIGHT" ? Math.max(0, input.roomSurcharge) : 0;
  const effectiveRate = baseRate + surcharge;
  const quantity = mode === "HOURLY" ? Math.max(1, options.hours) : Math.max(1, input.stayUnits);
  const fiveFreeOneEligible = input.pastBoardingStays > FIVE_FREE_ONE_MIN_PAST_STAYS;
  let packageApplied: BoardingPackage = "NONE";
  if (mode === "OVERNIGHT") {
    if (options.package === "FIVE_FREE_ONE" && fiveFreeOneEligible) packageApplied = "FIVE_FREE_ONE";
    else if (options.package === "NINE_FREE_ONE") packageApplied = "NINE_FREE_ONE";
  }
  // ติ๊กแพ็คเกจ = ซื้อเหมาอย่างน้อย 1 ชุดเสมอ แม้ครั้งนี้พักไม่ถึง (เช่น 490 × 9 = 4,410)
  // พักยาวกว่าที่แพ็คเกจครอบคลุม → คืนที่เกินคิดราคาปกติ
  const pkg = packageApplied === "NONE" ? null : BOARDING_PACKAGES[packageApplied];
  const packageSets = pkg ? Math.max(1, Math.floor(quantity / (pkg.paid + 1))) : 0;
  const freeUnits = packageSets;
  const packagePaidNights = pkg ? packageSets * pkg.paid : 0;
  // ใช้คืนจากแพ็คเกจเดิม (ซื้อใหม่พร้อมใช้ของเดิมในออเดอร์เดียวกันไม่ได้) — คืนที่เกินยอดคงเหลือคิดราคาปกติ
  const credit = !pkg && mode === "OVERNIGHT" && input.packageCredit && input.packageCredit.remaining > 0 ? input.packageCredit : null;
  const packageUsedNights = credit ? Math.min(quantity, credit.remaining) : 0;
  // แพ็คเกจซื้อมากับห้องธรรมดาแล้วมาพักห้องที่มีค่าห้องเพิ่ม → เก็บเฉพาะส่วนต่างค่าห้อง
  const creditTopUp = credit ? Math.max(0, surcharge - credit.surcharge) : 0;
  const extraNights = pkg
    ? Math.max(0, quantity - packageSets * (pkg.paid + 1))
    : credit
      ? quantity - packageUsedNights
      : 0;
  const roomTotal = pkg
    ? effectiveRate * (packagePaidNights + extraNights)
    : credit
      ? creditTopUp * packageUsedNights + effectiveRate * extraNights
      : effectiveRate * quantity;

  // ฝากเกินเวลา: ครึ่งราคา หรือเต็มราคาต่อคืน (รวมค่าห้องเพิ่มถ้ามี)
  const late: LateCheckout = mode === "OVERNIGHT" ? input.late : "NONE";
  const lateFee = late === "FULL" ? effectiveRate : late === "HALF" ? Math.round(effectiveRate / 2) : 0;

  const unitWord = mode === "HOURLY" ? "ชั่วโมง" : mode === "DAILY" ? "วัน" : "คืน";
  const lines: BoardingLine[] = [];
  const breakdown =
    surcharge > 0
      ? "ราคา Base " + baht(baseRate) + " + ค่าห้อง " + baht(surcharge) + " = " + baht(effectiveRate) + "/" + unitWord
      : baht(effectiveRate) + "/" + unitWord;
  if (pkg) {
    lines.push({
      key: "room",
      refId: input.roomId,
      itemType: "ROOM",
      name: input.roomName + " (" + pkg.label + (packageSets > 1 ? " × " + packageSets : "") + ")",
      unitPrice: effectiveRate,
      quantity: packagePaidNights,
      subtotal: effectiveRate * packagePaidNights,
      detail: breakdown + " × " + packagePaidNights + " คืน (พักได้ " + (packagePaidNights + freeUnits) + " คืน)",
    });
  } else if (credit) {
    lines.push({
      key: "room",
      refId: input.roomId,
      itemType: "ROOM",
      name: input.roomName + " (ใช้แพ็คเกจ " + packageUsedNights + " คืน)",
      unitPrice: creditTopUp,
      quantity: packageUsedNights,
      subtotal: creditTopUp * packageUsedNights,
      detail:
        "ตัดจาก " + credit.orderCode + " เหลืออีก " + (credit.remaining - packageUsedNights) + " คืน" +
        (creditTopUp > 0 ? " + ส่วนต่างค่าห้อง " + baht(creditTopUp) + "/คืน" : ""),
    });
  } else {
    lines.push({
      key: "room",
      refId: input.roomId,
      itemType: "ROOM",
      name: input.roomName + " (" + quantity + " " + unitWord + ")",
      unitPrice: effectiveRate,
      quantity,
      subtotal: roomTotal,
      detail: breakdown,
    });
  }
  if (extraNights > 0) {
    lines.push({
      key: "room-extra",
      refId: input.roomId,
      itemType: "ROOM",
      name: input.roomName + " (" + extraNights + " คืน)",
      unitPrice: effectiveRate,
      quantity: extraNights,
      subtotal: effectiveRate * extraNights,
      detail: "คืนที่เกินแพ็คเกจ " + extraNights + " คืน × " + baht(effectiveRate),
    });
  }
  if (lateFee > 0) {
    lines.push({
      key: "late",
      refId: late === "FULL" ? "boarding-late-full" : "boarding-late-half",
      itemType: "SERVICE",
      name: late === "FULL" ? "ฝากเกินเวลา (เต็มวัน)" : "ฝากเกินเวลา (ครึ่งวัน)",
      unitPrice: lateFee,
      quantity: 1,
      subtotal: lateFee,
      detail: "รับช้า " + lateDurationText(input.lateMinutes),
    });
  }

  if (input.nannyType !== "NONE") {
    const rate = input.nannyType === "VIP" ? NANNY_VIP_RATE : NANNY_REGULAR_RATE;
    const n = Math.max(1, options.nannyNights);
    lines.push({
      key: "nanny",
      refId: input.nannyType === "VIP" ? "nanny-vip" : "nanny-regular",
      itemType: "SERVICE",
      name:
        (input.nannyType === "VIP" ? "พี่เลี้ยงดูแลพิเศษ VIP" : "พี่เลี้ยงดูแลพิเศษ") + " (" + n + " คืน)",
      unitPrice: rate,
      quantity: n,
      subtotal: rate * n,
      detail: n + " คืน × " + baht(rate),
    });
  }
  if (input.cctvRequested) {
    const n = Math.max(1, options.cctvNights);
    lines.push({
      key: "cctv",
      refId: "cctv-room",
      itemType: "SERVICE",
      name: "กล้องวงจรปิด (" + n + " คืน)" + (options.cctvNote.trim() ? " - " + options.cctvNote.trim() : ""),
      unitPrice: CCTV_RATE,
      quantity: n,
      subtotal: CCTV_RATE * n,
      detail: n + " คืน × " + baht(CCTV_RATE),
    });
  }
  options.medications.forEach((m, i) => {
    if (!m.enabled) return;
    const days = Math.max(1, m.days);
    lines.push({
      key: "med:" + i,
      refId: "addon-medication",
      itemType: "SERVICE",
      name: "ป้อนยา (" + days + " วัน)" + (m.note.trim() ? " - " + m.note.trim() : ""),
      unitPrice: MEDICATION_RATE,
      quantity: days,
      subtotal: MEDICATION_RATE * days,
      detail: days + " วัน × " + baht(MEDICATION_RATE),
    });
  });
  if (options.brushing.enabled) {
    const t = Math.max(1, options.brushing.times);
    const p = options.brushing.price;
    lines.push({
      key: "brush",
      refId: "addon-brushing",
      itemType: "SERVICE",
      name: "แปรงฟัน (" + t + " ครั้ง)" + (options.brushing.note.trim() ? " - " + options.brushing.note.trim() : ""),
      unitPrice: p,
      quantity: t,
      subtotal: p * t,
      detail: t + " ครั้ง × " + baht(p),
    });
  }
  if (options.faceWash.enabled) {
    const t = Math.max(1, options.faceWash.times);
    lines.push({
      key: "face",
      refId: "addon-facewash",
      itemType: "SERVICE",
      name: "ล้างหน้า (" + t + " ครั้ง)" + (options.faceWash.note.trim() ? " - " + options.faceWash.note.trim() : ""),
      unitPrice: FACE_WASH_RATE,
      quantity: t,
      subtotal: FACE_WASH_RATE * t,
      detail: t + " ครั้ง × " + baht(FACE_WASH_RATE),
    });
  }
  options.others.forEach((o, i) => {
    if (!o.enabled || !o.name.trim() || o.price <= 0 || o.qty < 1) return;
    lines.push({
      key: "other:" + i,
      refId: "addon-other",
      itemType: "SERVICE",
      name: o.name.trim() + " (" + o.qty + " ครั้ง)" + (o.note.trim() ? " - " + o.note.trim() : ""),
      unitPrice: o.price,
      quantity: o.qty,
      subtotal: o.price * o.qty,
      detail: o.qty + " ครั้ง × " + baht(o.price),
    });
  });

  return {
    tier,
    rates,
    baseRate,
    surcharge,
    effectiveRate,
    quantity,
    roomTotal,
    packageApplied,
    freeUnits,
    packagePaidNights,
    packageUsedNights,
    lateFee,
    fiveFreeOneEligible,
    lines,
    total: lines.reduce((s, l) => s + l.subtotal, 0),
    problem,
  };
}
