"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertCircle,
  Cake,
  CalendarCheck,
  CalendarDays,
  Cat,
  Check,
  ChevronDown,
  Clock,
  Dog,
  MapPin,
  NotebookPen,
  PawPrint,
  Pencil,
  Phone,
  Plus,
  Rabbit,
  Search,
  StickyNote,
  Trash2,
  UserRound,
  X,} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatBaht } from "@/lib/format";
import type { PetTaxiFare, PetTaxiPaymentInfo } from "@/lib/pet-taxi-fare";
import { PET_TAXI_SLOTS, slotLabel, slotOf } from "@/lib/pet-taxi-slots";
import { PetTaxiFareTab, fareDraftFrom, fareFromDraft, fareMissingKm } from "@/components/pet-taxi-fare-tab";
import { PetTaxiPaymentTab } from "@/components/pet-taxi-payment-tab";
import type { RangeView } from "@/lib/calendar-range";
import { calendarDoneTone } from "@/lib/labels";
import { useI18n } from "@/components/i18n-provider";
import { useConfirm } from "@/components/confirm-provider";
import { ThaiDatePicker } from "@/components/thai-date-picker";
import { CalendarRangeToolbar } from "@/components/calendar-range-toolbar";
import { ServiceHistoryTabs } from "@/components/service-history-tabs";
import { SlotGridTable, slotAddClass, slotChipClass, type SlotGridDay } from "@/components/slot-grid-table";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,} from "@/components/ui/dialog";
import {
  createPetTaxiReminder,
  deletePetTaxiReminder,
  togglePetTaxiReminderDone,
  updatePetTaxiReminder,} from "@/app/actions/pet-taxi";

export type PetTaxiPetInfo = {
  id: string;
  name: string;
  species: "DOG" | "CAT" | "SMALL_PET";
  breed: string | null;
  gender: "MALE" | "FEMALE" | "UNKNOWN";
  birthDate: string | null; // YYYY-MM-DD
  photoUrl: string | null;};

export type PetTaxiCustomerOption = {
  id: string;
  name: string;
  nickname: string | null;
  phone: string;
  address: string | null;
  pets: PetTaxiPetInfo[];};

export type PetTaxiReminderItem = {
  id: string;
  date: string; // YYYY-MM-DD (เวลาไทย)
  time: string; // HH:mm (เวลาไทย)
  customerId: string | null;
  petId: string | null;
  /** สัตว์เลี้ยงทั้งหมดของนัดนี้ (แถวเก่า = [petId]) */
  petIds?: string[];
  customerName: string;
  /** นามสกุลลูกค้า (Customer.nickname) */
  customerNickname?: string | null;
  petName: string | null;
  phone: string | null;
  pickupLocation: string | null;
  note: string | null;
  done: boolean;
  createdByName: string | null;
  pet: PetTaxiPetInfo | null;
  /** ข้อมูลสัตว์เลี้ยงทั้งหมดของนัดนี้ */
  pets?: PetTaxiPetInfo[];
  /** ค่าใช้จ่ายโดยประมาณ (null = ไม่ได้คิด) และสถานะการชำระเงิน */
  fare?: PetTaxiFare | null;
  payment?: PetTaxiPaymentInfo | null;};

export type PetTaxiHoliday = { date: string; title: string };

const PINK = "#E0457B";

export { PET_TAXI_SLOTS, slotLabel, slotOf };

/** ชื่อลูกค้าเต็มพร้อมนามสกุล เช่น "ศุภกร จงพิริยะไพบูลย์" */
export function customerFullName(name: string, nickname: string | null | undefined) {
  const last = nickname?.trim();
  if (!last || name.trim().includes(last)) return name;
  return (name.trim() + " " + last).trim();}

/** ชื่อลูกค้าใน popup รายละเอียด: ไทยนำหน้าด้วย "คุณ" (ถ้ายังไม่มี), อังกฤษแสดงชื่ออย่างเดียว */
export function customerDisplayName(fullName: string, th: boolean) {
  const n = fullName.trim();
  if (!th || n.startsWith("คุณ")) return n;
  return "คุณ" + n;}

function weekdayOf(dateStr: string) {
  return new Date(`${dateStr}T00:00:00Z`).getUTCDay();}

function petDisplayName(name: string | null | undefined, th: boolean) {
  if (!name) return "";
  if (!th) return name;
  return name.startsWith("น้อง") ? name : `น้อง${name}`;}

/** สัตว์เลี้ยงทั้งหมดของนัด (รองรับข้อมูลเก่าที่มีแค่ pet ตัวเดียว) */
function reminderPets(r: PetTaxiReminderItem): PetTaxiPetInfo[] {
  if (r.pets && r.pets.length > 0) return r.pets;
  return r.pet ? [r.pet] : [];
}

/** ชื่อสัตว์เลี้ยงทั้งหมดคั่นด้วย ", " เช่น "น้องมะลิ, น้องถุงเงิน" (fallback เป็นชื่อ snapshot / ชื่อลูกค้า) */
function reminderPetLabel(r: PetTaxiReminderItem, th: boolean) {
  const pets = reminderPets(r);
  if (pets.length > 0) return pets.map((x) => petDisplayName(x.name, th)).join(", ");
  if (r.petName) {
    return r.petName
      .split(",")
      .map((n) => petDisplayName(n.trim(), th))
      .filter(Boolean)
      .join(", ");
  }
  return r.customerName;
}

/** ชื่อบนตาราง ทีละตัว: แสดงชื่อสัตว์เลี้ยงล้วน ไม่มีคำว่า "น้อง" นำหน้า เพราะช่องแคบ ชื่อจะโดนตัด */
export function reminderChipNames(r: PetTaxiReminderItem): string[] {
  const names = reminderPets(r).map((x) => x.name);
  const list = names.length > 0 ? names : (r.petName ?? "").split(",");
  const cleaned = list.map((n) => n.trim().replace(/^น้อง\s*(?=\S)/, "")).filter(Boolean);
  return cleaned.length > 0 ? cleaned : [r.customerName];
}

type Dict = ReturnType<typeof useI18n>["t"]["petTaxi"];

function ageText(birthDate: string | null, today: string, p: Dict) {
  if (!birthDate) return null;
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  let months = (ty - by) * 12 + (tm - bm);
  if (td < bd) months -= 1;
  if (months < 0) return null;
  const y = Math.floor(months / 12);
  const mo = months % 12;
  if (y === 0) return p.ageMonths(mo);
  if (mo === 0) return p.ageYears(y);
  return p.ageYearsMonths(y, mo);}

function SpeciesIcon({ species, className }: { species: PetTaxiPetInfo["species"] | null; className?: string }) {
  if (species === "CAT") return <Cat className={className} />;
  if (species === "SMALL_PET") return <Rabbit className={className} />;
  return <Dog className={className} />;}

function PawDecor({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className} fill="currentColor">
      <ellipse cx="32" cy="42" rx="14" ry="11" />
      <ellipse cx="14" cy="28" rx="6" ry="8" transform="rotate(-20 14 28)" />
      <ellipse cx="26" cy="18" rx="6" ry="8" transform="rotate(-6 26 18)" />
      <ellipse cx="39" cy="18" rx="6" ry="8" transform="rotate(6 39 18)" />
      <ellipse cx="51" cy="28" rx="6" ry="8" transform="rotate(20 51 28)" />
    </svg>
  );}

/** จุดสี/ป้ายสถานะการชำระเงิน */
export const petTaxiPaymentDot: Record<PetTaxiPaymentInfo["state"], string> = {
  PENDING: "bg-amber-500",
  SUBMITTED: "bg-sky-500",
  REJECTED: "bg-rose-500",
  PAID: "bg-emerald-500",
};

export type PetTaxiStatus = "booked" | "undelivered" | "delivered";

/** สถานะของคิว: จัดส่งแล้ว · เลยวันนัดแล้วยังไม่จัดส่ง · จองไว้ (วันนี้หรือวันถัดไป) */
export function petTaxiStatus(done: boolean, date: string, today: string): PetTaxiStatus {
  if (done) return "delivered";
  return date < today ? "undelivered" : "booked";
}

