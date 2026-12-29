"use client";

import { Fragment, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Loader2,
  Search,
  UserCheck,
  Bath,
  Scissors,
  BedDouble,
  ShoppingBag,
  Minus,
  Plus,
  X,
  Trash2,
  ClipboardCheck,
  Video,
  CalendarClock,
  CalendarDays,
  PawPrint,
  Sun,
  ArrowRight,
} from "lucide-react";
import { searchCustomers } from "@/app/actions/customers";
import { createOrder, updateOrder, getBookedRoomUnitIdsAction, getCustomerBoardingPackagesAction, getCustomerBoardingStayCountAction } from "@/app/actions/orders";
import {
  computeBoarding,
  defaultBoardingOptions,
  detectBoardingStay,
  lateDurationText,
  dogTierFromWeight,
  normalizeBoardingOptions,
  boardingRateKey,
  sameBoardingRateTier,
  type BoardingOptions,
  type BoardingExtraPet,
  type DogWeightTier,
} from "@/lib/boarding-pricing";
import type { BoardingPackageBalance } from "@/lib/boarding-package";
import {
  packageBlockedReason,
  BoardingAddonsSection,
  BoardingPackagePicker,
  BoardingWeightSection,
  boardingText,
} from "@/components/boarding-order-sections";
import { formatBaht } from "@/lib/format";
import { toThaiDateStr, addDaysThai, daysBetween, todayThaiStr } from "@/lib/slots";
import { cn } from "@/lib/utils";
import { roomUnitDisplayName } from "@/lib/room-label";
import { orderItemDisplayName, translateBoardingDetail } from "@/lib/order-item-label";
import { SpeciesIcon } from "@/components/species-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ThaiDatePicker } from "@/components/thai-date-picker";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/components/i18n-provider";

type Service = {
  id: string;
  name: string;
  category: string;
  group: string | null;
  speciesScope: "DOG" | "CAT" | "SMALL_PET" | null;
  defaultOn: boolean;
  price: number;
};
const EMPTY_UNIT_SET: Set<string> = new Set();

type Room = {
  id: string;
  categoryId: string;
  categoryName: string;
  billingUnit: "PER_NIGHT" | "PER_VISIT";
  name: string;
  pricePerNight: number;
  hasAir: boolean;
  hasFan: boolean;
  equipment: string | null;
  /** ห้องย่อยภายในประเภทห้อง (ว่าง = ไม่มีห้องย่อย เช่น คอกพลาสติก) */
  units?: { id: string; name: string }[];
};
type Product = {
  id: string;
  name: string;
  category: string | null;
  price: number;
  unit: string;
  stockQty: number;
};
type Pet = {
  id: string;
  name: string;
  species: "DOG" | "CAT" | "SMALL_PET";
  weightKg?: number | null;
  vaccineComplete: boolean | null;
  lastFleaTickAt: string | null;
  fleaTickMedicine: string | null;
};
type CustomerWithPets = {
  id: string;
  name: string;
  phone: string;
  pets: Pet[];
};

type OrderInitial = {
  petId?: string | null;
  serviceIds?: string[];
  roomId?: string | null;
  roomUnitId?: string | null;
  checkInDate?: string;
  checkInTime?: string;
  checkOutDate?: string;
  checkOutTime?: string;
  nannyType?: "NONE" | "REGULAR" | "VIP";
  cctvRequested?: boolean;
  /** ตัวเลือกคิดราคาโรงแรมที่บันทึกไว้ (แก้ไขออเดอร์) — null/undefined = ออเดอร์เก่าที่คิดราคาแบบเดิม */
  boardingOptions?: unknown;
  depositAmount?: number;
  vaccineComplete?: boolean;
  productQty?: Record<string, number>;
  note?: string | null;
};

const todayStr = () => toThaiDateStr(new Date());

/** "2026-12-20" → "20 ธ.ค. 2569" (en: "20 Dec 2026") — อ่านวันจากสตริงตรงๆ ไม่ผ่านโซนเวลาของเครื่อง */
function formatStayDateShort(ymd: string, locale: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}
/**
 * ลำดับรายการใน "สรุปออเดอร์" — คีย์: "room" | "nanny" | "cctv" | "service:<id>" | "product:<id>"
 * ใช้ตั้งค่าเริ่มต้นจากรายการที่ถูกเลือกไว้แล้ว (แก้ไขออเดอร์ / มาจากปฏิทินห้องพัก)
 */
function initialSelectionOrder(
  initial: OrderInitial | undefined,
  rooms: Room[],
  isBathQueueBooking: boolean,
): string[] {
  const keys: string[] = [];
  for (const id of initial?.serviceIds ?? []) keys.push(`service:${id}`);
  const room = initial?.roomId ? rooms.find((r) => r.id === initial.roomId) : undefined;
  if (room && !isBathQueueBooking) {
    keys.push("room");
    if (initial?.nannyType && initial.nannyType !== "NONE") keys.push("nanny");
    if (initial?.cctvRequested) keys.push("cctv");
  }
  for (const [id, qty] of Object.entries(initial?.productQty ?? {})) {
    if (qty > 0) keys.push(`product:${id}`);
  }
  return keys;
}

function stripRoomPrefix(name: string) {
  return name.replace(/^(?:ห้อง|Room)\s*[A-G]\s*/i, "").trim() || name;
}

function shortRoomSummaryName(name: string, locale: string) {
  const base = stripRoomPrefix(name)
    .replace(/\s*คอกกระจก\s*$/i, "")
    .replace(/\s*\([^)]*\)\s*$/g, "")
    .trim();
  if (locale === "en") {
    if (base.startsWith("ห้อง")) return "Room" + base.slice("ห้อง".length);
    return /^Room\b/i.test(base) ? base : `Room ${base}`;
  }
  return base.startsWith("ห้อง") ? base : `ห้อง ${base}`;
}

const GROUP_ORDER = ["BATH", "GROOMING", "ADDON", "TREATMENT", "SPA", "OTHER", "PET_TAXI", "BOARDING"];
const BATH_DEPOSIT_AMOUNT = 300; // มัดจำจองอาบน้ำ บังคับ 300 ต่อออเดอร์เสมอ (เซิร์ฟเวอร์เป็นคนตัดสินจริง — ค่านี้ใช้แค่แสดงผล)
const NANNY_REGULAR_RATE = 300; // พี่เลี้ยงดูแลพิเศษ ต่อคืนต่อตัว
const NANNY_VIP_RATE = 400; // พี่เลี้ยงดูแลพิเศษ VIP ต่อคืนต่อตัว (คิดเหมือนแบบปกติ)
const CCTV_ROOM_RATE = 100; // ห้องกล้องวงจรปิด

/** เลือกสินค้า/ขนม: พิมพ์ค้นหา → กดแถวเพื่อเพิ่ม (กดซ้ำ/ใช้ปุ่ม +/− ปรับจำนวนได้) แล้วรายการที่เลือกแสดงสรุปด้านล่าง
 *  ร้านมีสินค้าหลักร้อยรายการ การไล่ดูทั้งตารางหาของยาก */
