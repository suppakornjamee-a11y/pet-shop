"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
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
  ClipboardCheck,
  Video,
  CalendarClock,
} from "lucide-react";
import { searchCustomers } from "@/app/actions/customers";
import { createOrder, updateOrder } from "@/app/actions/orders";
import { formatBaht } from "@/lib/format";
import { toThaiDateStr, addDaysThai, daysBetween, todayThaiStr } from "@/lib/slots";
import { cn } from "@/lib/utils";
import { SpeciesIcon } from "@/components/species-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/components/i18n-provider";

type Service = {
  id: string;
  name: string;
  category: string;
  group: string | null;
  speciesScope: "DOG" | "CAT" | null;
  defaultOn: boolean;
  price: number;
};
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
  species: "DOG" | "CAT";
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
  checkInDate?: string;
  checkInTime?: string;
  checkOutDate?: string;
  checkOutTime?: string;
  nannyType?: "NONE" | "REGULAR" | "VIP";
  cctvRequested?: boolean;
  depositAmount?: number;
  vaccineComplete?: boolean;
  productQty?: Record<string, number>;
  note?: string | null;
};

const todayStr = () => toThaiDateStr(new Date());
const GROUP_ORDER = ["BATH", "GROOMING", "ADDON", "TREATMENT", "SPA", "OTHER", "BOARDING"];
const BATH_DEPOSIT_AMOUNT = 300; // มัดจำจองอาบน้ำ บังคับ 300 ต่อออเดอร์เสมอ (เซิร์ฟเวอร์เป็นคนตัดสินจริง — ค่านี้ใช้แค่แสดงผล)
const NANNY_REGULAR_RATE = 300; // พี่เลี้ยงดูแลพิเศษ ต่อคืนต่อตัว
const NANNY_VIP_RATE = 400; // พี่เลี้ยงดูแลพิเศษ VIP ต่อตัวต่อการเข้าพัก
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
}) {
  const { t } = useI18n();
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
  const [vaccineComplete, setVaccineComplete] = useState(initial?.vaccineComplete ?? false);
  const [productQty, setProductQty] = useState<Record<string, number>>(
    initial?.productQty ?? {}
  );
  const [note, setNote] = useState(initial?.note ?? "");

  const selectedRoom = rooms.find((r) => r.id === roomId) ?? null;
  const isPerVisit = selectedRoom?.billingUnit === "PER_VISIT";
  const nights =
    selectedRoom && !isPerVisit ? Math.max(1, daysBetween(checkInDate, checkOutDate)) : 0;

  const roomsByCategory = useMemo(() => {
    const map = new Map<string, { categoryName: string; rooms: Room[] }>();
    for (const r of rooms) {
      const entry = map.get(r.categoryId) ?? { categoryName: r.categoryName, rooms: [] };
      entry.rooms.push(r);
      map.set(r.categoryId, entry);
    }
    return [...map.values()];
  }, [rooms]);

  const nannyFee = !selectedRoom
    ? 0
    : nannyType === "REGULAR"
      ? NANNY_REGULAR_RATE * (nights > 0 ? nights : 1)
      : nannyType === "VIP"
        ? NANNY_VIP_RATE
        : 0;
  const cctvFee = selectedRoom && cctvRequested ? CCTV_ROOM_RATE : 0;

  const total = useMemo(() => {
    let sum = 0;
    for (const s of services) if (serviceIds.has(s.id)) sum += s.price;
    if (selectedRoom) sum += selectedRoom.pricePerNight * (nights > 0 ? nights : 1);
    for (const p of products) sum += (productQty[p.id] ?? 0) * p.price;
    return sum + nannyFee + cctvFee;
  }, [services, serviceIds, selectedRoom, nights, products, productQty, nannyFee, cctvFee]);

  // นโยบายมัดจำ: ห้องพัก/บริการอื่นๆ ไม่มีมัดจำ (จ่ายเต็มจำนวนเสมอ) — จองอาบน้ำบังคับมัดจำ 300 ต่อออเดอร์เสมอ
  const depositAmount = isBathQueueBooking && !selectedRoom ? Math.min(BATH_DEPOSIT_AMOUNT, total) : 0;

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
    setRoomId(id);
    const room = rooms.find((r) => r.id === id);
    if (room?.billingUnit === "PER_VISIT") {
      setCheckOutDate(checkInDate);
    } else if (checkOutDate <= checkInDate) {
      setCheckOutDate(addDaysThai(checkInDate, 1));
    }
  }

  function onCheckInDateChange(v: string) {
    setCheckInDate(v);
    if (isPerVisit) setCheckOutDate(v);
    else if (checkOutDate <= v) setCheckOutDate(addDaysThai(v, 1));
  }

  function setQty(id: string, delta: number) {
    setProductQty((prev) => {
      const current = prev[id] ?? 0;
      const next = Math.max(0, current + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  }

  function submit() {
    if (!customer) {
      toast.error(t.orders.form.selectCustomerError);
      return;
    }
    const productLines = Object.entries(productQty)
      .filter(([, q]) => q > 0)
      .map(([productId, quantity]) => ({ productId, quantity }));

    const payload = {
      customerId: customer.id,
      petId: petId || null,
      roomId: roomId || null,
      checkInDate: roomId ? checkInDate : undefined,
      checkInTime: roomId ? checkInTime : undefined,
      checkOutDate: roomId ? checkOutDate : undefined,
      checkOutTime: roomId ? checkOutTime : undefined,
      nannyType: roomId ? nannyType : "NONE",
      cctvRequested: roomId ? cctvRequested : false,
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
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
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
                <Input
                  type="date"
                  className="min-w-0"
                  value={queueDate}
                  min={isEdit ? undefined : todayThaiStr()}
                  onChange={(e) => setQueueDate(e.target.value)}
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
                  <Button variant="ghost" size="sm" onClick={() => setCustomer(null)}>
                    <X /> {t.orders.form.changeCustomer}
                  </Button>
                )}
              </div>
            ) : (
              <div className="relative space-y-3">
                <Label>{t.orders.form.searchPlaceholder}</Label>
                <div className="flex gap-2">
                  <Input value={query} onChange={(e) => setQuery(e.target.value)} />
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

            {customer && customer.pets.length > 0 && (
              <div className="mt-4 space-y-2">
                <Label>{t.orders.form.petLabel}</Label>
                <Select
                  value={petId}
                  onValueChange={(v) => onPetChange(v ?? "")}
                  items={customer.pets.map((p) => ({
                    value: p.id,
                    label: (
                      <span className="flex items-center gap-1.5">
                        <SpeciesIcon species={p.species} className="h-4 w-4" /> {p.name}
                      </span>
                    ),
                  }))}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={t.orders.form.selectPet} />
                  </SelectTrigger>
                  <SelectContent>
                    {customer.pets.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        <span className="flex items-center gap-1.5">
                          <SpeciesIcon species={p.species} className="h-4 w-4" /> {p.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 2. ห้องพัก / คอก / พื้นที่ — จองอาบน้ำไม่มีห้องพัก */}
        {!isBathQueueBooking && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BedDouble className="h-4 w-4" /> {t.orders.form.step2Title}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Select
              value={roomId}
              onValueChange={(v) => onRoomChange(v ?? "")}
              items={rooms.map((r) => ({
                value: r.id,
                label: `${r.categoryName} · ${r.name} · ${formatBaht(r.pricePerNight)}/${
                  r.billingUnit === "PER_NIGHT" ? t.orders.form.perNightUnit : t.orders.form.perVisitUnit
                }`,
              }))}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t.orders.form.selectRoomPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {roomsByCategory.map(({ categoryName, rooms: roomsInCat }) => (
                  <SelectGroup key={categoryName}>
                    <SelectLabel>{categoryName}</SelectLabel>
                    {roomsInCat.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.name} · {formatBaht(r.pricePerNight)}/
                        {r.billingUnit === "PER_NIGHT" ? t.orders.form.perNightUnit : t.orders.form.perVisitUnit}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>

            {selectedRoom && (
              <>
                <div className="flex flex-wrap gap-2 text-xs">
                  <Badge variant="secondary">{t.labels.billingUnit[selectedRoom.billingUnit]}</Badge>
                  {selectedRoom.hasAir && <Badge variant="secondary">{t.settings.rooms.hasAir}</Badge>}
                  {selectedRoom.hasFan && <Badge variant="secondary">{t.settings.rooms.hasFan}</Badge>}
                  {selectedRoom.equipment
                    ?.split(",")
                    .filter(Boolean)
                    .map((e) => (
                      <Badge key={e} variant="outline">
                        {e.trim()}
                      </Badge>
                    ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs">{t.orders.form.checkInLabel}</Label>
                    <div className="grid grid-cols-[1fr_auto] gap-2">
                      <Input
                        type="date"
                        className="min-w-0"
                        value={checkInDate}
                        onChange={(e) => onCheckInDateChange(e.target.value)}
                      />
                      <Input
                        type="time"
                        value={checkInTime}
                        onChange={(e) => setCheckInTime(e.target.value)}
                        className="w-32"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{t.orders.form.checkOutLabel}</Label>
                    <div className="grid grid-cols-[1fr_auto] gap-2">
                      <Input
                        type="date"
                        className="min-w-0"
                        value={checkOutDate}
                        min={checkInDate}
                        disabled={isPerVisit}
                        onChange={(e) => setCheckOutDate(e.target.value)}
                      />
                      <Input
                        type="time"
                        value={checkOutTime}
                        onChange={(e) => setCheckOutTime(e.target.value)}
                        className="w-32"
                      />
                    </div>
                  </div>
                </div>
                {!isPerVisit && (
                  <p className="text-xs text-muted-foreground">{t.orders.form.nightsCount(nights)}</p>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs">{t.orders.form.nannyCheckbox}</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["NONE", "REGULAR", "VIP"] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setNannyType(opt)}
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
                            {opt === "REGULAR" ? t.orders.form.perNightUnitSuffix : ""}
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
                    onChange={(e) => setCctvRequested(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  <Video className="h-4 w-4 text-muted-foreground" />
                  {t.orders.form.cctvCheckbox} ({formatBaht(CCTV_ROOM_RATE)})
                </label>
              </>
            )}
          </CardContent>
        </Card>
        )}

        {/* 3. บริการ (จองอาบน้ำไม่มีขั้นห้องพัก จึงเลื่อนเป็นข้อ 2) */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {isBathQueueBooking
                ? t.orders.form.step3Title.replace(/^3\./, "2.")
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
                <ShoppingBag className="h-4 w-4" /> {t.orders.form.step4Title}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ProductPicker products={products} qty={productQty} onStep={setQty} t={t} />
            </CardContent>
          </Card>
        )}
      </div>

      {/* สรุป */}
      <div className="lg:col-span-1">
        <Card className="lg:sticky lg:top-20">
          <CardHeader>
            <CardTitle className="text-base">{t.orders.form.orderSummary}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5 text-sm">
              {[...serviceIds].map((id) => {
                const s = services.find((x) => x.id === id);
                if (!s) return null;
                return (
                  <div key={id} className="flex justify-between">
                    <span className="text-muted-foreground">{s.name}</span>
                    <span>{formatBaht(s.price)}</span>
                  </div>
                );
              })}
              {selectedRoom && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    {selectedRoom.categoryName} {selectedRoom.name}
                    {nights > 0 ? ` × ${t.orders.form.nightsCount(nights)}` : ` × 1 ${t.orders.form.perVisitUnit}`}
                  </span>
                  <span>{formatBaht(selectedRoom.pricePerNight * (nights > 0 ? nights : 1))}</span>
                </div>
              )}
              {nannyFee > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    {nannyType === "VIP" ? t.orders.form.nannyVipFull : t.orders.form.nannyRegularFull}
                  </span>
                  <span>{formatBaht(nannyFee)}</span>
                </div>
              )}
              {cctvFee > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t.orders.form.cctvCheckbox}</span>
                  <span>{formatBaht(cctvFee)}</span>
                </div>
              )}
              {Object.entries(productQty).map(([id, qty]) => {
                const p = products.find((x) => x.id === id);
                if (!p || qty === 0) return null;
                return (
                  <div key={id} className="flex justify-between">
                    <span className="text-muted-foreground">
                      {p.name} × {qty}
                    </span>
                    <span>{formatBaht(p.price * qty)}</span>
                  </div>
                );
              })}
              {total === 0 && (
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
              disabled={isPending || total === 0 || !customer}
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