export const petTaxiStatusPill: Record<PetTaxiStatus, string> = {
  booked: "bg-[#FFE4F0] text-[#D6337C] dark:bg-primary/15 dark:text-primary",
  undelivered: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  delivered: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
};

type BookingState = {
  mode: "create" | "edit";
  editId: string | null;
  date: string;
  time: string;
  customerId: string | null;
  petIds: string[];
  legacyName: string | null;
  pickupLocation: string;
  note: string;
  fare: PetTaxiFare | null;};

type DetailTab = "info" | "pay";

/** ป๊อปอัปจอง/แก้ไข/รายละเอียดคิว พร้อมปรับสถานะและยกเลิก — ใช้ร่วมกันทั้งหน้าปฏิทินและหน้าประวัติ */
export function usePetTaxiDialogs({
  reminders,
  customers,
  today,
  onSaved,
}: {
  reminders: PetTaxiReminderItem[];
  customers: PetTaxiCustomerOption[];
  today: string;
  /** เรียกหลังบันทึกสำเร็จ ก่อนรีเฟรชข้อมูล */
  onSaved?: (saved: PetTaxiReminderItem) => void;
}) {
  const { t, locale } = useI18n();
  const p = t.petTaxi;
  const th = locale === "th";
  const intlLocale = th ? "th-TH" : "en-US";
  const router = useRouter();
  const confirm = useConfirm();
  const [, startTransition] = React.useTransition();
  const [booking, setBooking] = React.useState<BookingState | null>(null);
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const [detailTab, setDetailTab] = React.useState<DetailTab>("info");
  // รายการที่เพิ่งบันทึก (แสดงใน popup รายละเอียดทันที ก่อนหน้าที่ refresh เสร็จ)
  const [justSaved, setJustSaved] = React.useState<PetTaxiReminderItem | null>(null);
  const [doneOverride, setDoneOverride] = React.useState<Record<string, boolean>>({});
  const allReminders = React.useMemo(() => {
    if (!justSaved) return reminders;
    const idx = reminders.findIndex((r) => r.id === justSaved.id);
    if (idx >= 0) return reminders.map((r) => (r.id === justSaved.id ? { ...r, ...justSaved } : r));
    return [...reminders, justSaved];
  }, [reminders, justSaved]);
  const isDone = (r: PetTaxiReminderItem) => doneOverride[r.id] ?? r.done;
  const detail = detailId
    ? allReminders.find((r) => r.id === detailId) ?? (justSaved?.id === detailId ? justSaved : null)
    : null;
  const fmtFullDate = (d: string) =>
    new Intl.DateTimeFormat(intlLocale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
      new Date(`${d}T00:00:00Z`)
    );
  function openBooking(date: string, slot: string) {
    // จองย้อนหลังไม่ได้ — ถ้าเป็นวันที่ผ่านมาแล้ว ให้เปิดฟอร์มของวันนี้แทน
    if (date < today) date = today;
    // ไม่จำกัดจำนวนการจองต่อช่วงเวลา
    setDetailId(null);
    setBooking({
      mode: "create",
      editId: null,
      date,
      time: slot,
      customerId: null,
      petIds: [],
      legacyName: null,
      pickupLocation: "",
      note: "",
      fare: null,
    });
  }
  function openEdit(r: PetTaxiReminderItem) {
    // นัดของวันที่ผ่านมาแล้วแก้ไขไม่ได้
    if (r.date < today) return;
    setDetailId(null);
    setBooking({
      mode: "edit",
      editId: r.id,
      date: r.date,
      time: slotOf(r.time) ?? r.time,
      customerId: r.customerId,
      petIds: r.petIds && r.petIds.length > 0 ? r.petIds : r.petId ? [r.petId] : [],
      legacyName: r.customerId ? null : `${r.customerName}${r.petName ? ` · ${r.petName}` : ""}`,
      pickupLocation: r.pickupLocation ?? "",
      note: r.note ?? "",
      fare: r.fare ?? null,
    });
  }
  function toggleDone(r: PetTaxiReminderItem) {
    const next = !(doneOverride[r.id] ?? r.done);
    setDoneOverride((o) => ({ ...o, [r.id]: next }));
    if (justSaved?.id === r.id) setJustSaved({ ...justSaved, done: next });
    startTransition(async () => {
      const res = await togglePetTaxiReminderDone(r.id, next);
      if (!res.ok) {
        toast.error(res.error);
        setDoneOverride((o) => {
          const copy = { ...o };
          delete copy[r.id];
          return copy;
        });
        return;
      }
      router.refresh();
    });
  }
  async function remove(r: PetTaxiReminderItem) {
    const ok = await confirm({
      title: p.cancelBookingTitle,
      description: [
        p.cancelBookingDesc(slotOf(r.time) ? slotLabel(slotOf(r.time)!) : r.time, reminderPetLabel(r, th)),
        // ลบการจองแล้วประวัติการชำระเงินหายไปด้วย — เตือนให้คืนเงินลูกค้าก่อน
        r.payment?.state === "SUBMITTED"
          ? p.cancelSlipWarning
          : r.payment && r.payment.paidAmount > 0
            ? p.cancelPaidWarning(formatBaht(r.payment.paidAmount))
            : "",
      ]
        .filter(Boolean)
        .join(" "),
      confirmLabel: p.cancelBooking,
      tone: "danger",
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await deletePetTaxiReminder(r.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(p.cancelled);
      setDetailId(null);
      if (justSaved?.id === r.id) setJustSaved(null);
      router.refresh();
    });
  }

  return {
    /** รายการทั้งหมด รวมรายการที่เพิ่งบันทึกแต่หน้ายังรีเฟรชไม่เสร็จ */
    allReminders,
    isDone,
    openBooking,
    openDetail: (id: string) => {
      setDetailTab("info");
      setDetailId(id);
    },
    dialogs: (
      <>
        {/* ---------- Booking popup ---------- */}
        {booking && (
          <BookingDialog
            state={booking}
            customers={customers}
            today={today}
            onClose={() => setBooking(null)}
            onSaved={(saved, mode) => {
              setBooking(null);
              setJustSaved(saved);
              // มียอดต้องชำระ → เปิดแท็บชำระเงินให้เลย ลูกค้าสแกน QR ได้ทันที
              setDetailTab(saved.payment && saved.payment.state !== "PAID" ? "pay" : "info");
              setDetailId(saved.id);
              if (mode === "create") toast.success(p.savedBooking);
              startTransition(() => {
                onSaved?.(saved);
                router.refresh();
              });
            }}
          />
        )}
        {/* ---------- Detail popup ---------- */}
        {detail && (
          <DetailDialog
            key={detail.id}
            item={detail}
            initialTab={detailTab}
            onPaymentChange={(payment) =>
              setJustSaved((prev) => (prev?.id === detail.id ? { ...prev, payment } : prev))
            }
            done={doneOverride[detail.id] ?? detail.done}
            today={today}
            fmtFullDate={fmtFullDate}
            onClose={() => setDetailId(null)}
            onEdit={() => openEdit(detail)}
            onToggleDone={() => toggleDone(detail)}
            onDelete={() => remove(detail)}
          />
        )}
      </>
    ),
  };
}

export function PetTaxiBoard({
  today,
  view,
  start,
  dateRange,
  prevStart,
  nextStart,
  year,
  month,
  yearOptions,
  monthsWithBookings,
  rangeLabel,
  reminders,
  customers,
  holidays,}: {
  today: string;
  view: RangeView;
  start: string;
  dateRange: string[];
  prevStart: string;
  nextStart: string;
  year: number;
  month: number;
  yearOptions: number[];
  monthsWithBookings: number[];
  rangeLabel: string;
  reminders: PetTaxiReminderItem[];
  customers: PetTaxiCustomerOption[];
  holidays: PetTaxiHoliday[];}) {
  const { t, locale } = useI18n();
  const p = t.petTaxi;
  const th = locale === "th";
  const router = useRouter();
  const href = (date: string) => `/calendar-pet-taxi?start=${date}&view=${view}`;
  const { allReminders, isDone, openBooking, openDetail, dialogs } = usePetTaxiDialogs({
    reminders,
    customers,
    today,
    onSaved: (saved) => {
      // วันที่จองอยู่นอกช่วงที่กำลังดู — เลื่อนตารางไปช่วงที่มีวันนั้น
      if (!dateRange.includes(saved.date)) router.push(href(saved.date));
    },
  });
  const byDay = React.useMemo(() => {
    const map = new Map<string, PetTaxiReminderItem[]>();
    for (const r of allReminders) {
      const list = map.get(r.date) ?? [];
      list.push(r);
      map.set(r.date, list);
    }
    for (const list of map.values()) list.sort((a, b) => a.time.localeCompare(b.time));
    return map;
  }, [allReminders]);
  const holidayByDay = React.useMemo(() => new Map(holidays.map((h) => [h.date, h.title])), [holidays]);
  /** คิวของวันที่ผ่านมาแล้วแต่ยังไม่ได้ปรับสถานะ (ยังไม่ได้ทำเครื่องหมายว่าเรียกรถแล้ว) */
  const overdueOf = (date: string) => (date < today ? (byDay.get(date) ?? []).filter((r) => !isDone(r)) : []);

  // ---------- ตาราง: แถว = ช่วงเวลา Pet Taxi (+ เวลานอกช่วงที่มีนัดอยู่จริง), คอลัมน์ = วันที่ ----------
  const offSlotTimes = [
    ...new Set(
      dateRange.flatMap((d) => (byDay.get(d) ?? []).filter((r) => !slotOf(r.time)).map((r) => r.time))
    ),
  ];
  const rows = [
    ...PET_TAXI_SLOTS.map((s) => ({ key: s, label: slotLabel(s) })),
    ...offSlotTimes.map((time) => ({ key: `at:${time}`, label: time })),
  ].sort((a, b) => a.key.replace("at:", "").localeCompare(b.key.replace("at:", "")));
  const dayBadge = "inline-flex items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 text-[9px] font-semibold leading-[14px]";
  const days: SlotGridDay[] = dateRange.map((d) => {
    const dow = weekdayOf(d);
    const holiday = holidayByDay.get(d);
    const overdue = overdueOf(d).length;
    const pets = (byDay.get(d) ?? []).flatMap((r) => reminderPets(r));
    const dogs = pets.filter((x) => x.species === "DOG").length;
    const cats = pets.filter((x) => x.species === "CAT").length;
    return {
      dateStr: d,
      day: Number(d.slice(8, 10)),
      weekday: t.common.weekdaysShort[dow],
      isToday: d === today,
      isWeekend: dow === 0 || dow === 6,
      isHoliday: Boolean(holiday),
      sub:
        overdue > 0 ? (
          <span title={p.overdueTitle(overdue)} className={cn(dayBadge, "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300")}>
            <AlertCircle className="h-2.5 w-2.5" aria-hidden />
            {p.overdueBadge(overdue)}
          </span>
        ) : holiday ? (
          <span title={p.holidayClosed(holiday)} className={cn(dayBadge, "bg-slate-200/70 text-slate-600 dark:bg-slate-700 dark:text-slate-300")}>
            {p.holidayBadge}
          </span>
        ) : (
          <>
            {dogs > 0 && (
              <span className="inline-flex items-center gap-0.5">
                <Dog className="h-2.5 w-2.5" /> {dogs}
              </span>
            )}
            {cats > 0 && (
              <span className="inline-flex items-center gap-0.5">
                <Cat className="h-2.5 w-2.5" /> {cats}
              </span>
            )}
          </>
        ),
    };
  });
  const chipTone = (r: PetTaxiReminderItem) =>
    isDone(r)
      ? calendarDoneTone
      : r.date < today
      ? "border-red-200 bg-red-50 text-red-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-300"
      : "border-[#F6C9DA] bg-[#FDE7EF] text-[#C2346A] dark:border-primary/30 dark:bg-primary/15 dark:text-primary";

  return (
    <div className="relative mx-auto max-w-[1800px]">
      <CalendarRangeToolbar
        locale={locale}
        basePath="/calendar-pet-taxi"
        tabs={<ServiceHistoryTabs kind="TAXI" active="booking" />}
        view={view}
        start={start}
        today={today}
        year={year}
        month={month}
        yearOptions={yearOptions}
        monthsWithBookings={monthsWithBookings}
        prevStart={prevStart}
        nextStart={nextStart}
        rangeLabel={rangeLabel}
      />

      {/* คำอธิบายสัญลักษณ์ */}
      <div className="mt-3 flex justify-end">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#F6C9DA] bg-[#FDE7EF]" />
            {p.hasBooking}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className={cn("h-2.5 w-2.5 rounded-full border", calendarDoneTone)} />
            {p.done}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <AlertCircle className="h-3 w-3 text-red-500" />
            {p.overdueLegend}
          </span>
        </div>
      </div>

      <SlotGridTable
        timeHeader={t.calendar.slotsTitle}
        todayLabel={t.calendar.todayLabel}
        monthMode={view === "month"}
        days={days}
        rows={rows}
        renderCell={(d, rowKey) => {
          const exact = rowKey.startsWith("at:") ? rowKey.slice(3) : null;
          const list = (byDay.get(d.dateStr) ?? []).filter((r) =>
            exact ? !slotOf(r.time) && r.time === exact : slotOf(r.time) === rowKey
          );
          return (
            <>
              {list.map((r) => {
                const chipNames = reminderChipNames(r);
                const label = chipNames.join(", ");
                const overdue = r.date < today && !isDone(r);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => openDetail(r.id)}
                    title={overdue ? `${label} · ${p.overdueTitle(1)}` : label}
                    className={cn(
                      slotChipClass,
                      "relative h-auto min-h-7 cursor-pointer flex-col gap-0 overflow-visible py-1",
                      chipTone(r)
                    )}
                  >
                    {/* หลายตัวขึ้นบรรทัดละชื่อ ให้เห็นครบ · เสร็จแล้วดูจากสีแดงพอ ไม่ใส่ไอคอน */}
                    {chipNames.map((n, i) => (
                      <span key={i} className="max-w-full truncate font-bold">
                        {n}
                      </span>
                    ))}
                    {overdue && (
                      <AlertCircle
                        className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full bg-white text-red-500 dark:bg-card"
                        aria-hidden
                      />
                    )}
                  </button>
                );
              })}
              {!exact && d.dateStr >= today && (
                <button
                  type="button"
                  onClick={() => openBooking(d.dateStr, rowKey)}
                  aria-label={`${p.book} ${d.dateStr} ${slotLabel(rowKey)}`}
                  className={slotAddClass}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              )}
            </>
          );
        }}
      />

      {dialogs}
    </div>
  );}