function ProductPicker({
  products,
  qty,
  onStep,
  t,
}: {
  products: Product[];
  qty: Record<string, number>;
  onStep: (id: string, delta: number) => void;
  t: ReturnType<typeof useI18n>["t"];
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? products.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            (p.category ?? "").toLowerCase().includes(q),
        )
      : products;
    return list.slice(0, 30);
  }, [products, query]);

  const selected = products.filter((p) => (qty[p.id] ?? 0) > 0);

  const stepper = (p: Product) => (
    <div
      className="flex items-center gap-1 rounded-full bg-primary/8 p-1"
      onMouseDown={(e) => e.preventDefault()}
    >
      <button
        type="button"
        onClick={() => onStep(p.id, -1)}
        disabled={(qty[p.id] ?? 0) === 0}
        className="flex h-7 w-7 items-center justify-center rounded-full bg-card text-primary/60 hover:bg-card/70 disabled:opacity-40"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="min-w-6 text-center text-sm font-medium tabular-nums">
        {qty[p.id] ?? 0}
      </span>
      <button
        type="button"
        onClick={() => onStep(p.id, 1)}
        className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-primary hover:bg-primary/25"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  return (
    <div className="space-y-4">
      <div
        className="relative"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={t.orders.form.productSearch}
          className="h-11 rounded-full bg-card pl-11"
        />
        {open && (
          <div className="mt-2 max-h-72 w-full overflow-y-auto rounded-2xl border border-border/70 bg-card p-1.5 shadow-[0_12px_32px_-12px_rgb(236_72_153/0.35)]">
            {results.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                {t.orders.form.productNoMatch}
              </p>
            ) : (
              results.map((p) => (
                <div
                  key={p.id}
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onStep(p.id, 1)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm hover:bg-primary/5",
                    (qty[p.id] ?? 0) > 0 && "bg-primary/5",
                  )}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{p.name}</div>
                    <div className="text-xs text-muted-foreground">
                      <span className="font-semibold text-primary">
                        {formatBaht(p.price)}
                      </span>
                      {" · "}
                      {t.orders.form.remainingStock(p.stockQty, p.unit)}
                      {p.category && ` · ${p.category}`}
                    </div>
                  </div>
                  {(qty[p.id] ?? 0) > 0 ? (
                    <div onClick={(e) => e.stopPropagation()}>{stepper(p)}</div>
                  ) : (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                      <Plus className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {selected.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-medium text-muted-foreground">
            {t.orders.form.productSelected(selected.length)}
          </div>
          {selected.map((p) => (
            <div
              key={p.id}
              className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-3 text-sm"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{p.name}</div>
                <div className="text-xs text-muted-foreground">
                  {formatBaht(p.price)} × {qty[p.id]}
                </div>
              </div>
              {stepper(p)}
              <span className="w-20 text-right font-semibold text-primary tabular-nums">
                {formatBaht(p.price * (qty[p.id] ?? 0))}
              </span>
              <button
                type="button"
                aria-label="remove"
                onClick={() => onStep(p.id, -(qty[p.id] ?? 0))}
                className="text-muted-foreground hover:text-destructive"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function formatBadgeTime(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return hhmm || "--:--";
  const h24 = Number(m[1]);
  const min = m[2];
  if (!Number.isFinite(h24) || h24 < 0 || h24 > 23) return hhmm;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return String(h12).padStart(2, "0") + ":" + min + " " + period;
}

/** ช่องเวลาใน badge สีชมพู — หน้าตาและ hover เท่าช่องวันที่เป๊ะ จิ้มแล้วเปิดตัวเลือกเวลา */
function BadgeTimeField({
  value,
  onChange,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  ariaLabel: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const openPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
    }
  };
  return (
    <span className="relative inline-flex shrink-0 items-center">
      <input
        ref={inputRef}
        type="time"
        tabIndex={-1}
        aria-hidden="true"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
      />
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        onClick={openPicker}
        className="inline-flex w-auto shrink-0 cursor-pointer items-center rounded-md border-0 bg-transparent px-0.5 text-[16px] font-semibold tabular-nums whitespace-nowrap transition-colors outline-none hover:bg-[#FFEBF2] focus-visible:ring-2 focus-visible:ring-[#E0457B]/25 dark:bg-transparent dark:hover:bg-primary/10"
      >
        <span>{formatBadgeTime(value)}</span>
      </button>
    </span>
  );
}

export function OrderForm({
  services,
  rooms,
  products,
  preselected,
  mode = "create",
  orderId,
  initial,
  appointmentDate,
  appointmentTime,
  queueType = "BATH",
  boardingFlow = false,
}: {
  services: Service[];
  rooms: Room[];
  products: Product[];
  preselected: CustomerWithPets | null;
  mode?: "create" | "edit";
  orderId?: string;
  initial?: OrderInitial;
  appointmentDate?: string;
  appointmentTime?: string;
  queueType?: "BATH" | "OTHER";
  /** มาจากหน้าจองห้องพัก (/boarding) หรือแก้ออเดอร์ห้องพัก — ใช้รูปแบบคิดราคาโรงแรมใหม่ */
  boardingFlow?: boolean;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isEdit = mode === "edit";
  const isQueueBooking = Boolean(appointmentDate && appointmentTime);
  const isBathQueueBooking = isQueueBooking && queueType === "BATH";

  // วัน/เวลาคิวที่มาจากปฏิทินเป็นแค่ค่าตั้งต้น — พนักงานแก้ในฟอร์มได้เลย ไม่ต้องถอยกลับไปเลือกใหม่
  // (เซิร์ฟเวอร์เช็คคิวว่างซ้ำให้อยู่แล้วตอนกดยืนยัน จึงปลอดภัยที่จะให้แก้ตรงนี้)
  const [queueDate, setQueueDate] = useState(appointmentDate ?? "");
  const [queueTime, setQueueTime] = useState(appointmentTime ?? "");

  const [customer, setCustomer] = useState<CustomerWithPets | null>(preselected);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CustomerWithPets[]>([]);

  const [petId, setPetId] = useState<string>(
    initial?.petId ?? preselected?.pets[0]?.id ?? ""
  );
  const [serviceIds, setServiceIds] = useState<Set<string>>(
    new Set(initial?.serviceIds ?? [])
  );
  const [roomId, setRoomId] = useState<string>(initial?.roomId ?? "");
  const initialRoom = rooms.find((r) => r.id === initial?.roomId);
  const [roomUnitId, setRoomUnitId] = useState<string>(() => {
    const units = initialRoom?.units ?? [];
    if (units.length === 0) return "";
    return units.some((u) => u.id === initial?.roomUnitId) ? initial!.roomUnitId! : units[0].id;
  });
  // ห้องย่อยที่ถูกจองแล้วในช่วงเช็คอิน–เช็คเอาท์ที่เลือก (เช็คจาก server ด้วยตรรกะเดียวกับตอนบันทึก)
  const [bookedUnitIds, setBookedUnitIds] = useState<Set<string>>(EMPTY_UNIT_SET);
  // ผู้ใช้/ลิงก์ระบุห้องย่อยมาเอง → ไม่สลับห้องให้อัตโนมัติเมื่อห้องนั้นไม่ว่าง แต่แสดงคำเตือนแทน
  const unitLockedRef = useRef<boolean>(
    !!(initialRoom?.units ?? []).some((u) => u.id === initial?.roomUnitId)
  );
  const [checkInDate, setCheckInDate] = useState(initial?.checkInDate || todayStr());
  const [checkInTime, setCheckInTime] = useState(initial?.checkInTime || "13:00");
  const [checkOutDate, setCheckOutDate] = useState(
    initial?.checkOutDate ||
      (initialRoom?.billingUnit === "PER_VISIT"
        ? initial?.checkInDate || todayStr()
        : addDaysThai(initial?.checkInDate || todayStr(), 1))
  );
  const [checkOutTime, setCheckOutTime] = useState(
    initial?.checkOutTime || (initialRoom?.billingUnit === "PER_VISIT" ? "18:00" : "11:00")
  );
  const [nannyType, setNannyType] = useState<"NONE" | "REGULAR" | "VIP">(
    initial?.nannyType ?? "NONE"
  );
  const [cctvRequested, setCctvRequested] = useState(initial?.cctvRequested ?? false);

  // ---------- คิดราคาโรงแรมแบบใหม่ (เฉพาะงานห้องพักจากหน้าพนักงาน) ----------
  const bt = boardingText(locale);
  const useNewBoarding = boardingFlow && !isBathQueueBooking;
  const [boardingOpts, setBoardingOpts] = useState<BoardingOptions>(() => {
    const ci = initial?.checkInDate || todayStr();
    const initRoom = rooms.find((r) => r.id === initial?.roomId);
    const co =
      initial?.checkOutDate ||
      (initRoom?.billingUnit === "PER_VISIT" ? ci : addDaysThai(ci, 1));
    const units = Math.max(1, daysBetween(ci, co));
    if (initial?.boardingOptions) return normalizeBoardingOptions(initial.boardingOptions, units);
    const base = defaultBoardingOptions(units);
    // แก้ไขออเดอร์เก่า (ก่อนมีระบบนี้): คงราคาเดิมของกล้องวงจรปิดที่คิดครั้งเดียว ฿100
    if (isEdit && initial?.roomId) return { ...base, cctvNights: 1 };
    return base;
  });
  // จำนวนคืน/วันที่เปลี่ยน → ปรับจำนวนคืนของพี่เลี้ยง/กล้องที่ยังเป็นค่าเริ่มต้นตามจำนวนเดิมให้ตามไปด้วย
  const prevStayUnitsRef = useRef<number | null>(null);
  const patchBoarding = (patch: Partial<BoardingOptions>) => setBoardingOpts((prev) => ({ ...prev, ...patch }));
  const selectedPet = customer?.pets.find((p) => p.id === petId) ?? null;
  const autoTier = selectedPet?.species === "DOG" ? dogTierFromWeight(selectedPet.weightKg ?? null) : null;
  const [stayCounts, setStayCounts] = useState<Record<string, number>>({});
  // แท็บสัตว์เลี้ยง (ตัวที่ 1 = petId ของออเดอร์, ตัวที่ 2 ขึ้นไป = boardingOpts.extraPets) — แชร์ห้องเดียวกัน
  const [activePetTab, setActivePetTab] = useState(0);
  const customerIdForStays = customer?.id ?? "";
  useEffect(() => {
    if (!useNewBoarding || !customerIdForStays) return;
    let cancelled = false;
    getCustomerBoardingStayCountAction(customerIdForStays, isEdit ? orderId : undefined)
      .then((n) => {
        if (!cancelled) setStayCounts((prev) => ({ ...prev, [customerIdForStays]: n }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [useNewBoarding, customerIdForStays, isEdit, orderId]);
  const pastBoardingStays = stayCounts[customerIdForStays] ?? 0;
  // แพ็คเกจที่ลูกค้าซื้อไว้ (undefined = ยังโหลดไม่เสร็จ)
  const [ownedPackages, setOwnedPackages] = useState<Record<string, BoardingPackageBalance[]>>({});
  useEffect(() => {
    if (!useNewBoarding || !customerIdForStays) return;
    let cancelled = false;
    getCustomerBoardingPackagesAction(customerIdForStays, isEdit ? orderId : undefined)
      .then((list) => {
        if (!cancelled) setOwnedPackages((prev) => ({ ...prev, [customerIdForStays]: list }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [useNewBoarding, customerIdForStays, isEdit, orderId]);
  const [vaccineComplete, setVaccineComplete] = useState(initial?.vaccineComplete ?? false);
  const [productQty, setProductQty] = useState<Record<string, number>>(
    initial?.productQty ?? {}
  );
  const [note, setNote] = useState(initial?.note ?? "");
  // ลำดับที่ผู้ใช้เลือกรายการ — ใช้เรียงรายการใน "สรุปออเดอร์" ตามลำดับการเลือก
  const [selectionOrder, setSelectionOrder] = useState<string[]>(() =>
    initialSelectionOrder(initial, rooms, isBathQueueBooking),
  );

  const selectedRoom = rooms.find((r) => r.id === roomId) ?? null;
  const isPerVisit = selectedRoom?.billingUnit === "PER_VISIT";
  const nights =
    selectedRoom && !isPerVisit ? Math.max(1, daysBetween(checkInDate, checkOutDate)) : 0;

  const roomsByCategory = useMemo(() => {
    const map = new Map<string, { categoryId: string; categoryName: string; rooms: Room[] }>();
    for (const r of rooms) {
      const entry = map.get(r.categoryId) ?? { categoryId: r.categoryId, categoryName: r.categoryName, rooms: [] };
      entry.rooms.push(r);
      map.set(r.categoryId, entry);
    }
    return [...map.values()];
  }, [rooms]);


  const boardingActive = useNewBoarding && !!selectedRoom && selectedRoom.billingUnit === "PER_NIGHT";
  // แบบคิดราคา (ค้างคืน / รายวัน / รายชั่วโมง) ระบบตรวจเองจากวัน-เวลาเช็คอิน → เช็คเอาท์ (ตรรกะเดียวกับฝั่งเซิร์ฟเวอร์)
  const detectedStay = boardingActive
    ? detectBoardingStay(checkInDate, checkInTime, checkOutDate, checkOutTime)
    : null;
  const stayInvalid = !!detectedStay && !detectedStay.ok;
  const detectedMode = detectedStay?.ok ? detectedStay.billingMode : "OVERNIGHT";
  const stayUnitsForBoarding =
    detectedStay?.ok && detectedStay.billingMode === "OVERNIGHT" ? detectedStay.nights : Math.max(1, nights);
  const effectiveTier = selectedPet?.species === "DOG" ? (boardingOpts.weightTier ?? autoTier) : null;
  const customerPackages = ownedPackages[customerIdForStays];
  const packageCtx = {
    overnight: detectedMode === "OVERNIGHT",
    rateKey: selectedPet ? boardingRateKey(selectedPet.species, selectedPet.weightKg ?? null, effectiveTier) : null,
    checkInMs: Date.parse(`${checkInDate}T${checkInTime}:00+07:00`),
  };
  const ownedForPicker = (customerPackages ?? [])
    .filter((p) => p.remaining > 0)
    .map((pkg) => ({ pkg, blocked: packageBlockedReason(pkg, packageCtx, locale) }));
  // แพ็คเกจที่เลือกใช้ — ถ้าเปลี่ยนสัตว์เลี้ยง/วันที่จนใช้ไม่ได้แล้วจะถอดออกจากราคาให้เอง
  const packageInUse =
    boardingOpts.packageUse && boardingOpts.package === "NONE"
      ? (ownedForPicker.find((x) => x.pkg.orderId === boardingOpts.packageUse?.orderId && !x.blocked)?.pkg ?? null)
      : null;
  const effectiveBoardingOpts: BoardingOptions = {
    ...boardingOpts,
    billingMode: detectedMode,
    hours: detectedStay?.ok && detectedStay.billingMode !== "OVERNIGHT" ? detectedStay.hours : boardingOpts.hours,
    weightTier: effectiveTier,
    packageUse: customerPackages ? (packageInUse ? { orderId: packageInUse.orderId, nights: 0 } : null) : boardingOpts.packageUse,
  };
  const boardingCalc =
    boardingActive && selectedRoom
      ? computeBoarding({
          species: selectedPet?.species ?? null,
          petWeightKg: selectedPet?.weightKg ?? null,
          options: effectiveBoardingOpts,
          nannyType,
          cctvRequested,
          roomName: selectedRoom.name,
          roomId: selectedRoom.id,
          roomSurcharge: selectedRoom.pricePerNight,
          stayUnits: stayUnitsForBoarding,
          pastBoardingStays,
          late: detectedStay?.ok ? detectedStay.late : "NONE",
          lateMinutes: detectedStay?.ok ? detectedStay.lateMinutes : 0,
          packageCredit: packageInUse,
        })
      : null;

  // ---- สัตว์เลี้ยงหลายตัวในห้องเดียวกัน (เฉพาะหน้าสร้างออเดอร์ห้องพักแบบใหม่) ----
  const extraPets: BoardingExtraPet[] = useNewBoarding ? boardingOpts.extraPets : [];
  const petTabIds = [petId, ...extraPets.map((e) => e.petId)];
  const petTab = Math.min(activePetTab, petTabIds.length - 1);
  const activeTabPetId = petTabIds[petTab] ?? "";
  const activeTabPet = customer?.pets.find((p) => p.id === activeTabPetId) ?? null;
  const petRateKeyOf = (id: string, override: DogWeightTier | null) => {
    const p = customer?.pets.find((x) => x.id === id);
    return p ? boardingRateKey(p.species, p.weightKg ?? null, override) : null;
  };
  const packageShareBlocked =
    extraPets.length > 0 &&
    !!petId &&
    !sameBoardingRateTier([
      petRateKeyOf(petId, effectiveBoardingOpts.weightTier),
      ...extraPets.map((e) => petRateKeyOf(e.petId, e.weightTier)),
    ]);
  const tabPetAutoTier = activeTabPet?.species === "DOG" ? dogTierFromWeight(activeTabPet.weightKg ?? null) : null;
  const tabPetTier =
    activeTabPet?.species !== "DOG"
      ? null
      : petTab === 0
        ? effectiveBoardingOpts.weightTier
        : (extraPets[petTab - 1]?.weightTier ?? tabPetAutoTier);
  const remainingPets = customer ? customer.pets.filter((p) => !petTabIds.includes(p.id)) : [];
  const setExtraPets = (next: BoardingExtraPet[]) => patchBoarding({ extraPets: next });
  const addPetTab = () => {
    const next = remainingPets[0];
    if (!next) return;
    setExtraPets([...extraPets, { petId: next.id, weightTier: null }]);
    setActivePetTab(extraPets.length + 1);
  };
  const removePetTab = (idx: number) => {
    if (idx <= 0) return;
    setExtraPets(extraPets.filter((_, i) => i !== idx - 1));
    setActivePetTab((cur) => (cur >= idx ? Math.max(0, cur - 1) : cur));
  };
  const onPetTabSelect = (id: string) => {
    if (id !== activeTabPetId && petTabIds.includes(id)) return;
    if (petTab === 0) {
      onPetChange(id);
      return;
    }
    setExtraPets(extraPets.map((e, i) => (i === petTab - 1 ? { petId: id, weightTier: null } : e)));
  };
  const petTabLabel = (n: number) =>
    locale === "en" ? "Pet #" + n : n === 1 ? "สัตว์เลี้ยง ตัวที่ 1" : "สัตว์เลี้ยงตัวที่ " + n;

  useEffect(() => {
    const units = Math.max(1, nights);
    const prev = prevStayUnitsRef.current;
    prevStayUnitsRef.current = units;
    if (prev == null || prev === units) return;
    setBoardingOpts((cur) => ({
      ...cur,
      nannyNights: cur.nannyNights === prev ? units : cur.nannyNights,
      cctvNights: cur.cctvNights === prev ? units : cur.cctvNights,
    }));
  }, [nights]);
  const nannyFee = !selectedRoom
    ? 0
    : nannyType === "REGULAR"
      ? NANNY_REGULAR_RATE * (nights > 0 ? nights : 1)
      : nannyType === "VIP"
        ? NANNY_VIP_RATE * (nights > 0 ? nights : 1)
        : 0;
  const cctvFee = selectedRoom && cctvRequested ? CCTV_ROOM_RATE : 0;

  const total = (() => {
    let sum = 0;
    for (const s of services) if (serviceIds.has(s.id)) sum += s.price;
    if (boardingCalc) sum += boardingCalc.total;
    else if (selectedRoom) sum += selectedRoom.pricePerNight * (nights > 0 ? nights : 1);
    for (const p of products) sum += (productQty[p.id] ?? 0) * p.price;
    return boardingCalc ? sum : sum + nannyFee + cctvFee;
  })();

  // นโยบายมัดจำ: ห้องพัก/บริการอื่นๆ ไม่มีมัดจำ (จ่ายเต็มจำนวนเสมอ) — จองอาบน้ำบังคับมัดจำ 300 ต่อออเดอร์เสมอ
  const depositAmount = isBathQueueBooking && !selectedRoom ? Math.min(BATH_DEPOSIT_AMOUNT, total) : 0;

  // รายการที่แสดงใน "สรุปออเดอร์" เรียงตามลำดับที่ผู้ใช้เลือก
  // (รายการที่ถูกเลือกอัตโนมัติ เช่น บริการที่รวมในอาบน้ำ จะต่อท้ายตามลำดับที่พบ)
  const activeSummaryKeys: string[] = [];
  for (const id of serviceIds) {
    if (services.some((s) => s.id === id)) activeSummaryKeys.push(`service:${id}`);
  }
  if (boardingCalc) {
    for (const l of boardingCalc.lines) activeSummaryKeys.push("bl:" + l.key);
  } else {
    if (selectedRoom) activeSummaryKeys.push("room");
    if (nannyFee > 0) activeSummaryKeys.push("nanny");
    if (cctvFee > 0) activeSummaryKeys.push("cctv");
  }
  for (const p of products) {
    if ((productQty[p.id] ?? 0) > 0) activeSummaryKeys.push(`product:${p.id}`);
  }
  const activeSummaryKeySet = new Set(activeSummaryKeys);
  const summaryKeys = [
    ...selectionOrder.filter((k) => activeSummaryKeySet.has(k)),
    ...activeSummaryKeys.filter((k) => !selectionOrder.includes(k)),
  ];
  const isDefaultFreeAddonKey = (key: string) => {
    if (!key.startsWith("service:")) return false;
    const id = key.slice("service:".length);
    const s = services.find((x) => x.id === id);
    return Boolean(s?.defaultOn && s.price === 0);
  };
  const primarySummaryKeys = summaryKeys.filter((k) => !isDefaultFreeAddonKey(k));
  const defaultFreeSummaryKeys = summaryKeys.filter((k) => isDefaultFreeAddonKey(k));

  // บันทึกลำดับของรายการที่ถูกเลือก/ถอนอัตโนมัติ (เช่น บริการที่รวมในอาบน้ำเมื่อเลือกลูกค้า/สัตว์เลี้ยง)
  // และตัดรายการที่ไม่แสดงแล้วออกจากลำดับ (เช่น พี่เลี้ยง/กล้อง เมื่อล้างห้อง)
  // (ปรับ state ระหว่าง render ตามแบบแผนของ React เมื่อรายการที่แสดงเปลี่ยน)
  const activeSummarySignature = activeSummaryKeys.join("|");
  const [prevSummarySignature, setPrevSummarySignature] = useState(activeSummarySignature);
  if (prevSummarySignature !== activeSummarySignature) {
    setPrevSummarySignature(activeSummarySignature);
    const kept = selectionOrder.filter((k) => activeSummaryKeySet.has(k));
    const keptSet = new Set(kept);
    const added = activeSummaryKeys.filter((k) => !keptSet.has(k));
    if (added.length > 0 || kept.length !== selectionOrder.length) {
      setSelectionOrder([...kept, ...added]);
    }
  }

  // ค้นหาลูกค้าแบบ autocomplete — เด้งรายการให้เลือกทีละตัวอักษร (debounce กันยิงถี่เกินไป)
  useEffect(() => {
    if (customer || !query.trim()) return;
    const timeoutId = setTimeout(() => {
      startTransition(async () => {
        const res = await searchCustomers(query);
        setResults(res as CustomerWithPets[]);
      });
    }, 250);
    return () => clearTimeout(timeoutId);
  }, [query, customer]);

  const showResults = !customer && query.trim().length > 0 && results.length > 0;

  function prefillFromPet(pet?: Pet) {
    if (!pet) return;
    // เปลี่ยนสัตว์เลี้ยง → เลือกช่วงน้ำหนักอัตโนมัติใหม่จากน้ำหนักของตัวนั้น
    setBoardingOpts((prev) => ({ ...prev, weightTier: null }));
    setVaccineComplete(pet.vaccineComplete ?? false);
    // จองอาบน้ำ: รายการที่รวมอยู่แล้ว (ไถเท้า/ไถท้อง/ไถก้น/บีบต่อม/เช็ดหู) ติ๊กให้อัตโนมัติตามชนิดสัตว์ — ถอนออกเองได้ภายหลัง
    if (isBathQueueBooking) {
      setServiceIds((prev) => {
        const next = new Set(prev);
        for (const s of services) {
          if (!s.defaultOn) continue;
          if (!s.speciesScope || s.speciesScope === pet.species) next.add(s.id);
          else next.delete(s.id);
        }
        return next;
      });
    }
  }

  function pickCustomer(c: CustomerWithPets) {
    setCustomer(c);
    setActivePetTab(0);
    setBoardingOpts((prev) => (prev.extraPets.length || prev.packageUse ? { ...prev, extraPets: [], packageUse: null } : prev));
    const firstPet = c.pets[0];
    setPetId(firstPet?.id ?? "");
    prefillFromPet(firstPet);
    setResults([]);
    setQuery("");
  }

  function onPetChange(id: string) {
    setPetId(id);
    prefillFromPet(customer?.pets.find((p) => p.id === id));
  }

  // อาบน้ำ/ตัดขน เลือกได้แบบเดียว (เหมือนตัวเลือกประเภทหลัก) ส่วนหมวดอื่น (รายการเพิ่มเติม/ทรีทเม้นต์/สปา/ฯลฯ) เลือกได้หลายรายการ
  function exclusiveKey(s: Service) {
    if (s.defaultOn) return null; // รายการที่รวมอยู่ในอาบน้ำแล้ว ถอน/ติ๊กอิสระต่อกัน ไม่เอ็กซ์คลูซีฟ
    if (s.category === "BATH" && !s.group) return "BATH";
    if (s.category === "GROOMING") return "GROOMING";
    return null;
  }

  function toggleService(id: string) {
    const svc = services.find((x) => x.id === id);
    const wasActive = serviceIds.has(id);
    const removedByExclusive: string[] = [];
    if (!wasActive) {
      const exKey = svc ? exclusiveKey(svc) : null;
      if (exKey) {
        for (const other of services) {
          if (other.id !== id && exclusiveKey(other) === exKey && serviceIds.has(other.id)) {
            removedByExclusive.push(other.id);
          }
        }
      }
    }
    setSelectionOrder((prev) => {
      const key = `service:${id}`;
      if (wasActive) return prev.filter((k) => k !== key);
      const kept = prev.filter((k) => !removedByExclusive.some((rid) => k === `service:${rid}`));
      return kept.includes(key) ? kept : [...kept, key];
    });
    setServiceIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        const key = svc ? exclusiveKey(svc) : null;
        if (key) {
          for (const other of services) {
            if (other.id !== id && exclusiveKey(other) === key) next.delete(other.id);
          }
        }
        next.add(id);
      }
      return next;
    });
  }

  function onRoomChange(id: string) {
    // เปลี่ยนห้อง (A → B) คงตำแหน่งเดิม, เลือกห้องครั้งแรกต่อท้าย, ล้างห้องออกจากลำดับ
    setSelectionOrder((prev) => {
      if (!id) return prev.filter((k) => k !== "room");
      return prev.includes("room") ? prev : [...prev, "room"];
    });
    setRoomId(id);
    const room = rooms.find((r) => r.id === id);
    // เปลี่ยนประเภทห้อง → เลือกห้องย่อยแรกให้อัตโนมัติ (ห้องที่ไม่มีห้องย่อย = ล้างค่า) — ถ้าห้องแรกไม่ว่างจะเลื่อนไปห้องที่ว่างให้
    unitLockedRef.current = false;
    setRoomUnitId(room?.units?.[0]?.id ?? "");
    if (room?.billingUnit === "PER_VISIT") {
      setCheckOutDate(checkInDate);
    } else if (useNewBoarding ? checkOutDate < checkInDate : checkOutDate <= checkInDate) {
      // งานห้องพักแบบใหม่: เช็คเอาท์วันเดียวกับเช็คอินได้ (ระบบตรวจรายวัน/รายชั่วโมงเอง)
      setCheckOutDate(addDaysThai(checkInDate, 1));
    }
  }

  function onCheckInDateChange(v: string) {
    setCheckInDate(v);
    if (isPerVisit) setCheckOutDate(v);
    else if (useNewBoarding ? checkOutDate < v : checkOutDate <= v) setCheckOutDate(addDaysThai(v, 1));
  }

  function setQty(id: string, delta: number) {
    const currentQty = productQty[id] ?? 0;
    const nextQty = Math.max(0, currentQty + delta);
    setSelectionOrder((prev) => {
      const key = `product:${id}`;
      if (nextQty === 0) return prev.filter((k) => k !== key);
      if (currentQty === 0 && !prev.includes(key)) return [...prev, key];
      return prev;
    });
    setProductQty((prev) => {
      const current = prev[id] ?? 0;
      const next = Math.max(0, current + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  }

  // ลบรายการออกจาก "สรุปออเดอร์" ทีละรายการ
  function removeSummaryItem(key: string) {
    if (key === "room") {
      // ล้างห้อง → พี่เลี้ยง/กล้องที่ผูกกับห้องจะหายไปจากสรุปด้วย (ลำดับถูกตัดออกให้อัตโนมัติ)
      setRoomId("");
      setNannyType("NONE");
      setCctvRequested(false);
      setSelectionOrder((prev) => prev.filter((k) => k !== "room" && k !== "nanny" && k !== "cctv"));
    } else if (key === "nanny") {
      setNannyType("NONE");
      setSelectionOrder((prev) => prev.filter((k) => k !== "nanny"));
    } else if (key === "cctv") {
      setCctvRequested(false);
      setSelectionOrder((prev) => prev.filter((k) => k !== "cctv"));
    } else if (key.startsWith("bl:")) {
      removeBoardingLine(key.slice(3));
    } else if (key.startsWith("service:")) {
      const id = key.slice("service:".length);
      setServiceIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      setSelectionOrder((prev) => prev.filter((k) => k !== key));
    } else if (key.startsWith("product:")) {
      const id = key.slice("product:".length);
      setProductQty((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      setSelectionOrder((prev) => prev.filter((k) => k !== key));
    }
  }


  function removeBoardingLine(k: string) {
    if (k === "room") {
      setRoomId("");
      setNannyType("NONE");
      setCctvRequested(false);
    } else if (k === "package") {
      patchBoarding({ package: "NONE" });
    } else if (k === "nanny") {
      setNannyType("NONE");
    } else if (k === "cctv") {
      setCctvRequested(false);
    } else if (k.startsWith("med:")) {
      const i = Number(k.slice(4));
      patchBoarding({ medications: boardingOpts.medications.filter((_, idx) => idx !== i) });
    } else if (k === "brush") {
      patchBoarding({ brushing: { ...boardingOpts.brushing, enabled: false } });
    } else if (k === "face") {
      patchBoarding({ faceWash: { ...boardingOpts.faceWash, enabled: false } });
    } else if (k.startsWith("other:")) {
      const i = Number(k.slice(6));
      patchBoarding({ others: boardingOpts.others.filter((_, idx) => idx !== i) });
    }
  }

  // ล้างรายการทั้งหมดในออเดอร์ (คงลูกค้า/สัตว์เลี้ยงและหมายเหตุไว้)
  function clearAllSummaryItems() {
    setRoomId("");
    setNannyType("NONE");
    setCctvRequested(false);
    setServiceIds(new Set());
    setProductQty({});
    setSelectionOrder([]);
  }

  const removeItemLabel = locale === "en" ? "Remove this item" : "ลบรายการนี้";
  const renderRemoveButton = (key: string) => (
    <button
      type="button"
      onClick={() => removeSummaryItem(key)}
      aria-label={removeItemLabel}
      title={removeItemLabel}
      className="-my-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
    >
      <X className="h-3.5 w-3.5" />
    </button>
  );

  const unitRoomId = selectedRoom && (selectedRoom.units?.length ?? 0) > 0 ? selectedRoom.id : "";
  const unitsKey = (selectedRoom?.units ?? []).map((u) => u.id).join(",");
  useEffect(() => {
    if (!unitRoomId) return;
    let cancelled = false;
    getBookedRoomUnitIdsAction(
      unitRoomId,
      checkInDate,
      checkInTime,
      checkOutDate,
      checkOutTime,
      isEdit ? orderId : undefined
    )
      .then((ids) => {
        if (cancelled) return;
        const booked = new Set(ids);
        setBookedUnitIds(booked);
        // ห้องย่อยที่ระบบเลือกให้ (ไม่ได้ระบุมาเอง) ถ้าไม่ว่าง → เลื่อนไปห้องย่อยแรกที่ว่าง
        if (unitLockedRef.current) return;
        const unitIds = unitsKey ? unitsKey.split(",") : [];
        setRoomUnitId((cur) => {
          if (!cur || !booked.has(cur)) return cur;
          return unitIds.find((id) => !booked.has(id)) ?? cur;
        });
      })
      .catch(() => {
        if (!cancelled) setBookedUnitIds(new Set());
      });
    return () => {
      cancelled = true;
    };
  }, [unitRoomId, unitsKey, checkInDate, checkInTime, checkOutDate, checkOutTime, isEdit, orderId]);

  const roomUnits = selectedRoom?.units ?? [];
  // ใช้ผลเช็คเฉพาะเมื่อยังเลือกประเภทห้องที่มีห้องย่อยอยู่
  const activeBookedUnitIds = unitRoomId ? bookedUnitIds : EMPTY_UNIT_SET;
  const selectedUnitBooked = !!unitRoomId && !!roomUnitId && activeBookedUnitIds.has(roomUnitId);
  const allUnitsBooked =
    !!unitRoomId && roomUnits.length > 0 && roomUnits.every((u) => activeBookedUnitIds.has(u.id));

  function submit() {
    if (selectedUnitBooked || allUnitsBooked) {
      toast.error(
        allUnitsBooked
          ? locale === "en"
            ? "No rooms available for the selected dates"
            : "ไม่มีห้องว่างในช่วงเวลาดังกล่าว"
          : locale === "en"
            ? "This room is already booked for the selected dates. Please choose another room."
            : "ห้องนี้ถูกจองแล้วในช่วงเวลาดังกล่าว กรุณาเลือกห้องอื่น"
      );
      return;
    }
    if (!customer) {
      toast.error(t.orders.form.selectCustomerError);
      return;
    }
    if (boardingCalc?.problem === "NO_PET") {
      toast.error(bt.selectPetFirst);
      return;
    }
    if (stayInvalid) {
      toast.error(bt.stayInvalid);
      return;
    }
    if (boardingCalc?.problem === "NO_WEIGHT_TIER") {
      toast.error(bt.noWeightWarning);
      return;
    }
    if (packageShareBlocked && (boardingOpts.package !== "NONE" || packageInUse)) {
      toast.error(bt.packageShareBlocked);
      return;
    }
    const productLines = Object.entries(productQty)
      .filter(([, q]) => q > 0)
      .map(([productId, quantity]) => ({ productId, quantity }));

    const payload = {
      customerId: customer.id,
      petId: petId || null,
      roomId: roomId || null,
      roomUnitId: roomId && roomUnitId ? roomUnitId : null,
      checkInDate: roomId ? checkInDate : undefined,
      checkInTime: roomId ? checkInTime : undefined,
      checkOutDate: roomId ? checkOutDate : undefined,
      checkOutTime: roomId ? checkOutTime : undefined,
      nannyType: roomId ? nannyType : "NONE",
      cctvRequested: roomId ? cctvRequested : false,
      useBoardingPricing: boardingActive,
      boardingOptions: boardingActive ? effectiveBoardingOpts : undefined,
      depositAmount,
      vaccineComplete: roomId ? vaccineComplete : false,
      serviceIds: [...serviceIds],
      productLines,
      note,
      appointmentDate: isQueueBooking ? queueDate : appointmentDate,
      appointmentTime: isQueueBooking ? queueTime : appointmentTime,
      queueType,
    };

    startTransition(async () => {
      const res =
        isEdit && orderId ? await updateOrder(orderId, payload) : await createOrder(payload);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? t.orders.form.genericSuccess);
      router.push(`/orders/${res.id ?? orderId}`);
    });
  }

  const selectedPetSpecies = customer?.pets.find((p) => p.id === petId)?.species;

  const speciesFilteredServices = useMemo(
    () =>
      services.filter(
        (s) => !s.speciesScope || !selectedPetSpecies || s.speciesScope === selectedPetSpecies
      ),
    [services, selectedPetSpecies]
  );

  const defaultOnServices = useMemo(
    () =>
      speciesFilteredServices
        .filter((s) => s.defaultOn)
        .sort((a, b) => a.price - b.price || a.name.localeCompare(b.name, "th")),
    [speciesFilteredServices]
  );

  const groupedServices = useMemo(() => {
    const map: Record<string, Service[]> = {};
    for (const s of speciesFilteredServices) {
      if (s.defaultOn) continue;
      const key = s.category === "BATH" && s.group ? s.group : s.category;
      (map[key] ??= []).push(s);
    }
    // เรียงรายการในแต่ละหมวดตามราคาจากน้อยไปมาก (ราคาเท่ากันเรียงตามชื่อ) — ลำดับของหมวด
    // ยังเป็น GROUP_ORDER เหมือนเดิม
    for (const list of Object.values(map)) {
      list.sort((a, b) => a.price - b.price || a.name.localeCompare(b.name, "th"));
    }
    return Object.fromEntries(
      GROUP_ORDER.filter((k) => map[k]?.length).map((k) => [k, map[k]])
    );
  }, [speciesFilteredServices]);

  const serviceIcon = (key: string) =>
    key === "GROOMING" ? Scissors : key === "BATH" ? Bath : ClipboardCheck;

  const groupLabel = (key: string) =>
    key in t.labels.serviceGroup
      ? t.labels.serviceGroup[key as keyof typeof t.labels.serviceGroup]
      : t.labels.serviceCategory[key as keyof typeof t.labels.serviceCategory];

  return (
    // แท็บเล็ต (768–1279px): ฟอร์มซ้าย สรุปออเดอร์ขวาความกว้างคงที่ เลื่อนตามตลอด · จอคอมแบ่ง 2:1 เหมือนเดิม
    <div className="grid gap-6 md:max-xl:grid-cols-[minmax(0,1fr)_17.5rem] md:max-xl:gap-5 xl:grid-cols-3">
      <div className="min-w-0 space-y-6 md:max-xl:space-y-5 xl:col-span-2">
        {/* วันและเวลาคิว — แก้ได้ ไม่ใช่แค่โชว์ค่าที่มาจากปฏิทิน */}
        {isQueueBooking && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarClock className="h-4 w-4" /> {t.orders.form.queueSectionTitle}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-[1fr_auto] gap-2 sm:max-w-sm">
                <ThaiDatePicker
                  className="min-w-0"
                  value={queueDate}
                  min={isEdit ? undefined : todayThaiStr()}
                  clearable={false}
                  onChange={(v) => v && setQueueDate(v)}
                />
                <Input
                  type="time"
                  value={queueTime}
                  onChange={(e) => setQueueTime(e.target.value)}
                  className="w-32"
                />
              </div>
            </CardContent>
          </Card>
        )}

        {/* 1. ลูกค้า */}
        <Card className="overflow-visible">
          <CardHeader>
            <CardTitle className="text-base">{t.orders.form.step1Title}</CardTitle>
          </CardHeader>
          <CardContent className="overflow-visible">
            {customer ? (
              <div className="flex items-center justify-between rounded-lg border bg-accent/40 p-3">
                <div>
                  <div className="flex items-center gap-2 font-medium">
                    <UserCheck className="h-4 w-4 text-primary" />
                    {customer.name}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {customer.phone} · {t.orders.form.petsCount(customer.pets.length)}
                  </div>
                </div>
                {!isEdit && (
                  <Button variant="ghost" size="sm" onClick={() => {
                    setCustomer(null);
                    setActivePetTab(0);
                    setBoardingOpts((prev) => (prev.extraPets.length || prev.packageUse ? { ...prev, extraPets: [], packageUse: null } : prev));
                  }}>
                    <X /> {t.orders.form.changeCustomer}
                  </Button>
                )}
              </div>
            ) : (
              <div className="relative">
                <div className="flex gap-2">
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t.orders.form.searchPlaceholder}
                    aria-label={t.orders.form.searchPlaceholder}
                  />
                  {/* ปุ่มค้นหาคอมเม้นปิดไว้ก่อน — เปลี่ยนเป็น autocomplete เด้งผลอัตโนมัติแทน
                  <Button type="button" variant="secondary" onClick={doSearch} disabled={searching}>
                    {searching ? <Loader2 className="animate-spin" /> : <Search />}
                    {t.common.search}
                  </Button>
                  */}
                  {isPending && <Loader2 className="mt-2.5 h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}
                </div>
                {showResults && (
                  <div className="absolute top-full z-20 mt-1 w-full divide-y rounded-lg border bg-popover shadow-md">
                    {results.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => pickCustomer(c)}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-accent"
                      >
                        <span>
                          <span className="font-medium">{c.name}</span>
                          <span className="text-muted-foreground"> · {c.phone}</span>
                        </span>
                        <span className="flex items-center gap-0.5 text-xs text-muted-foreground">
                          {c.pets.map((p) => (
                            <SpeciesIcon key={p.id} species={p.species} className="h-3.5 w-3.5" />
                          ))}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {customer && customer.pets.length > 0 && useNewBoarding && (
              <div className="mt-4 flex flex-wrap items-center gap-2" role="tablist" aria-label={t.orders.form.petLabel}>
                {petTabIds.map((id, idx) => {
                  const active = idx === petTab;
                  return (
                    <span
                      key={idx}
                      className={cn(
                        "inline-flex h-9 items-center rounded-xl border text-sm transition-colors",
                        active
                          ? "border-[#E0457B] bg-[#FFF3F7] font-semibold text-[#E0457B] dark:border-primary dark:bg-primary/10 dark:text-primary"
                          : "border-[#F3D5E1] bg-white font-medium text-gray-700 hover:bg-[#FFF8FA] dark:border-border dark:bg-background dark:text-foreground"
                      )}
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActivePetTab(idx)}
                        className={cn("h-full rounded-xl px-3.5 outline-none focus-visible:ring-2 focus-visible:ring-[#E0457B]/30", idx > 0 && "pr-1.5")}
                      >
                        {petTabLabel(idx + 1)}
                      </button>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => removePetTab(idx)}
                          aria-label={(locale === "en" ? "Remove " : "ลบ") + petTabLabel(idx + 1)}
                          title={(locale === "en" ? "Remove " : "ลบ") + petTabLabel(idx + 1)}
                          className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-[#FFEBF2] hover:text-[#C84B7A] dark:hover:bg-primary/15"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
                {remainingPets.length > 0 && (
                  <button
                    type="button"
                    onClick={addPetTab}
                    aria-label={locale === "en" ? "Add pet" : "เพิ่มสัตว์เลี้ยง"}
                    title={locale === "en" ? "Add pet" : "เพิ่มสัตว์เลี้ยง"}
                    className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E0457B] text-[#E0457B] transition-colors outline-none hover:bg-[#FFF3F7] focus-visible:ring-2 focus-visible:ring-[#E0457B]/30 dark:border-primary dark:text-primary dark:hover:bg-primary/10"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            {customer && customer.pets.length > 0 && (
              <div className={cn("mt-4 space-y-2", useNewBoarding && "mt-3")}>
                {!useNewBoarding && <Label>{t.orders.form.petLabel}</Label>}
                <Select
                  value={useNewBoarding ? activeTabPetId : petId}
                  onValueChange={(v) => (useNewBoarding ? onPetTabSelect(v ?? "") : onPetChange(v ?? ""))}
                  items={customer.pets.map((p) => ({
                    value: p.id,
                    label: p.name,
                  }))}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={t.orders.form.selectPet} />
                  </SelectTrigger>
                  <SelectContent>
                    {customer.pets.map((p) => {
                      const alreadyPicked = useNewBoarding && p.id !== activeTabPetId && petTabIds.includes(p.id);
                      return (
                        <SelectItem key={p.id} value={p.id} disabled={alreadyPicked}>
                          {p.name}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            )}
          </CardContent>
        </Card>


        {/* 2. น้ำหนัก — เฉพาะงานห้องพัก */}
        {useNewBoarding && (
          <BoardingWeightSection
            locale={locale}
            pet={
              activeTabPet
                ? {
                    id: activeTabPet.id,
                    name: activeTabPet.name,
                    species: activeTabPet.species,
                    weightKg: activeTabPet.weightKg ?? null,
                  }
                : null
            }
            tier={tabPetTier}
            autoTier={tabPetAutoTier}
            onTierChange={(tier: DogWeightTier) =>
              petTab === 0
                ? patchBoarding({ weightTier: tier })
                : setExtraPets(extraPets.map((e, i) => (i === petTab - 1 ? { ...e, weightTier: tier } : e)))
            }
          />
        )}

        {/* 2. ห้องพัก / คอก / พื้นที่ — จองอาบน้ำไม่มีห้องพัก */}
        {!isBathQueueBooking && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              {!useNewBoarding && <BedDouble className="h-4 w-4" />} {useNewBoarding ? bt.roomTitle : t.orders.form.step2Title}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Select
              value={roomId}
              onValueChange={(v) => onRoomChange(v ?? "")}
              items={rooms.map((r) => ({
                value: r.id,
                label: r.name.startsWith("ห้อง ") ? stripRoomPrefix(r.name) : `${r.categoryName} · ${stripRoomPrefix(r.name)}`,
              }))}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t.orders.form.selectRoomPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {roomsByCategory.map(({ categoryId, categoryName, rooms: roomsInCat }, groupIndex) => (
                  <Fragment key={categoryId}>
                    {groupIndex > 0 && <SelectSeparator className="my-1.5" />}
                    <SelectGroup>
                      <SelectLabel className="mx-0.5 mb-1 rounded-md bg-primary/10 px-2 py-1.5 text-xs font-semibold text-primary">
                        {categoryName}
                      </SelectLabel>
                      {roomsInCat.map((r) => (
                        <SelectItem key={r.id} value={r.id} className="py-1.5">
                          <span className="truncate">{stripRoomPrefix(r.name)}</span>
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </Fragment>
                ))}
              </SelectContent>
            </Select>

            {/* ห้องย่อย — แสดงเฉพาะประเภทห้องที่มีห้องย่อย */}
            {selectedRoom && (selectedRoom.units?.length ?? 0) > 0 && (
              <Select
                value={roomUnitId}
                onValueChange={(v) => {
                  unitLockedRef.current = true;
                  setRoomUnitId(v ?? "");
                }}
                items={selectedRoom.units!.map((u) => ({
                  value: u.id,
                  label: roomUnitDisplayName(u.name, locale),
                }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={locale === "en" ? "Select sub-room" : "เลือกห้อง"} />
                </SelectTrigger>
                <SelectContent>
                  {selectedRoom.units!.map((u) => {
                    const booked = activeBookedUnitIds.has(u.id);
                    return (
                      <SelectItem key={u.id} value={u.id} disabled={booked} className="py-1.5">
                        <span className="flex w-full items-center justify-between gap-3">
                          <span>{roomUnitDisplayName(u.name, locale)}</span>
                          {booked && (
                            <span className="rounded-full bg-red-50 px-2 py-px text-[10px] font-semibold text-red-600 dark:bg-red-950/40 dark:text-red-300">
                              {locale === "en" ? "Booked" : "ไม่ว่าง"}
                            </span>
                          )}
                        </span>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            )}
            {selectedRoom && (selectedRoom.units?.length ?? 0) > 0 && (allUnitsBooked || selectedUnitBooked) && (
              <p className="-mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                {allUnitsBooked
                  ? locale === "en"
                    ? "No rooms available for the selected dates"
                    : "ไม่มีห้องว่างในช่วงเวลาดังกล่าว"
                  : locale === "en"
                    ? "This room is already booked for the selected dates. Please choose another room."
                    : "ห้องนี้ถูกจองแล้วในช่วงเวลาดังกล่าว กรุณาเลือกห้องอื่น"}
              </p>
            )}

            {selectedRoom && (
              <>
                <div className="flex flex-wrap gap-2 text-xs">
                  <Badge variant="secondary">{t.labels.billingUnit[selectedRoom.billingUnit]}</Badge>
                  {selectedRoom.hasAir && <Badge variant="secondary">{t.settings.rooms.hasAir}</Badge>}
                  {selectedRoom.hasFan && <Badge variant="secondary">{t.settings.rooms.hasFan}</Badge>}
                  {selectedRoom.equipment
                    ?.split(",")
                    .map((e) => e.trim())
                    .filter(Boolean)
                    .map((e) => (
                      <Badge
                        key={e}
                        variant="outline"
                        className={cn(
                          "h-auto max-w-full whitespace-normal",
                          e.startsWith("*") && "border-amber-300 text-amber-700 dark:border-amber-700 dark:text-amber-300"
                        )}
                      >
                        {e}
                      </Badge>
                    ))}
                </div>

                {!useNewBoarding && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <div className="grid grid-cols-[1fr_auto] gap-2">
                      <div className="flex h-8 min-w-0 items-center gap-1.5 rounded-lg border border-input bg-transparent pr-1 pl-2.5 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-[button:disabled]:bg-input/50 has-[button:disabled]:opacity-50 dark:bg-input/30 dark:has-[button:disabled]:bg-input/80">
                        <span aria-hidden="true" className="shrink-0 text-xs text-muted-foreground">
                          {t.orders.form.checkInLabel}
                        </span>
                        <ThaiDatePicker
                          className="h-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-0 hover:bg-transparent focus-visible:border-0 focus-visible:ring-0 disabled:bg-transparent disabled:opacity-100 dark:bg-transparent dark:disabled:bg-transparent"
                          aria-label={t.orders.form.checkInLabel}
                          value={checkInDate}
                          clearable={false}
                          onChange={(v) => v && onCheckInDateChange(v)}
                        />
                      </div>
                      <Input
                        type="time"
                        aria-label={t.orders.form.checkInLabel}
                        value={checkInTime}
                        onChange={(e) => setCheckInTime(e.target.value)}
                        className="w-32"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="grid grid-cols-[1fr_auto] gap-2">
                      <div className="flex h-8 min-w-0 items-center gap-1.5 rounded-lg border border-input bg-transparent pr-1 pl-2.5 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-[button:disabled]:bg-input/50 has-[button:disabled]:opacity-50 dark:bg-input/30 dark:has-[button:disabled]:bg-input/80">
                        <span aria-hidden="true" className="shrink-0 text-xs text-muted-foreground">
                          {t.orders.form.checkOutLabel}
                        </span>
                        <ThaiDatePicker
                          className="h-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-0 hover:bg-transparent focus-visible:border-0 focus-visible:ring-0 disabled:bg-transparent disabled:opacity-100 dark:bg-transparent dark:disabled:bg-transparent"
                          aria-label={t.orders.form.checkOutLabel}
                          value={checkOutDate}
                          min={checkInDate}
                          disabled={isPerVisit}
                          clearable={false}
                          onChange={(v) => v && setCheckOutDate(v)}
                        />
                      </div>
                      <Input
                        type="time"
                        aria-label={t.orders.form.checkOutLabel}
                        value={checkOutTime}
                        onChange={(e) => setCheckOutTime(e.target.value)}
                        className="w-32"
                      />
                    </div>
                  </div>
                </div>
                )}
                <div
                  className={cn(
                    "flex items-center justify-between gap-4 rounded-2xl bg-[#FFEBF2] px-5 py-3.5 dark:bg-primary/10",
                    useNewBoarding && "@container flex-wrap gap-2 px-3 py-2 sm:flex-nowrap"
                  )}
                >
                  <div
                    className={cn(
                      "flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2",
                      useNewBoarding && "flex-1 gap-x-2 gap-y-2 sm:flex-nowrap"
                    )}
                  >
                    <span className="flex shrink-0 items-center gap-1.5">
                      {isPerVisit ? (
                        <Sun className="h-5 w-5 shrink-0 text-[#C84B7A]" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <BedDouble className="h-5 w-5 shrink-0 text-[#C84B7A]" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span className="text-[13.5px] font-bold whitespace-nowrap text-gray-900 tabular-nums dark:text-foreground">
                        {isPerVisit
                          ? `1 ${t.orders.form.perVisitUnit}`
                          : boardingActive && detectedStay?.ok
                            ? detectedStay.billingMode === "OVERNIGHT"
                              ? t.orders.form.nightsCount(detectedStay.nights)
                              : detectedStay.billingMode === "DAILY"
                                ? bt.stayDaily(detectedStay.hours)
                                : bt.stayHourly(detectedStay.hours)
                            : boardingActive && stayInvalid
                              ? "—"
                              : t.orders.form.nightsCount(nights)}
                      </span>
                    </span>
                    <span aria-hidden="true" className="hidden h-7 w-px shrink-0 bg-[#F2C3D4] sm:block" />
                    {useNewBoarding ? (
                      // เช็คอิน/เช็คเอาท์อยู่แถวเดียวเมื่อกล่องกว้างพอเท่านั้น (วัดจากกล่อง ไม่ใช่จอ) แคบกว่านั้นซ้อนกัน 2 บรรทัด
                      <div className="grid min-w-0 flex-1 grid-cols-1 items-center gap-2 @max-[365px]:basis-full @[720px]:grid-cols-[1fr_auto_1fr]">
                        <div className="flex h-11 w-full items-center justify-between gap-2 rounded-full border border-[#F6CBDA] bg-white px-4 shadow-[0_1px_2px_rgba(200,75,122,0.08)] transition-colors focus-within:border-[#E0457B] focus-within:ring-3 focus-within:ring-[#E0457B]/15 dark:border-primary/30 dark:bg-background">
                          <span aria-hidden="true" className="shrink-0 text-[14px] font-medium text-[#C84B7A] dark:text-primary">
                            {t.orders.form.checkInLabel}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <ThaiDatePicker
                              className="h-full w-auto shrink-0 cursor-pointer rounded-md border-0 bg-transparent px-0.5 text-[16px] font-semibold tabular-nums whitespace-nowrap hover:bg-[#FFEBF2] focus-visible:ring-2 focus-visible:ring-[#E0457B]/25 dark:bg-transparent dark:hover:bg-primary/10"
                              aria-label={t.orders.form.checkInLabel}
                              value={checkInDate}
                              clearable={false}
                              onChange={(v) => v && onCheckInDateChange(v)}
                              triggerContent={<span>{formatStayDateShort(checkInDate, locale)}</span>}
                            />
                            <span aria-hidden="true" className="text-[15px] text-[#C84B7A]/60 dark:text-primary/60">·</span>
                            <BadgeTimeField
                              ariaLabel={t.orders.form.checkInLabel}
                              value={checkInTime}
                              onChange={setCheckInTime}
                            />
                          </span>
                        </div>
                        <ArrowRight
                          className="hidden h-4 w-4 shrink-0 text-[#C84B7A] @[720px]:block dark:text-primary"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                        <div className="flex h-11 w-full items-center justify-between gap-2 rounded-full border border-[#F6CBDA] bg-white px-4 shadow-[0_1px_2px_rgba(200,75,122,0.08)] transition-colors focus-within:border-[#E0457B] focus-within:ring-3 focus-within:ring-[#E0457B]/15 dark:border-primary/30 dark:bg-background">
                          <span aria-hidden="true" className="shrink-0 text-[14px] font-medium text-[#C84B7A] dark:text-primary">
                            {t.orders.form.checkOutLabel}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <ThaiDatePicker
                              className="h-full w-auto shrink-0 cursor-pointer rounded-md border-0 bg-transparent px-0.5 text-[16px] font-semibold tabular-nums whitespace-nowrap hover:bg-[#FFEBF2] focus-visible:ring-2 focus-visible:ring-[#E0457B]/25 disabled:pointer-events-none disabled:opacity-100 dark:bg-transparent dark:hover:bg-primary/10"
                              aria-label={t.orders.form.checkOutLabel}
                              value={checkOutDate}
                              min={checkInDate}
                              disabled={isPerVisit}
                              clearable={false}
                              onChange={(v) => v && setCheckOutDate(v)}
                              triggerContent={<span>{formatStayDateShort(checkOutDate, locale)}</span>}
                            />
                            <span aria-hidden="true" className="text-[15px] text-[#C84B7A]/60 dark:text-primary/60">·</span>
                            <BadgeTimeField
                              ariaLabel={t.orders.form.checkOutLabel}
                              value={checkOutTime}
                              onChange={setCheckOutTime}
                            />
                          </span>
                        </div>
                      </div>
                    ) : (
                    <span className="flex min-w-0 items-center gap-3">
                      <CalendarDays className="h-6 w-6 shrink-0 text-[#C84B7A]" strokeWidth={1.75} aria-hidden="true" />
                      <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[15px] font-semibold tracking-tight text-gray-900 tabular-nums dark:text-foreground">
                        {isPerVisit ? (
                          <>
                            <span className="whitespace-nowrap">{formatStayDateShort(checkInDate, locale)}</span>
                            <span aria-hidden="true" className="text-[#C84B7A]/70">·</span>
                            <span className="whitespace-nowrap">
                              {checkInTime} – {checkOutTime}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="whitespace-nowrap">
                              {formatStayDateShort(checkInDate, locale)} {checkInTime}
                            </span>
                            <ArrowRight
                              className="h-4 w-4 shrink-0 text-gray-600 dark:text-foreground"
                              strokeWidth={1.8}
                              aria-hidden="true"
                            />
                            <span className="whitespace-nowrap">
                              {formatStayDateShort(checkOutDate, locale)} {checkOutTime}
                            </span>
                          </>
                        )}
                      </span>
                    </span>
                    )}
                  </div>
                  <PawPrint
                    className={cn(
                      "h-5 w-5 shrink-0 rotate-12 fill-[#F5B7CC] text-[#F5B7CC]",
                      useNewBoarding && "hidden 2xl:block"
                    )}
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </div>
                {boardingActive && stayInvalid && (
                  <p className="text-xs font-medium text-destructive" role="alert">
                    {bt.stayInvalid}
                  </p>
                )}


                {boardingActive && selectedRoom && (
                  <>
                    {boardingCalc && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-dashed border-primary/30 bg-primary/5 px-4 py-2 text-xs">
                        {boardingCalc.problem ? (
                          <span className="font-medium text-amber-600 dark:text-amber-400">
                            {boardingCalc.problem === "NO_PET" ? bt.selectPetFirst : bt.pricePending}
                          </span>
                        ) : (
                          <>
                            <span className="text-muted-foreground">{bt.base}</span>
                            <span className="font-semibold tabular-nums">{formatBaht(boardingCalc.baseRate)}</span>
                            {boardingCalc.surcharge > 0 && (
                              <>
                                <span className="text-muted-foreground">+</span>
                                <span className="text-muted-foreground">
                                  {bt.roomSurcharge} {shortRoomSummaryName(selectedRoom.name, locale)}
                                </span>
                                <span className="font-semibold tabular-nums">{formatBaht(boardingCalc.surcharge)}</span>
                              </>
                            )}
                            {detectedMode === "HOURLY" && detectedStay?.ok && (
                              <span className="text-muted-foreground tabular-nums">
                                × {detectedStay.hours} {bt.hoursShort}
                              </span>
                            )}
                            <span className="text-muted-foreground">=</span>
                            <span className="font-bold text-primary tabular-nums">
                              {detectedMode === "HOURLY"
                                ? formatBaht(boardingCalc.roomTotal)
                                : formatBaht(boardingCalc.effectiveRate)}
                              {detectedMode === "HOURLY" ? null : bt.perUnit(detectedMode)}
                            </span>
                            {boardingCalc.packagePaidNights > 0 && (
                              <>
                                <span className="text-muted-foreground tabular-nums">
                                  × {boardingCalc.packagePaidNights} {bt.nightsUnit} =
                                </span>
                                <span className="font-bold text-primary tabular-nums">
                                  {formatBaht(boardingCalc.effectiveRate * boardingCalc.packagePaidNights)}
                                </span>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    )}
                    {boardingCalc && !boardingCalc.problem && boardingCalc.lateFee > 0 && detectedStay?.ok && detectedStay.late !== "NONE" && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
                        <span>
                          {bt.lateNote(
                            detectedStay.late,
                            locale === "en"
                              ? translateBoardingDetail(lateDurationText(detectedStay.lateMinutes))
                              : lateDurationText(detectedStay.lateMinutes)
                          )}
                        </span>
                        <span className="font-bold tabular-nums">+{formatBaht(boardingCalc.lateFee)}</span>
                      </div>
                    )}
                    <BoardingPackagePicker
                      locale={locale}
                      value={boardingOpts.package}
                      onChange={(p) => patchBoarding(p === "NONE" ? { package: p } : { package: p, packageUse: null })}
                      owned={ownedForPicker}
                      usingOrderId={packageInUse?.orderId ?? null}
                      onUse={(id) => patchBoarding(id ? { package: "NONE", packageUse: { orderId: id, nights: 0 } } : { packageUse: null })}
                      pastStays={pastBoardingStays}
                      fiveEligible={(boardingCalc?.fiveFreeOneEligible ?? pastBoardingStays > 3)}
                      overnight={detectedMode === "OVERNIGHT"}
                      nights={stayUnitsForBoarding}
                      freeUnits={boardingCalc?.freeUnits ?? 0}
                      shareBlocked={packageShareBlocked}
                    />
                  </>
                )}

                {!boardingActive && (<>
                <div className="space-y-1.5">
                  <Label className="text-xs">{t.orders.form.nannyCheckbox}</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["NONE", "REGULAR", "VIP"] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                            setNannyType(opt);
                            // ปกติ ↔ VIP คงตำแหน่งเดิม, เลือกครั้งแรกต่อท้าย, "ไม่มี" ออกจากลำดับ
                            setSelectionOrder((prev) => {
                              if (opt === "NONE") return prev.filter((k) => k !== "nanny");
                              return prev.includes("nanny") ? prev : [...prev, "nanny"];
                            });
                          }}
                        className={cn(
                          "rounded-lg border p-2.5 text-center text-xs transition-colors",
                          nannyType === opt ? "border-primary bg-primary/10 font-medium" : "hover:bg-accent"
                        )}
                      >
                        <div>
                          {opt === "NONE"
                            ? t.orders.form.nannyNone
                            : opt === "REGULAR"
                              ? t.orders.form.nannyRegular
                              : t.orders.form.nannyVip}
                        </div>
                        {opt !== "NONE" && (
                          <div className="text-muted-foreground">
                            {formatBaht(opt === "REGULAR" ? NANNY_REGULAR_RATE : NANNY_VIP_RATE)}
                            {t.orders.form.perNightUnitSuffix}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={cctvRequested}
                    onChange={(e) => {
                    const checked = e.target.checked;
                    setCctvRequested(checked);
                    setSelectionOrder((prev) => {
                      if (!checked) return prev.filter((k) => k !== "cctv");
                      return prev.includes("cctv") ? prev : [...prev, "cctv"];
                    });
                  }}
                    className="h-4 w-4 accent-primary"
                  />
                  <Video className="h-4 w-4 text-muted-foreground" />
                  {t.orders.form.cctvCheckbox} ({formatBaht(CCTV_ROOM_RATE)})
                </label>
                </>)}
              </>
            )}
          </CardContent>
        </Card>
        )}

        {/* 4. บริการเสริม — เฉพาะงานห้องพักที่เลือกห้องแล้ว */}
        {boardingActive && (
          <BoardingAddonsSection
            locale={locale}
            nannyType={nannyType}
            onNannyChange={(opt) => {
              setNannyType(opt);
              setSelectionOrder((prev) => {
                if (opt === "NONE") return prev.filter((k) => k !== "nanny");
                return prev.includes("nanny") ? prev : [...prev, "nanny"];
              });
            }}
            cctvRequested={cctvRequested}
            onCctvChange={(checked) => {
              setCctvRequested(checked);
              setSelectionOrder((prev) => {
                if (!checked) return prev.filter((k) => k !== "cctv");
                return prev.includes("cctv") ? prev : [...prev, "cctv"];
              });
            }}
            options={boardingOpts}
            onOptionsChange={patchBoarding}
            defaultUnits={stayUnitsForBoarding}
          />
        )}


        {/* 3. บริการ (จองอาบน้ำไม่มีขั้นห้องพัก จึงเลื่อนเป็นข้อ 2) */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {isBathQueueBooking
                ? t.orders.form.step3Title.replace(/^3\./, "2.")
                : useNewBoarding
                  ? bt.servicesTitle
                  : t.orders.form.step3Title}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {Object.entries(groupedServices).map(([key, list]) => {
              const Icon = serviceIcon(key);
              return (
                <div key={key}>
                  <div className="mb-2 flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
                    <Icon className="h-4 w-4" />
                    {groupLabel(key)}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {list.map((s) => {
                      const active = serviceIds.has(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => toggleService(s.id)}
                          className={cn(
                            "flex items-center justify-between rounded-lg border p-3 text-left text-sm transition-colors",
                            active
                              ? "border-primary bg-primary/10"
                              : "hover:bg-accent"
                          )}
                        >
                          <span className={cn(active && "font-medium")}>{s.name}</span>
                          <span className="text-muted-foreground">{formatBaht(s.price)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {defaultOnServices.length > 0 && (
              <div>
                <div className="mb-2 text-sm font-medium text-muted-foreground">
                  {t.orders.form.defaultServicesTitle}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {defaultOnServices.map((s) => {
                    const active = serviceIds.has(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleService(s.id)}
                        className={cn(
                          "flex items-center justify-between rounded-lg border p-3 text-left text-sm transition-colors",
                          active ? "border-primary bg-primary/10" : "hover:bg-accent"
                        )}
                      >
                        <span className={cn(active && "font-medium")}>{s.name}</span>
                        <span className="text-muted-foreground">{formatBaht(s.price)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 4. สินค้า — คอมเม้นปิดไว้ก่อนสำหรับโหมดจองอาบน้ำ */}
        {!isBathQueueBooking && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                {!useNewBoarding && <ShoppingBag className="h-4 w-4" />} {useNewBoarding ? (locale === "en" ? "6. Additional" : "6. เพิ่มเติม") : t.orders.form.step4Title}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ProductPicker products={products} qty={productQty} onStep={setQty} t={t} />
            </CardContent>
          </Card>
        )}
      </div>

      {/* สรุป */}
      <div className="min-w-0">
        {/* แท็บเล็ตจอเตี้ย: ถ้ารายการเยอะให้เลื่อนในการ์ด ปุ่มยืนยันจะได้ไม่ตกขอบจอ */}
        <Card className="md:sticky md:top-20 md:max-xl:max-h-[calc(100dvh-6rem)] md:max-xl:overflow-y-auto">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">{t.orders.form.orderSummary}</CardTitle>
            {summaryKeys.length > 0 && (
              <button
                type="button"
                onClick={clearAllSummaryItems}
                className="-mr-1 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {locale === "en" ? "Clear all" : "ล้างทั้งหมด"}
              </button>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5 text-sm">
              {primarySummaryKeys.map((key) => {
                if (key.startsWith("bl:") && boardingCalc) {
                  const line = boardingCalc.lines.find((l) => "bl:" + l.key === key);
                  if (!line) return null;
                  return (
                    <div key={key} className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className={cn("leading-snug", line.subtotal < 0 ? "text-primary" : "text-muted-foreground")}>
                          {orderItemDisplayName(line.name, locale)}
                        </div>
                        {line.detail && (
                          <div className="mt-0.5 text-xs text-muted-foreground/80 tabular-nums">
                            {locale === "en" ? translateBoardingDetail(line.detail) : line.detail}
                          </div>
                        )}
                      </div>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <span className={cn("tabular-nums", line.subtotal < 0 && "text-primary")}>
                          {line.subtotal < 0 ? "-" + formatBaht(-line.subtotal) : formatBaht(line.subtotal)}
                        </span>
                        {/* ค่าฝากเกินเวลา/คืนที่เกินแพ็คเกจ คิดจากวันเวลาเข้าพัก — แก้ที่เวลาเช็คเอาท์ ลบเองไม่ได้ */}
                        {line.key === "late" || line.key === "room-extra" ? (
                          <span aria-hidden="true" className="h-5 w-5 shrink-0" />
                        ) : (
                          renderRemoveButton(key)
                        )}
                      </span>
                    </div>
                  );
                }
                if (key.startsWith("service:")) {
                  const id = key.slice("service:".length);
                  const s = services.find((x) => x.id === id);
                  if (!s) return null;
                  return (
                    <div key={id} className="flex items-start justify-between gap-3">
                      <span className="min-w-0 text-muted-foreground">{s.name}</span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <span className="tabular-nums">{formatBaht(s.price)}</span>
                        {renderRemoveButton(key)}
                      </span>
                    </div>
                  );
                }
                if (key === "room") {
                  if (!selectedRoom) return null;
                  return (
                  <div key="room" className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="leading-snug text-muted-foreground">
                        {shortRoomSummaryName(selectedRoom.name, locale)}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground/80 tabular-nums">
                        {nights > 1
                          ? `${t.orders.form.nightsCount(nights)} × ${formatBaht(selectedRoom.pricePerNight)}`
                          : nights === 1
                            ? t.orders.form.nightsCount(1)
                            : `1 ${t.orders.form.perVisitUnit}`}
                      </div>
                    </div>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="tabular-nums">
                        {formatBaht(selectedRoom.pricePerNight * (nights > 0 ? nights : 1))}
                      </span>
                      {renderRemoveButton("room")}
                    </span>
                  </div>
                  );
                }
                if (key === "nanny") {
                  if (nannyFee <= 0) return null;
                  return (
                  <div key="nanny" className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="leading-snug text-muted-foreground">
                        {nannyType === "VIP" ? t.orders.form.nannyVipFull : t.orders.form.nannyRegularFull}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground/80 tabular-nums">
                        {nights > 1
                          ? `${t.orders.form.nightsCount(nights)} × ${formatBaht(nannyType === "VIP" ? NANNY_VIP_RATE : NANNY_REGULAR_RATE)}`
                          : nights === 1
                            ? t.orders.form.nightsCount(1)
                            : `1 ${t.orders.form.perVisitUnit}`}
                      </div>
                    </div>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="tabular-nums">{formatBaht(nannyFee)}</span>
                      {renderRemoveButton("nanny")}
                    </span>
                  </div>
                  );
                }
                if (key === "cctv") {
                  if (cctvFee <= 0) return null;
                  return (
                  <div key="cctv" className="flex items-start justify-between gap-3">
                    <span className="min-w-0 text-muted-foreground">{t.orders.form.cctvCheckbox}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="tabular-nums">{formatBaht(cctvFee)}</span>
                      {renderRemoveButton("cctv")}
                    </span>
                  </div>
                  );
                }
                if (key.startsWith("product:")) {
                  const id = key.slice("product:".length);
                  const qty = productQty[id] ?? 0;
                  const p = products.find((x) => x.id === id);
                  if (!p || qty === 0) return null;
                  return (
                    <div key={id} className="flex items-start justify-between gap-3">
                      <span className="min-w-0 text-muted-foreground">
                        {p.name} × {qty}
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <span className="tabular-nums">{formatBaht(p.price * qty)}</span>
                        {renderRemoveButton(key)}
                      </span>
                    </div>
                  );
                }
                return null;
              })}
              {defaultFreeSummaryKeys.length > 0 && (
                <div
                  className={cn(
                    "space-y-1 text-xs text-muted-foreground/80",
                    primarySummaryKeys.length > 0 && "mt-2 border-t border-dashed border-border/70 pt-2"
                  )}
                >
                  {defaultFreeSummaryKeys.map((key) => {
                    const id = key.slice("service:".length);
                    const s = services.find((x) => x.id === id);
                    if (!s) return null;
                    return (
                      <div key={id} className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate">{s.name}</span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span className="tabular-nums">{formatBaht(s.price)}</span>
                          {renderRemoveButton(key)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
              {summaryKeys.length === 0 && (

                <p className="py-4 text-center text-sm text-muted-foreground">
                  {t.orders.form.noItemsSelected}
                </p>
              )}
            </div>

            {isBathQueueBooking && !selectedRoom && depositAmount > 0 && (
              <div className="space-y-1.5 border-t pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{t.orders.form.depositLabel}</span>
                  <span className="font-semibold">{formatBaht(depositAmount)}</span>
                </div>
                <p className="font-bold text-red-600 dark:text-red-400">
                  {t.orders.payment.depositQueueWarning}
                </p>
              </div>
            )}

            <div className="border-t pt-3">
              <Label className="text-xs">{t.orders.form.noteLabel}</Label>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                className="mt-1"
              />
            </div>

            <div className="flex items-center justify-between border-t pt-3 text-lg font-bold">
              <span>{t.orders.form.grandTotal}</span>
              <span className="text-primary">{formatBaht(total)}</span>
            </div>
            {isBathQueueBooking && !selectedRoom && depositAmount > 0 && (
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{t.orders.form.depositNowRemaining}</span>
                <span>
                  {formatBaht(depositAmount)} / {formatBaht(total - depositAmount)}
                </span>
              </div>
            )}

            <Button
              className="w-full"
              size="lg"
              onClick={submit}
              disabled={isPending || (total === 0 && !packageInUse) || !customer || selectedUnitBooked || allUnitsBooked || stayInvalid}
            >
              {isPending ? <Loader2 className="animate-spin" /> : <ClipboardCheck />}
              {isEdit ? t.orders.form.submitEdit : t.orders.form.submitCreate}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
