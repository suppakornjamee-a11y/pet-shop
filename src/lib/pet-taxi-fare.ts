/**
 * ค่าใช้จ่ายโดยประมาณของ Pet Taxi — กฎราคาอยู่ที่ไฟล์นี้ที่เดียว ใช้ทั้งหน้าจอ (คิดสด) และเซิร์ฟเวอร์ (คิดซ้ำก่อนบันทึก)
 * ยอดนี้ใช้ออก QR ของ Pet Taxi เอง (ดู pet-taxi-payment.ts) ไม่สร้างออเดอร์และไม่นับในรายงาน
 */
export const PET_TAXI_RATES = {
  /** ค่าเริ่มต้นต่อเที่ยว */
  base: 100,
  perKm: 20,
  /** ระยะเกินนี้ (กม.) เพิ่มค่าไกลอีกก้อน */
  farOverKm: 30,
  farFee: 500,
  /** รถติด: ทุก 10 กม. (ปัดขึ้น) คิด 100 บาท */
  trafficStepKm: 10,
  trafficPerStep: 100,
  /** ค่าทำความสะอาดเมื่อสัตว์เลี้ยงอาเจียน/ขับถ่ายบนรถ — ค่าตั้งต้น พนักงานแก้ได้ */
  messDefault: 500,
} as const;

export const PET_TAXI_MAX_KM = 2000;
export const PET_TAXI_MAX_AMOUNT = 100_000;

/** ค่ารถตามระยะทางของ 1 เที่ยว (ไม่รวมทางด่วน/รถติด) */
export function petTaxiDistanceFare(km: number): number {
  if (!(km > 0)) return 0;
  const r = PET_TAXI_RATES;
  return Math.round(r.base + km * r.perKm + (km > r.farOverKm ? r.farFee : 0));
}

/** ค่ารถติดตามกฎร้าน: 10 กม. 100 · 20 กม. 200 · 30 กม. 300 (ระยะไม่ลงตัวปัดขึ้น) */
export function petTaxiTrafficFare(km: number): number {
  if (!(km > 0)) return 0;
  return Math.ceil(km / PET_TAXI_RATES.trafficStepKm) * PET_TAXI_RATES.trafficPerStep;
}

export type PetTaxiTripInput = { time: string; km: number; toll: number; traffic: number };
export type PetTaxiFareInput = {
  pickup: PetTaxiTripInput | null;
  dropoff: PetTaxiTripInput | null;
  mess: number;
};
/** ยอดที่บันทึกไว้ (snapshot) — ปรับกฎราคาทีหลัง ยอดของการจองเก่าไม่เปลี่ยน */
export type PetTaxiTrip = PetTaxiTripInput & { distanceFare: number };
export type PetTaxiFare = { pickup: PetTaxiTrip | null; dropoff: PetTaxiTrip | null; mess: number; total: number };

export const petTaxiTripTotal = (t: PetTaxiTrip) => t.distanceFare + t.toll + t.traffic;

export function computePetTaxiFare(input: PetTaxiFareInput): PetTaxiFare | null {
  const trip = (t: PetTaxiTripInput | null): PetTaxiTrip | null =>
    t ? { ...t, distanceFare: petTaxiDistanceFare(t.km) } : null;
  const pickup = trip(input.pickup);
  const dropoff = trip(input.dropoff);
  if (!pickup && !dropoff && input.mess <= 0) return null;
  const total = (pickup ? petTaxiTripTotal(pickup) : 0) + (dropoff ? petTaxiTripTotal(dropoff) : 0) + input.mess;
  return { pickup, dropoff, mess: input.mess, total };
}

/** อ่านค่าจากคอลัมน์ Json — รูปแบบไม่ถูกต้องถือว่าไม่มีข้อมูลค่าใช้จ่าย */
export function parsePetTaxiFare(raw: unknown): PetTaxiFare | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const trip = (v: unknown): PetTaxiTrip | null => {
    if (!v || typeof v !== "object") return null;
    const t = v as Record<string, unknown>;
    if (typeof t.time !== "string") return null;
    return {
      time: t.time,
      km: num(t.km),
      toll: num(t.toll),
      traffic: num(t.traffic),
      distanceFare: num(t.distanceFare),
    };
  };
  const pickup = trip(o.pickup);
  const dropoff = trip(o.dropoff);
  const mess = num(o.mess);
  if (!pickup && !dropoff && mess <= 0) return null;
  return { pickup, dropoff, mess, total: num(o.total) };
}

/** สรุปสถานะเงินของการจอง — ใช้แสดงป้ายในรายการ โดยไม่ต้องโหลดรูปสลิป */
export type PetTaxiPaymentState = "PENDING" | "SUBMITTED" | "REJECTED" | "PAID";
export type PetTaxiPaymentInfo = { state: PetTaxiPaymentState; paidAmount: number };

/** payments ต้องเรียงเก่า→ใหม่ · null = การจองนี้ไม่มีค่าใช้จ่าย */
export function petTaxiPaymentInfo(
  total: number,
  payments: { status: string; amount: number }[]
): PetTaxiPaymentInfo | null {
  const paidAmount = payments.filter((p) => p.status === "VERIFIED").reduce((s, p) => s + p.amount, 0);
  if (total <= 0 && paidAmount <= 0) return null;
  if (paidAmount >= total) return { state: "PAID", paidAmount };
  const open = payments.filter((p) => p.status !== "VERIFIED").at(-1);
  const state = open?.status === "SUBMITTED" ? "SUBMITTED" : open?.status === "REJECTED" ? "REJECTED" : "PENDING";
  return { state, paidAmount };
}