function BookingDialog({
  state,
  customers,
  today,
  onClose,
  onSaved,
}: {
  state: BookingState;
  customers: PetTaxiCustomerOption[];
  today: string;
  onClose: () => void;
  onSaved: (saved: PetTaxiReminderItem, mode: "create" | "edit") => void;}) {
  const { t, locale } = useI18n();
  const p = t.petTaxi;
  const [date, setDate] = React.useState(state.date);
  const [time, setTime] = React.useState(state.time);
  const [customerId, setCustomerId] = React.useState<string | null>(state.customerId);
  const [petIds, setPetIds] = React.useState<string[]>(() => {
    const c = customers.find((x) => x.id === state.customerId);
    if (!c) return [];
    // เก็บเฉพาะสัตว์เลี้ยงที่ยังเป็นของลูกค้ารายนี้
    const kept = state.petIds.filter((id) => c.pets.some((x) => x.id === id));
    return kept.length > 0 ? kept : c.pets.length === 1 ? [c.pets[0].id] : [];
  });
  const [pickup, setPickup] = React.useState(state.pickupLocation);
  const [note, setNote] = React.useState(state.note);
  const [tab, setTab] = React.useState<"info" | "cost">("info");
  const [fareDraft, setFareDraft] = React.useState(() => fareDraftFrom(state.fare));
  const [query, setQuery] = React.useState("");
  const [picking, setPicking] = React.useState(!state.customerId);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const customer = customers.find((c) => c.id === customerId) ?? null;
  const selectedPets = customer ? petIds.map((id) => customer.pets.find((x) => x.id === id)).filter((x): x is PetTaxiPetInfo => Boolean(x)) : [];
  function togglePet(id: string) {
    setPetIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    setError(null);
  }
  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? customers.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (c.nickname ?? "").toLowerCase().includes(q) ||
            c.phone.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "\u0000") ||
            c.pets.some((x) => x.name.toLowerCase().includes(q))
        )
      : customers;
    return list.slice(0, 50);
  }, [customers, query]);
  function chooseCustomer(c: PetTaxiCustomerOption) {
    setCustomerId(c.id);
    setPetIds(c.pets.length === 1 ? [c.pets[0].id] : []);
    setPicking(false);
    setQuery("");
    setError(null);
    if (!pickup.trim() && c.address) setPickup(c.address);
  }
  function changeDate(d: string) {
    if (!d) return;
    setDate(d);
  }
  const fare = fareFromDraft(fareDraft, time);
  // ต้องเลือกสัตว์เลี้ยงก่อนคิดราคา — ไม่งั้นกรอกราคาเสร็จ กดบันทึกแล้วจะถูกพากลับมาหน้าแรก
  function openCostTab() {
    if (selectedPets.length === 0) {
      setError(p.petRequired);
      return;
    }
    setTab("cost");
  }
  const petMissing = error === p.petRequired;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const legacy = state.mode === "edit" && !customerId && !!state.legacyName;
    if (!customerId && !legacy) {
      setError(p.customerRequiredNew);
      return;
    }
    if (customerId && selectedPets.length === 0) {
      setTab("info");
      setError(p.petRequired);
      return;
    }
    if (!date || !time) {
      setError(p.dateTimeRequired);
      return;
    }
    // จองหรือย้ายนัดไปวันที่ผ่านมาแล้วไม่ได้
    if (date < today) {
      setTab("info");
      setError(p.pastDateNotAllowed);
      return;
    }
    if (fareMissingKm(fareDraft)) {
      setTab("cost");
      setError(p.distanceRequired);
      return;
    }
    setSaving(true);
    setError(null);
    const payload = {
      date,
      time,
      customerId,
      petId: selectedPets[0]?.id ?? null,
      petIds: selectedPets.map((x) => x.id),
      pickupLocation: pickup,
      note,
      fare,
    };
    const res =
      state.mode === "edit" && state.editId
        ? await updatePetTaxiReminder(state.editId, payload)
        : await createPetTaxiReminder(payload);
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onSaved(res.reminder, state.mode);
  }
  const slotOptions: string[] = [...PET_TAXI_SLOTS];
  if (!slotOptions.includes(time)) slotOptions.push(time);
  const dateDisplay = (() => {
    const mm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!mm) return "";
    return `${mm[3]}/${mm[2]}/${locale === "th" ? Number(mm[1]) + 543 : mm[1]}`;
  })();
  const petAgeOf = (x: PetTaxiPetInfo) => ageText(x.birthDate, today, p);
  // ปิด "ลากลงเพื่อรีเฟรช" ของเบราว์เซอร์ระหว่างกรอกฟอร์ม — ไม่งั้นลากหน้าลงแล้วทั้งหน้าโหลดใหม่ กลับไปที่ตาราง
  React.useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.overscrollBehaviorY;
    root.style.overscrollBehaviorY = "none";
    return () => {
      root.style.overscrollBehaviorY = previous;
    };
  }, []);
  return (
    // ฟอร์มนี้ปิดได้ด้วยปุ่ม X หรือ "ยกเลิก" เท่านั้น — แตะนอกกรอบ/เก็บแป้นพิมพ์บนแท็บเล็ตต้องไม่ทำให้ข้อมูลที่กรอกหาย
    // (ไม่มี onOpenChange โดยตั้งใจ: คำสั่งปิดอื่นๆ ทั้งหมดจึงไม่มีผล)
    <Dialog open disablePointerDismissal>
      <DialogContent
        showCloseButton={false}
        className="max-h-[92vh] gap-0 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden rounded-[28px] border-0 bg-white p-0 shadow-[0_20px_60px_rgba(230,90,150,0.25)] ring-1 ring-[#F8DCE8] sm:max-w-[600px] dark:bg-card dark:ring-border"
      >
        {/* ---------- Header banner ---------- */}
        <div className="relative h-[124px] overflow-hidden bg-gradient-to-r from-[#FFD1E3] via-[#FFE0EC] to-[#FFECF3] dark:from-[#5a2440] dark:via-[#4a1f36] dark:to-[#3d1c2e]">
          {/* doodles */}
          <svg viewBox="0 0 24 24" aria-hidden className="absolute left-[43%] top-3 h-6 w-6 text-[#FF8FBC]/80" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 20s-7-4.4-7-9.5A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.5C19 15.6 12 20 12 20z" />
          </svg>
          <svg viewBox="0 0 24 24" aria-hidden className="absolute right-[15%] top-4 h-5 w-5 text-[#FF9CC4]/80" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 20s-7-4.4-7-9.5A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.5C19 15.6 12 20 12 20z" />
          </svg>
          <svg viewBox="0 0 24 24" aria-hidden className="absolute right-[9%] top-[58px] h-6 w-6 -rotate-12 text-[#FF8FBC]/80" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 20s-7-4.4-7-9.5A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.5C19 15.6 12 20 12 20z" />
          </svg>
          <PawDecor className="absolute left-[41%] top-[52px] h-10 w-10 -rotate-12 text-[#FFB3D1]/70" />
          {/* title */}
          <div className="relative z-10 flex min-h-12 items-center gap-3 px-6 pt-6">
            <div className="min-w-0">
              <DialogTitle className="text-[26px] font-bold leading-tight text-[#2B2230] dark:text-foreground">
                {state.mode === "edit" ? p.editBookingTitle : p.bookingTitle}
              </DialogTitle>
              <DialogDescription className="sr-only">
                {state.mode === "edit" ? p.editBookingTitle : p.bookingTitle}
              </DialogDescription>
            </div>
          </div>
          {/* peeking dog + cat */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/pet-taxi-popup-pets.png"
            alt=""
            aria-hidden
            className="pointer-events-none absolute bottom-[12px] right-[90px] z-[12] hidden h-auto w-[200px] select-none sm:block"
          />
          {/* close */}
          <button
            type="button"
            onClick={onClose}
            aria-label={p.close}
            className="absolute right-4 top-4 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#F0357F] shadow-sm transition-colors hover:bg-[#FFF0F6] dark:bg-card"
          >
            <X className="h-5 w-5" strokeWidth={2.5} />
          </button>
          {/* wave */}
          <svg viewBox="0 0 600 40" preserveAspectRatio="none" aria-hidden className="absolute inset-x-0 bottom-0 z-10 h-[34px] w-full text-white dark:text-card">
            <path d="M0 14 C 90 30, 170 34, 260 26 C 350 18, 420 4, 500 12 C 545 17, 575 24, 600 22 L600 40 L0 40 Z" fill="currentColor" />
          </svg>
          <svg viewBox="0 0 600 40" preserveAspectRatio="none" aria-hidden className="absolute inset-x-0 bottom-0 z-[4] h-[34px] w-full text-[#FFC1D9]/80 dark:text-primary/30">
            <path d="M0 8 C 90 24, 170 28, 260 20 C 350 12, 420 -2, 500 6 C 545 11, 575 18, 600 16 L600 40 L0 40 Z" fill="currentColor" />
          </svg>
        </div>
        <form onSubmit={submit} className="relative space-y-3.5 px-6 py-4">
          {/* ---------- แท็บ: ข้อมูลการจอง | คิดค่าใช้จ่าย (มีให้เลือกหลังเลือกลูกค้าแล้ว) ---------- */}
          {customer && (
            <div role="tablist" className="relative grid grid-cols-2 gap-1 rounded-full bg-[#FFE6F0] p-1 dark:bg-primary/15">
              {(
                [
                  { key: "info", label: p.bookingInfo },
                  { key: "cost", label: p.fareTab },
                ] as const
              ).map((x) => (
                <button
                  key={x.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === x.key}
                  onClick={() => (x.key === "cost" ? openCostTab() : setTab(x.key))}
                  className={cn(
                    "flex h-11 min-w-0 items-center justify-center gap-2 rounded-full px-2 text-[15px] font-semibold transition-colors",
                    tab === x.key
                      ? "bg-white text-[#C42A6E] shadow-sm dark:bg-card dark:text-primary"
                      : "text-[#6B5A66] hover:text-[#C42A6E] dark:text-muted-foreground"
                  )}
                >
                  {x.label}
                </button>
              ))}
            </div>
          )}
          {customer && tab === "cost" && (
            <PetTaxiFareTab
              draft={fareDraft}
              onChange={(next) => {
                setFareDraft(next);
                setError(null);
              }}
              bookingTime={time}
              onBookingTimeChange={setTime}
              slots={slotOptions.map((x) => ({ value: x, label: slotOf(x) ? slotLabel(x) : x }))}
            />
          )}
          {/* ---------- ลูกค้า ---------- */}
          {(!customer || tab === "info") && (
          <div className="relative space-y-2.5">
            {customer && !picking ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#F8DCE8] bg-[#FFF6FA] px-4 py-3 dark:border-border dark:bg-primary/10">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FFD8E8] text-[#F0357F] dark:bg-primary/20">
                    <UserRound className="h-5 w-5" strokeWidth={2.2} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-bold text-[#2B2230] dark:text-foreground">
                      {customer.name}
                      {customer.nickname ? <span className="font-semibold"> ({customer.nickname})</span> : null}
                    </p>
                    <p className="text-sm text-[#6B5A66] dark:text-muted-foreground">
                      {customer.phone} <span className="px-1">•</span> {p.petCount(customer.pets.length)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    // ล้างลูกค้าที่เลือก แล้วกลับไปเป็นหน้าค้นหาอย่างเดียว
                    setCustomerId(null);
                    setPetIds([]);
                    setQuery("");
                    setError(null);
                    setPicking(true);
                  }}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#F2B5CF] bg-white px-4 text-sm font-medium text-[#D6337C] transition-colors hover:bg-[#FFF0F6] dark:bg-card dark:hover:bg-primary/10"
                >
                  <Pencil className="h-4 w-4" />
                  {p.changeCustomer}
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#F5D6E3] bg-white dark:border-border dark:bg-card">
                {state.legacyName && !customerId && (
                  <p className="border-b border-[#F5D6E3] px-3.5 py-2 text-xs text-muted-foreground dark:border-border">
                    {p.customerLabel}: {state.legacyName}
                  </p>
                )}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#F0357F]" />
                  <Input
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={p.searchCustomer}
                    className={cn(
                      "h-11 rounded-t-2xl border-0 bg-transparent pl-10 shadow-none focus-visible:ring-0",
                      query.trim() ? "rounded-b-none" : "rounded-b-2xl"
                    )}
                  />
                </div>
                {query.trim().length > 0 && (
                  <div className="max-h-48 overflow-y-auto border-t border-[#F5D6E3] p-1 dark:border-border">
                    {filtered.length === 0 ? (
                      <p className="px-3 py-4 text-center text-xs text-muted-foreground">{p.noCustomerFound}</p>
                    ) : (
                      filtered.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => chooseCustomer(c)}
                          className={cn(
                            "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[#FFF0F6] dark:hover:bg-muted",
                            c.id === customerId && "bg-[#FFF0F6] dark:bg-muted"
                          )}
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium">
                              {c.name}
                              {c.nickname ? <span className="font-normal text-muted-foreground"> ({c.nickname})</span> : null}
                            </span>
                            <span className="block text-xs text-muted-foreground">{c.phone}</span>
                          </span>
                          <span className="shrink-0 rounded-full bg-[#FFE4F0] px-2 py-0.5 text-[11px] text-[#D6337C] dark:bg-primary/15 dark:text-primary">
                            {p.petCount(c.pets.length)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
          )}
          {customer && tab === "info" && (
            <>
              {/* ---------- สัตว์เลี้ยง ---------- */}
              <div
                className={cn(
                  "relative space-y-2.5",
                  petMissing && "rounded-2xl bg-rose-50 p-3 ring-2 ring-rose-400 dark:bg-rose-950/30 dark:ring-rose-800"
                )}
              >
                <div className="flex items-center gap-2">
                  <PawPrint className="h-5 w-5 text-[#F0357F]" />
                  <p className="text-base font-bold text-[#2B2230] dark:text-foreground">{p.selectPet}</p>
                </div>
                {customer.pets.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{p.noPets}</p>
                ) : (
                  <div className="flex flex-wrap gap-2.5">
                    {customer.pets.map((x) => {
                      const active = petIds.includes(x.id);
                      return (
                        <button
                          key={x.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => togglePet(x.id)}
                          className={cn(
                            "inline-flex h-11 items-center gap-2.5 rounded-full border py-1 pl-1.5 pr-4 text-[15px] font-medium transition-colors",
                            active
                              ? "border-transparent bg-gradient-to-r from-[#FF4F9A] to-[#E62B7B] text-white shadow-sm"
                              : "border-[#F5D6E3] bg-white text-[#2B2230] hover:border-[#F0A5C6] dark:border-border dark:bg-card dark:text-foreground"
                          )}
                        >
                          <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-[#FFF0F5] dark:bg-muted">
                            {x.photoUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={x.photoUrl} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <SpeciesIcon species={x.species} className="h-4 w-4 text-[#E0457B]/70" />
                            )}
                          </span>
                          {x.name}
                          {active && <Check className="h-4 w-4" strokeWidth={2.5} />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              {/* ---------- รายการจองน้อง (แสดงทุกตัวที่เลือก) ---------- */}
              {selectedPets.map((pet) => {
                const petAge = petAgeOf(pet);
                return (
                <div key={pet.id} className="relative flex items-center gap-4 overflow-hidden rounded-2xl border border-[#F6DCE7] bg-white p-3.5 shadow-[0_4px_20px_rgba(240,120,170,0.08)] dark:border-border dark:bg-card">
                  <PawDecor className="pointer-events-none absolute right-4 top-4 h-12 w-12 rotate-12 text-[#FFD6E6]/80 dark:text-primary/10" />
                  <div className="relative shrink-0">
                    <svg viewBox="0 0 24 24" aria-hidden className="absolute -left-2.5 -top-2.5 z-10 h-6 w-6 text-[#FF5C9E]">
                      <path d="M4 14 L7 6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                      <path d="M11 11 L15 3" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                      <path d="M14 18 L22 14" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                    </svg>
                    <div className="flex h-24 w-24 items-center sm:h-[100px] sm:w-[100px] justify-center overflow-hidden rounded-2xl bg-[#FFF0F5] dark:bg-muted">
                      {pet.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={pet.photoUrl} alt={pet.name} className="h-full w-full rounded-2xl object-cover" />
                      ) : (
                        <SpeciesIcon species={pet.species} className="h-12 w-12 text-[#E0457B]/60" />
                      )}
                    </div>
                  </div>
                  <div className="relative min-w-0 flex-1 space-y-2">
                    <p className="flex items-center gap-1.5 text-2xl font-bold text-[#2B2230] dark:text-foreground">
                      <span className="truncate">{petDisplayName(pet.name, locale === "th")}</span>
                      {pet.gender === "FEMALE" && <span className="text-2xl font-semibold text-[#F0357F]">♀</span>}
                      {pet.gender === "MALE" && <span className="text-2xl font-semibold text-[#F0357F]">♂</span>}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#FFF0F6] px-2.5 py-1 text-xs font-medium text-[#D6337C] dark:bg-primary/15 dark:text-primary">
                        <PawPrint className="h-3.5 w-3.5" />
                        {t.labels.species[pet.species]}
                      </span>
                      {pet.breed && (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#FFF0F6] px-2.5 py-1 text-xs font-medium text-[#D6337C] dark:bg-primary/15 dark:text-primary">
                          <Cake className="h-3.5 w-3.5" />
                          {p.breedLabel(pet.breed)}
                        </span>
                      )}
                      {petAge && (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#FFF0F6] px-2.5 py-1 text-xs font-medium text-[#D6337C] dark:bg-primary/15 dark:text-primary">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {petAge}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                );
              })}
              {/* ---------- ข้อมูลการจอง ---------- */}
              <div className="relative space-y-2.5">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-5 w-5 text-[#F0357F]" strokeWidth={2.2} />
                  <p className="text-base font-bold text-[#2B2230] dark:text-foreground">{p.bookingInfo}</p>
                </div>
                <div className="w-[200px] max-w-full space-y-1.5">
                  <Label className="text-sm font-medium text-[#2B2230] dark:text-foreground">{p.date}</Label>
                  <div className="w-full [&>div]:flex [&>div]:w-full [&>div>button]:w-full">
                    <ThaiDatePicker
                      value={date}
                      onChange={changeDate}
                      min={today}
                      triggerContent={
                        <span className="flex h-11 w-full items-center gap-2.5 rounded-2xl border border-[#F0DCE5] bg-white px-3.5 text-[15px] text-[#2B2230] transition-colors hover:border-[#F0A5C6] dark:border-border dark:bg-card dark:text-foreground">
                          <CalendarDays className="h-[18px] w-[18px] shrink-0 text-[#8A7A86] dark:text-muted-foreground" />
                          <span className="flex-1 text-left tabular-nums">{dateDisplay}</span>
                          <ChevronDown className="h-4 w-4 shrink-0 text-[#2B2230] dark:text-foreground" strokeWidth={2.5} />
                        </span>
                      }
                    />
                  </div>
                </div>
              </div>
              {/* ---------- ช่วงเวลา ---------- */}
              <div className="relative space-y-2.5">
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-[#F0357F]" strokeWidth={2.2} />
                  <p className="text-base font-bold text-[#2B2230] dark:text-foreground">{p.timeSlot}</p>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {slotOptions.map((s) => {
                    const active = s === time;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setTime(s)}
                        className={cn(
                          "flex h-11 items-center justify-center gap-2 rounded-full border text-[15px] font-medium tabular-nums transition-colors",
                          active
                            ? "border-transparent bg-gradient-to-r from-[#FF4F9A] to-[#E62B7B] font-semibold text-white shadow-[0_6px_16px_rgba(235,55,130,0.3)]"
                            : "border-[#F5D6E3] bg-white text-[#2B2230] hover:border-[#F0A5C6] dark:border-border dark:bg-card dark:text-foreground",
                        )}
                      >
                        {active && <Check className="h-4 w-4" strokeWidth={3} />}
                        {slotOf(s) ? slotLabel(s) : s}
                      </button>
                    );
                  })}
                </div>
              </div>
              {/* ---------- จุดรับ-ส่ง ---------- */}
              <div className="relative space-y-2.5">
                <div className="flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-[#F0357F]" strokeWidth={2.2} />
                  <Label htmlFor="pt-pickup" className="text-base font-bold text-[#2B2230] dark:text-foreground">
                    {p.pickupShort}
                  </Label>
                </div>
                <div className="relative rounded-2xl border border-[#F0DCE5] bg-white dark:border-border dark:bg-card">
                  <Textarea
                    id="pt-pickup"
                    rows={2}
                    value={pickup}
                    onChange={(e) => setPickup(e.target.value)}
                    className="min-h-[84px] resize-none rounded-2xl border-0 bg-transparent px-4 py-3 text-[15px] shadow-none focus-visible:ring-0"
                  />
                </div>
              </div>
              {/* ---------- หมายเหตุ ---------- */}
              <div className="relative space-y-2.5">
                <div className="flex items-center gap-2">
                  <NotebookPen className="h-5 w-5 text-[#F0357F]" strokeWidth={2.2} />
                  <p className="text-base font-bold text-[#2B2230] dark:text-foreground">{p.note}</p>
                </div>
                <div className="relative rounded-2xl border border-[#F0DCE5] bg-white dark:border-border dark:bg-card">
                  <Textarea
                    id="pt-note"
                    rows={2}
                    maxLength={200}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="min-h-[84px] resize-none rounded-2xl border-0 bg-transparent px-4 pb-7 pt-3 text-[15px] shadow-none focus-visible:ring-0"
                  />
                  <span className="pointer-events-none absolute bottom-2.5 right-4 text-xs tabular-nums text-[#9A8A95] dark:text-muted-foreground">
                    {note.length} / 200
                  </span>
                </div>
              </div>
            </>
          )}
          {customer && (
            <>
              {/* ---------- Footer: ตรึงขอบล่าง เห็นยอดกับปุ่มบันทึกตลอดทั้งสองแท็บ ---------- */}
              <div className="sticky -bottom-1 z-20 -mx-6 -mb-4 border-t border-[#F8DCE8] bg-white px-6 pt-3 pb-5 max-sm:px-4 dark:border-border dark:bg-card">
              {error && <p className="mb-2.5 text-sm text-destructive">{error}</p>}
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  {fare && (
                    <>
                      <p className="text-sm leading-tight whitespace-nowrap text-[#6B5A66] dark:text-muted-foreground">{p.fareTotal}</p>
                      <p className="text-2xl leading-tight font-bold tabular-nums text-[#C42A6E] dark:text-primary">{formatBaht(fare.total)}</p>
                    </>
                  )}
                </div>
                <div className="flex shrink-0 gap-3 max-sm:gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="h-11 rounded-full border border-[#F0DCE5] bg-white px-7 text-[15px] max-sm:px-4 font-semibold text-[#2B2230] shadow-sm transition-colors hover:bg-[#FFF6FA] disabled:opacity-60 dark:border-border dark:bg-card dark:text-foreground"
                >
                  {p.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-gradient-to-r from-[#FF4F9A] to-[#E62B7B] px-7 text-[15px] font-semibold text-white shadow-[0_8px_20px_rgba(235,55,130,0.35)] transition-opacity max-sm:px-4 hover:opacity-95 disabled:opacity-60"
                >
                  <CalendarCheck className="h-5 w-5 max-sm:hidden" />
                  {saving ? p.saving : p.saveBooking}
                </button>
                </div>
              </div>
              </div>
            </>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );}

function DetailDialog({
  item,
  initialTab,
  onPaymentChange,
  done,
  today,
  fmtFullDate,
  onClose,
  onEdit,
  onToggleDone,
  onDelete,}: {
  item: PetTaxiReminderItem;
  initialTab: DetailTab;
  onPaymentChange: (info: PetTaxiPaymentInfo | null) => void;
  done: boolean;
  today: string;
  fmtFullDate: (d: string) => string;
  onClose: () => void;
  onEdit: () => void;
  onToggleDone: () => void;
  onDelete: () => void;}) {
  const { t, locale } = useI18n();
  const p = t.petTaxi;
  const th = locale === "th";
  const isDone = done;
  const [tab, setTab] = React.useState<DetailTab>(initialTab);
  // การจองที่ไม่ได้คิดค่าใช้จ่ายไม่มีแท็บชำระเงิน — หน้าตาเหมือนเดิมทุกอย่าง
  const fare = item.fare ?? null;
  const shownTab: DetailTab = fare ? tab : "info";
  /** นัดของวันที่ผ่านมาแล้ว — แก้ไขไม่ได้ (ยังปรับสถานะจัดส่งได้) */
  const isPast = item.date < today;
  const status = petTaxiStatus(isDone, item.date, today);
  const slot = slotOf(item.time);
  const timeText = slot ? slotLabel(slot) : item.time;
  const pets = reminderPets(item);
  const pet = pets[0] ?? item.pet;
  const name = pet?.name ?? item.petName ?? item.customerName;
  const age = pet ? ageText(pet.birthDate, today, p) : null;
  const pill =
    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FFEAF3] px-3 py-1.5 text-[13px] font-medium text-[#D6337C] dark:bg-primary/15 dark:text-primary";
  const rowIcon = "h-5 w-5 shrink-0 text-[#F0357F]";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[92vh] gap-0 overflow-y-auto overflow-x-hidden rounded-[28px] border-0 bg-[#FFF9FB] p-0 shadow-[0_20px_60px_rgba(230,90,150,0.25)] ring-1 ring-[#F8DCE8] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden sm:max-w-[560px] dark:bg-card dark:ring-border"
      >
        {/* ---------- Header banner ---------- */}
        <div className="relative h-[132px] overflow-hidden bg-gradient-to-r from-[#FFE0EC] via-[#FFECF3] to-[#FFF4F8] sm:h-[140px] dark:from-[#4d2038] dark:via-[#412033] dark:to-[#361d2c]">
          {/* faint paw + dot accents */}
          <PawDecor className="pointer-events-none absolute left-[46%] top-4 h-9 w-9 rotate-12 text-[#FFC2DA]/60 dark:text-primary/15" />
          <PawDecor className="pointer-events-none absolute left-[52%] top-[62px] h-7 w-7 -rotate-12 text-[#FFC2DA]/50 dark:text-primary/10" />
          <span aria-hidden className="pointer-events-none absolute left-[42%] top-[70px] h-2.5 w-2.5 rounded-full bg-[#FFD0E2]/80 dark:bg-primary/15" />
          <span aria-hidden className="pointer-events-none absolute right-[7%] top-[88px] h-5 w-6 rounded-full bg-[#FFB8D4]/60 dark:bg-primary/15" />
          {/* title */}
          <div className="relative z-10 flex items-start gap-3 px-5 pt-6 sm:px-6">
            <PawPrint className="mt-0.5 h-9 w-9 shrink-0 fill-[#F0357F] text-[#F0357F]" strokeWidth={1.5} />
            <div className="min-w-0">
              <DialogTitle className="text-[22px] font-bold leading-tight text-[#2B2230] sm:text-[26px] dark:text-foreground">
                {p.petDetail}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-[13px] text-[#8A7A86] sm:text-[15px] dark:text-muted-foreground">
                {p.detailSubtitle}
              </DialogDescription>
            </div>
          </div>
          {/* wave (back layer, tinted) */}
          <svg viewBox="0 0 600 44" preserveAspectRatio="none" aria-hidden className="absolute inset-x-0 bottom-0 z-[4] h-[36px] w-full text-[#FFC9DE]/80 dark:text-primary/25">
            <path d="M0 4 C 80 22, 160 30, 260 24 C 360 18, 430 2, 520 8 C 555 10, 580 16, 600 18 L600 44 L0 44 Z" fill="currentColor" />
          </svg>
          {/* peeking golden retriever resting on the wave */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/pet-taxi-detail-dog.png"
            alt=""
            aria-hidden
            className="pointer-events-none absolute bottom-[8px] right-[64px] z-[11] hidden h-auto w-[140px] select-none sm:block"
          />
          {/* wave (front layer, body colour) */}
          <svg viewBox="0 0 600 44" preserveAspectRatio="none" aria-hidden className="absolute inset-x-0 bottom-0 z-10 h-[36px] w-full text-[#FFF9FB] dark:text-card">
            <path d="M0 16 C 80 34, 160 42, 260 36 C 360 30, 430 14, 520 20 C 555 22, 580 28, 600 30 L600 44 L0 44 Z" fill="currentColor" />
          </svg>
          {/* close */}
          <button
            type="button"
            onClick={onClose}
            aria-label={p.close}
            className="absolute right-4 top-4 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#3A3038] shadow-sm transition-colors hover:bg-[#FFF0F6] dark:bg-card dark:text-foreground"
          >
            <X className="h-5 w-5" strokeWidth={2.5} />
          </button>
        </div>

        <div className="space-y-3.5 px-4 pb-5 pt-1 sm:px-6">
          {fare && (
            <div role="tablist" className="relative grid grid-cols-2 gap-1 rounded-full bg-[#FFE6F0] p-1 dark:bg-primary/15">
              {(
                [
                  { key: "info", label: p.bookingInfo },
                  { key: "pay", label: p.payTab },
                ] as const
              ).map((x) => (
                <button
                  key={x.key}
                  type="button"
                  role="tab"
                  aria-selected={shownTab === x.key}
                  onClick={() => setTab(x.key)}
                  className={cn(
                    "flex h-11 min-w-0 items-center justify-center gap-2 rounded-full px-2 text-[15px] font-semibold transition-colors",
                    shownTab === x.key
                      ? "bg-white text-[#C42A6E] shadow-sm dark:bg-card dark:text-primary"
                      : "text-[#6B5A66] hover:text-[#C42A6E] dark:text-muted-foreground"
                  )}
                >
                  {x.label}
                  {x.key === "pay" && item.payment && (
                    <span
                      aria-hidden
                      className={cn("h-2 w-2 shrink-0 rounded-full", petTaxiPaymentDot[item.payment.state])}
                    />
                  )}
                </button>
              ))}
            </div>
          )}
          {fare && shownTab === "pay" && (
            <PetTaxiPaymentTab
              reminderId={item.id}
              fare={fare}
              timeLabel={(x) => (slotOf(x) ? slotLabel(slotOf(x)!) : x)}
              onInfoChange={onPaymentChange}
            />
          )}
          {shownTab === "info" && (
            <>
          {/* ---------- Pet hero card ---------- */}
          <div className="relative flex items-center gap-4 overflow-hidden rounded-2xl border border-[#F8DCE8] bg-white p-3.5 shadow-[0_4px_20px_rgba(240,120,170,0.08)] dark:border-border dark:bg-card">
            <PawDecor className="pointer-events-none absolute right-5 top-3 h-12 w-12 rotate-12 text-[#FFD6E6]/70 dark:text-primary/10" />
            <div className="relative shrink-0">
              <svg viewBox="0 0 24 24" aria-hidden className="absolute -left-2.5 -top-2.5 z-10 h-6 w-6 text-[#FF5C9E]">
                <path d="M4 14 L7 6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                <path d="M11 11 L15 3" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                <path d="M14 18 L22 14" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
              </svg>
              <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl bg-[#FFF0F5] sm:h-[108px] sm:w-[108px] dark:bg-muted">
                {pet?.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={pet.photoUrl} alt={name ?? ""} className="h-full w-full object-cover" />
                ) : (
                  <SpeciesIcon species={pet?.species ?? null} className="h-12 w-12 text-[#E0457B]/60" />
                )}
              </div>
            </div>
            <div className="relative min-w-0 flex-1 space-y-2.5">
              <p className="flex items-center gap-2 text-[22px] font-bold text-[#2B2230] sm:text-2xl dark:text-foreground">
                <span className="truncate">{name ? petDisplayName(name, th) : p.legacyPet}</span>
                {pet?.gender === "FEMALE" && <span className="text-2xl font-semibold text-[#F0357F]">♀</span>}
                {pet?.gender === "MALE" && <span className="text-2xl font-semibold text-[#F0357F]">♂</span>}
              </p>
              {pet && (
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className={pill}>
                    {t.labels.species[pet.species]}
                  </span>
                  {pet.breed && (
                    <span className={pill}>
                      {p.breedLabel(pet.breed)}
                    </span>
                  )}
                  {age && (
                    <span className={pill}>
                      {age}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* ---------- สัตว์เลี้ยงตัวที่ 2 ขึ้นไป ---------- */}
          {pets.slice(1).map((extraPet) => {
            const extraAge = ageText(extraPet.birthDate, today, p);
            return (
              <div
                key={extraPet.id}
                className="relative flex items-center gap-4 overflow-hidden rounded-2xl border border-[#F8DCE8] bg-white p-3.5 shadow-[0_4px_20px_rgba(240,120,170,0.08)] dark:border-border dark:bg-card"
              >
                <PawDecor className="pointer-events-none absolute right-5 top-3 h-12 w-12 rotate-12 text-[#FFD6E6]/70 dark:text-primary/10" />
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#FFF0F5] sm:h-[108px] sm:w-[108px] dark:bg-muted">
                  {extraPet.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={extraPet.photoUrl} alt={extraPet.name} className="h-full w-full object-cover" />
                  ) : (
                    <SpeciesIcon species={extraPet.species} className="h-12 w-12 text-[#E0457B]/60" />
                  )}
                </div>
                <div className="relative min-w-0 flex-1 space-y-2.5">
                  <p className="flex items-center gap-2 text-[22px] font-bold text-[#2B2230] sm:text-2xl dark:text-foreground">
                    <span className="truncate">{petDisplayName(extraPet.name, th)}</span>
                    {extraPet.gender === "FEMALE" && <span className="text-2xl font-semibold text-[#F0357F]">♀</span>}
                    {extraPet.gender === "MALE" && <span className="text-2xl font-semibold text-[#F0357F]">♂</span>}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <span className={pill}>{t.labels.species[extraPet.species]}</span>
                    {extraPet.breed && <span className={pill}>{p.breedLabel(extraPet.breed)}</span>}
                    {extraAge && <span className={pill}>{extraAge}</span>}
                  </div>
                </div>
              </div>
            );
          })}

          {/* ---------- ข้อมูลการจอง (ไม่มีไอคอนปฏิทินใหญ่ด้านซ้าย) ---------- */}
          <div className="rounded-2xl border border-[#F8DCE8] bg-white p-4 shadow-sm dark:border-border dark:bg-card">
            <div className="flex items-center gap-2">
              <p className="text-base font-bold text-[#2B2230] dark:text-foreground">{p.bookingInfo}</p>
              <span
                className={cn(
                  "ml-auto inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold",
                  petTaxiStatusPill[status]
                )}
              >
                {status === "undelivered" ? (
                  <AlertCircle className="h-3.5 w-3.5" strokeWidth={2.5} />
                ) : (
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                )}
                {{ booked: p.bookedStatus, undelivered: p.undeliveredStatus, delivered: p.deliveredStatus }[status]}
              </span>
            </div>
            <div className="mt-3.5 space-y-3 text-[15px] text-[#2B2230] dark:text-foreground">
              <p className="flex items-center gap-3">
                <CalendarDays className={rowIcon} strokeWidth={2.2} />
                <span>
                  {p.date} {fmtFullDate(item.date)}
                </span>
              </p>
              <p className="flex items-center gap-3">
                <Clock className={rowIcon} strokeWidth={2.2} />
                <span>
                  {p.time} {timeText} {p.oclock}
                </span>
              </p>
              <p className="flex items-center gap-3">
                <UserRound className={rowIcon} strokeWidth={2.2} />
                <span>
                  {customerDisplayName(customerFullName(item.customerName, item.customerNickname), th)}
                </span>
              </p>
              {item.phone && (
                <p className="flex items-center gap-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                    <Phone className="h-4 w-4 text-[#F0357F]" strokeWidth={2.2} />
                  </span>
                  <span>{item.phone}</span>
                </p>
              )}
              <p className="flex items-start gap-3">
                <MapPin className={cn(rowIcon, "mt-0.5 fill-[#F0357F] text-white")} strokeWidth={2} />
                <span className="whitespace-pre-line">{item.pickupLocation?.trim() || "-"}</span>
              </p>
            </div>
          </div>

          {/* ---------- หมายเหตุ ---------- */}
          <div className="relative overflow-hidden rounded-2xl border border-[#F8DCE8] bg-[#FFF3F8] p-4 dark:border-border dark:bg-primary/10">
            <PawDecor className="pointer-events-none absolute right-6 top-1/2 h-12 w-12 -translate-y-1/2 rotate-12 text-[#FFD0E2]/80 dark:text-primary/15" />
            <div className="relative flex items-center gap-2">
              <StickyNote className="h-5 w-5 text-[#F0357F]" strokeWidth={2.2} />
              <p className="text-base font-bold text-[#2B2230] dark:text-foreground">{p.note}</p>
            </div>
            <p className="relative mt-2.5 whitespace-pre-line pl-7 text-[15px] text-[#2B2230]/85 dark:text-foreground/85">
              {item.note?.trim() || "-"}
            </p>
          </div>

          {/* ---------- บันทึกโดย | แก้ไข | ยกเลิกการจอง ---------- */}
          <div className="flex items-center justify-between gap-1 rounded-2xl border border-[#F8DCE8] bg-[#FFF6FA] px-2 py-2.5 text-[13px] sm:gap-1.5 sm:px-2.5 sm:text-sm dark:border-border dark:bg-muted/40">
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              </span>
              <span className="shrink-0 whitespace-nowrap text-[#6B5A66] dark:text-muted-foreground">{p.recordedBy}:</span>
              <span className="whitespace-nowrap font-bold text-[#E0267A] dark:text-primary">
                {item.createdByName ?? p.unknownRecorder}
              </span>
            </div>
            <span aria-hidden className="h-6 w-px shrink-0 bg-[#F3CFE0] dark:bg-border" />
            {!isPast && (
              <>
                <button
                  type="button"
                  onClick={onEdit}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full px-1 py-1 font-medium text-[#2B2230] transition-colors hover:bg-[#FFEAF3] sm:px-1.5 dark:text-foreground dark:hover:bg-muted"
                >
                  <Pencil className="h-4 w-4" />
                  {p.edit}
                </button>
                <span aria-hidden className="h-6 w-px shrink-0 bg-[#F3CFE0] dark:bg-border" />
              </>
            )}
            <button
              type="button"
              onClick={onDelete}
              className="inline-flex shrink-0 items-center gap-1 rounded-full px-1 py-1 font-medium text-[#E0267A] transition-colors hover:bg-[#FFEAF3] sm:px-1.5 dark:text-primary dark:hover:bg-primary/10"
            >
              <Trash2 className="h-4 w-4" />
              {p.cancelBooking}
            </button>
          </div>

          {/* ---------- จัดส่งเรียบร้อย ---------- */}
          <div className="relative flex items-center gap-2 pt-1">
            <div aria-hidden className="pointer-events-none relative hidden h-12 w-12 shrink-0 text-[#FFD3E4] sm:block dark:text-primary/15">
              <PawDecor className="absolute bottom-0 left-0 h-9 w-9 -rotate-12" />
              <PawDecor className="absolute bottom-3 left-7 h-6 w-6 rotate-12" />
            </div>
            <button
              type="button"
              onClick={onToggleDone}
              aria-pressed={isDone}
              title={isDone ? p.markPending : undefined}
              className={cn(
                "flex h-12 flex-1 items-center justify-center gap-2.5 rounded-full text-lg font-semibold text-white transition-all hover:brightness-105 active:scale-[0.99]",
                isDone
                  ? "bg-gradient-to-r from-emerald-500 to-emerald-600 shadow-[0_8px_20px_rgba(16,185,129,0.35)]"
                  : "bg-gradient-to-r from-[#FF4F9A] to-[#E62B7B] shadow-[0_8px_20px_rgba(235,55,130,0.35)]"
              )}
            >
              <Check className="h-6 w-6" strokeWidth={3} />
              {isDone ? p.deliveryCompletedDone : p.deliveryCompleted}
            </button>
          </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );}
