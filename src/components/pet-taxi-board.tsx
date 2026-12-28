"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertCircle,
  Cake,
  CalendarCheck,
  CalendarDays,  Cat,
  Check,
  ChevronDown,  Clock,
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
import { addDaysThai } from "@/lib/slots";
import { useI18n } from "@/components/i18n-provider";
import { useConfirm } from "@/components/confirm-provider";
import { ThaiDatePicker } from "@/components/thai-date-picker";
import { CalendarDateJumpPicker } from "@/components/calendar-date-jump-picker";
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
  pets?: PetTaxiPetInfo[];};

export type PetTaxiHoliday = { date: string; title: string };

/** ช่วงเวลาจอง Pet Taxi — 12:00-13:00 เป็นช่วงพัก */
export const PET_TAXI_SLOTS = ["09:00", "10:00", "11:00", "13:00", "14:00", "15:00"] as const;

const PINK = "#E0457B";
function toMin(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;}

function slotEnd(s: string) {
  return `${String(Number(s.slice(0, 2)) + 1).padStart(2, "0")}:00`;}

function slotLabel(s: string) {
  return `${s} - ${slotEnd(s)}`;}

/** ช่วงเวลามาตรฐานที่เวลานี้ตกอยู่ (null = นอกช่วง) */
function slotOf(time: string): string | null {
  const mins = toMin(time);
  for (const s of PET_TAXI_SLOTS) {
    const start = toMin(s);
    if (mins >= start && mins < start + 60) return s;
  }
  return null;}

/** ชื่อลูกค้าเต็มพร้อมนามสกุล เช่น "ศุภกร จงพิริยะไพบูลย์" */
function customerFullName(name: string, nickname: string | null | undefined) {
  const last = nickname?.trim();
  if (!last || name.trim().includes(last)) return name;
  return (name.trim() + " " + last).trim();}

/** ชื่อลูกค้าใน popup รายละเอียด: ไทยนำหน้าด้วย "คุณ" (ถ้ายังไม่มี), อังกฤษแสดงชื่ออย่างเดียว */
function customerDisplayName(fullName: string, th: boolean) {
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

type BookingState = {
  mode: "create" | "edit";
  editId: string | null;
  date: string;
  time: string;
  customerId: string | null;
  petIds: string[];
  legacyName: string | null;
  pickupLocation: string;
  note: string;};

export function PetTaxiBoard({
  monthStr,
  selectedDate,
  today,
  view,
  reminders,
  customers,
  holidays,}: {
  monthStr: string;
  selectedDate: string;
  today: string;
  view: "month" | "week";
  reminders: PetTaxiReminderItem[];
  customers: PetTaxiCustomerOption[];
  holidays: PetTaxiHoliday[];}) {
  const { t, locale } = useI18n();
  const p = t.petTaxi;
  const th = locale === "th";
  const intlLocale = th ? "th-TH" : "en-US";
  const router = useRouter();
  const confirm = useConfirm();
  const [, startTransition] = React.useTransition();
  const [booking, setBooking] = React.useState<BookingState | null>(null);
  const [detailId, setDetailId] = React.useState<string | null>(null);
  // รายการที่เพิ่งบันทึก (แสดงใน popup รายละเอียดทันที ก่อนหน้าที่ refresh เสร็จ)
  const [justSaved, setJustSaved] = React.useState<PetTaxiReminderItem | null>(null);
  const [doneOverride, setDoneOverride] = React.useState<Record<string, boolean>>({});
  const allReminders = React.useMemo(() => {
    if (!justSaved) return reminders;
    const idx = reminders.findIndex((r) => r.id === justSaved.id);
    if (idx >= 0) return reminders.map((r) => (r.id === justSaved.id ? { ...r, ...justSaved } : r));
    return [...reminders, justSaved];
  }, [reminders, justSaved]);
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
  const isDone = (r: PetTaxiReminderItem) => doneOverride[r.id] ?? r.done;
  /** คิวของวันที่ผ่านมาแล้วแต่ยังไม่ได้ปรับสถานะ (ยังไม่ได้ทำเครื่องหมายว่าเรียกรถแล้ว) */
  const overdueOf = (date: string) => (date < today ? (byDay.get(date) ?? []).filter((r) => !isDone(r)) : []);
  const detail = detailId
    ? allReminders.find((r) => r.id === detailId) ?? (justSaved?.id === detailId ? justSaved : null)
    : null;
  const href = (date: string, v: "month" | "week" = view, month = date.slice(0, 7)) =>
    `/calendar-pet-taxi?month=${month}&date=${date}&view=${v}`;
  const fmtFullDate = (d: string) =>
    new Intl.DateTimeFormat(intlLocale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
      new Date(`${d}T00:00:00Z`)
    );
  const fmtShortDay = (d: string) =>
    new Intl.DateTimeFormat(intlLocale, { weekday: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
  function bookingsForSlot(date: string, slot: string) {
    return (byDay.get(date) ?? []).filter((r) => slotOf(r.time) === slot);
  }
  function openBooking(date: string, slot: string | null) {
    // จองย้อนหลังไม่ได้ — ถ้าเป็นวันที่ผ่านมาแล้ว ให้เปิดฟอร์มของวันนี้แทน
    if (date < today) date = today;
    // ไม่จำกัดจำนวนการจองต่อช่วงเวลา — ถ้าไม่ได้ระบุช่วง ให้ใช้ช่วงแรก
    const s = slot ?? PET_TAXI_SLOTS[0];
    setDetailId(null);
    setBooking({
      mode: "create",
      editId: null,
      date,
      time: s,
      customerId: null,
      petIds: [],
      legacyName: null,
      pickupLocation: "",
      note: "",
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
      description: p.cancelBookingDesc(slotOf(r.time) ? slotLabel(slotOf(r.time)!) : r.time, reminderPetLabel(r, th)),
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
  // ---------- navigation ----------
  const [my, mm] = monthStr.split("-").map(Number);
  const prevMonthStr = (() => {
    const d = new Date(Date.UTC(my, mm - 2, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  })();
  const nextMonthStr = (() => {
    const d = new Date(Date.UTC(my, mm, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  })();
  function monthNavTarget(target: string) {
    // ถ้าวันนี้/วันที่เลือกอยู่ในเดือนนั้น ให้เลือกวันนั้น ไม่งั้นเลือกวันที่ 1
    if (selectedDate.slice(0, 7) === target) return selectedDate;
    if (today.slice(0, 7) === target) return today;
    return `${target}-01`;
  }
  const weekStart = addDaysThai(selectedDate, -weekdayOf(selectedDate));
  const weekDays = Array.from({ length: 7 }, (_, i) => addDaysThai(weekStart, i));
  const prevHref =
    view === "month"
      ? href(monthNavTarget(prevMonthStr), "month", prevMonthStr)
      : href(addDaysThai(selectedDate, -7), "week");
  const nextHref =
    view === "month"
      ? href(monthNavTarget(nextMonthStr), "month", nextMonthStr)
      : href(addDaysThai(selectedDate, 7), "week");
  // ---------- month grid ----------
  const daysInMonth = new Date(Date.UTC(my, mm, 0)).getUTCDate();
  const leading = new Date(Date.UTC(my, mm - 1, 1)).getUTCDay();
  const gridStart = addDaysThai(`${monthStr}-01`, -leading);
  const totalCells = Math.ceil((leading + daysInMonth) / 7) * 7;
  const gridDays = Array.from({ length: totalCells }, (_, i) => addDaysThai(gridStart, i));
  const dayReminders = byDay.get(selectedDate) ?? [];
  const selectedHoliday = holidayByDay.get(selectedDate);
  // badge เล็กใต้เลขวันที่ (วันหยุด / คิวค้างสถานะ)
  const dayBadge = "mt-0.5 inline-flex items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-[1.35]";
  const overduePill =
    "bg-red-100 text-red-700 ring-1 ring-red-200 dark:bg-red-500/20 dark:text-red-300 dark:ring-red-400/30";
  const holidayPill = "bg-slate-100 text-slate-500 ring-1 ring-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:ring-slate-600";
  return (
    <div className="mx-auto max-w-[1800px] space-y-5">
      {/* ---------- Header ---------- */}
      <div className="pt-1">
        <h1 className="text-3xl font-bold tracking-tight">{p.title}</h1>
      </div>
      {/* ---------- Top control bar ---------- */}
      <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-[1fr_380px]">
        <div className="flex justify-end">
          <CalendarDateJumpPicker value={selectedDate} basePath="/calendar-pet-taxi" view={view} />
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => openBooking(selectedDate, null)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#E0457B] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#CC3A6E]"
          >
            <Plus className="h-4 w-4" />
            {p.newBooking}
          </button>
        </div>
      </div>
      {/* ---------- Main layout ---------- */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1fr_380px]">
        {/* Calendar card */}
        <div className="relative overflow-hidden rounded-3xl border border-[#F5DCE6] bg-white p-5 shadow-sm sm:p-6 dark:border-border dark:bg-card">
          <PawDecor className="pointer-events-none absolute -right-2 bottom-8 h-20 w-20 text-[#FBE3EC] dark:text-primary/10" />
          {view === "month" ? (
            <div className="relative grid grid-cols-7 gap-y-2 text-center">
              {t.common.weekdaysShort.map((w) => (
                <div key={w} className="pb-3 text-sm font-semibold text-foreground/80">
                  {w}
                </div>
              ))}
              {gridDays.map((dateStr) => {
                const inMonth = dateStr.slice(0, 7) === monthStr;
                const list = byDay.get(dateStr) ?? [];
                const isHoliday = holidayByDay.has(dateStr);
                const isSelected = dateStr === selectedDate;
                const isToday = dateStr === today;
                const d = Number(dateStr.slice(8, 10));
                const overdueCount = overdueOf(dateStr).length;
                const tip =
                  [
                    isHoliday ? p.holidayClosed(holidayByDay.get(dateStr)!) : null,
                    overdueCount > 0 ? p.overdueTitle(overdueCount) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || undefined;
                return (
                  <div key={dateStr} className="flex justify-center py-1">
                    <Link
                      href={href(dateStr, "month", inMonth ? monthStr : dateStr.slice(0, 7))}
                      title={tip}
                      className={cn(
                        "flex h-14 w-14 flex-col items-center justify-center rounded-2xl text-base font-medium transition-colors sm:h-16 sm:w-16",
                        isSelected
                          ? "bg-[#E0457B] font-bold text-white shadow-md shadow-[#E0457B]/25"
                          : "hover:bg-[#FDE7EF] dark:hover:bg-muted",
                        !isSelected && (!inMonth || dateStr < today) && "text-muted-foreground/40",
                        !isSelected && isToday && "ring-1 ring-[#E0457B]/40"
                      )}
                    >
                      <span>{d}</span>
                      {overdueCount > 0 ? (
                        <span
                          className={cn(
                            dayBadge,
                            isSelected ? "bg-white text-red-600" : overduePill
                          )}
                        >
                          <AlertCircle className="h-3 w-3" aria-hidden />
                          {p.overdueBadge(overdueCount)}
                        </span>
                      ) : isHoliday ? (
                        <span className={cn(dayBadge, isSelected ? "bg-white/25 text-white" : holidayPill)}>
                          {p.holidayBadge}
                          {list.length > 0 && (
                            <span className={cn("h-1 w-1 rounded-full", isSelected ? "bg-white" : "bg-[#E0457B]")} />
                          )}
                        </span>
                      ) : (
                        list.length > 0 && (
                          <span className={cn("mt-1 h-1.5 w-1.5 rounded-full", isSelected ? "bg-white" : "bg-[#E0457B]")} />
                        )
                      )}
                    </Link>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="relative grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {weekDays.map((dateStr) => {
                const list = byDay.get(dateStr) ?? [];
                const isSelected = dateStr === selectedDate;
                const isHoliday = holidayByDay.has(dateStr);
                const weekOverdue = overdueOf(dateStr).length;
                return (
                  <div
                    key={dateStr}
                    className={cn(
                      "flex min-h-[260px] flex-col rounded-2xl border p-2",
                      isSelected
                        ? "border-[#E0457B] bg-[#FFF6F9] dark:bg-primary/10"
                        : "border-[#F6DCE6] bg-white dark:border-border dark:bg-card"
                    )}
                  >
                    <Link href={href(dateStr, "week")} className="mb-2 flex flex-col items-center rounded-xl py-1 hover:bg-[#FDE7EF] dark:hover:bg-muted">
                      <span className="text-xs text-muted-foreground">{fmtShortDay(dateStr)}</span>
                      <span
                        className={cn(
                          "mt-0.5 flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold",
                          isSelected && "bg-[#E0457B] text-white",
                          !isSelected && dateStr === today && "ring-1 ring-[#E0457B]/50",
                          !isSelected && dateStr < today && "text-muted-foreground/40"
                        )}
                      >
                        {Number(dateStr.slice(8, 10))}
                      </span>
                      {isHoliday && (
                        <span title={p.holidayClosed(holidayByDay.get(dateStr)!)} className={cn(dayBadge, holidayPill)}>
                          {p.holidayBadge}
                        </span>
                      )}
                      {weekOverdue > 0 && (
                        <span title={p.overdueTitle(weekOverdue)} className={cn(dayBadge, overduePill)}>
                          <AlertCircle className="h-3 w-3" aria-hidden />
                          {p.overdueBadge(weekOverdue)}
                        </span>
                      )}
                    </Link>
                    <div className="flex flex-1 flex-col gap-1">
                      {PET_TAXI_SLOTS.map((s) => {
                        const rs = bookingsForSlot(dateStr, s);
                        const isPast = dateStr < today;
                        return (
                          <div
                            key={s}
                            className={cn(
                              "rounded-lg px-1.5 py-1 text-[11px] leading-tight",
                              rs.length > 0
                                ? isPast && rs.some((r) => !isDone(r))
                                  ? "bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-400/30"
                                  : "bg-[#FDE7EF] text-[#C2346A] dark:bg-primary/15 dark:text-primary"
                                : isPast
                                  ? "border border-dashed border-slate-200 text-muted-foreground/40 dark:border-border/60"
                                  : "border border-dashed border-[#F6DCE6] text-muted-foreground dark:border-border"
                            )}
                          >
                            <div className="flex items-center justify-between">
                              {rs.length === 0 && !isPast ? (
                                <button
                                  type="button"
                                  onClick={() => openBooking(dateStr, s)}
                                  className="flex w-full items-center justify-between tabular-nums transition-colors hover:text-[#E0457B]"
                                >
                                  {s}
                                  <Plus className="h-3 w-3" />
                                </button>
                              ) : (
                                <>
                                  <span className="font-semibold tabular-nums">{s}</span>
                                  {!isPast && (
                                    <button
                                      type="button"
                                      onClick={() => openBooking(dateStr, s)}
                                      aria-label={p.book}
                                      title={p.book}
                                      className="flex h-4 w-4 items-center justify-center rounded-full text-[#C2346A] transition-colors hover:bg-white/70 dark:hover:bg-card"
                                    >
                                      <Plus className="h-3 w-3" />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                            {rs.map((r) => (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => setDetailId(r.id)}
                                className="mt-0.5 flex w-full items-center gap-1 rounded-md bg-white/70 px-1 py-0.5 text-left transition-colors hover:bg-white dark:bg-card/60 dark:hover:bg-card"
                              >
                                <span className="block truncate">{reminderPetLabel(r, th)}</span>
                                {isDone(r) ? (
                                  <Check className="h-3 w-3 shrink-0 text-emerald-500" />
                                ) : isPast ? (
                                  <AlertCircle className="h-3 w-3 shrink-0 text-red-500" aria-hidden />
                                ) : null}
                              </button>
                            ))}
                          </div>
                        );
                      })}
                                            {list
                        .filter((r) => !slotOf(r.time))
                        .map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => setDetailId(r.id)}
                            className="rounded-lg bg-muted px-1.5 py-1 text-left text-[11px] leading-tight"
                          >
                            <span className="block font-semibold tabular-nums">{r.time}</span>
                            <span className="block truncate">{reminderPetLabel(r, th)}</span>
                          </button>
                        ))}
                    </div>
                    <p className="mt-1.5 text-center text-[10px] text-muted-foreground">
                      {p.queueCount(list.length)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
          {/* Legend */}
          <div className="relative mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#E0457B]" />
              {p.hasBooking}
            </span>
          </div>
        </div>
        {/* Right panel */}
        <div className="space-y-3.5 rounded-3xl border border-[#F6DCE6] bg-[#FFF6F9] p-4 dark:border-border dark:bg-card/60">
          {/* Selected date card */}
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-xs dark:bg-card">
            <div className="flex items-center gap-3">
              <CalendarDays className="h-6 w-6 shrink-0 text-[#E0457B]" />
              <div>
                <p className="text-xs text-muted-foreground">{p.selectedDate}</p>
                <p className="text-lg font-bold">{fmtFullDate(selectedDate)}</p>
                {selectedHoliday && (
                  <span className={cn(dayBadge, holidayPill, "mt-1 px-2 text-xs")}>{p.holidayClosed(selectedHoliday)}</span>
                )}
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-[#FDE7EF] px-3 py-1 text-xs font-semibold text-[#E0457B] dark:bg-primary/15 dark:text-primary">
              {p.queueCount(dayReminders.length)}
            </span>
          </div>
          {/* Time slots card */}
          <div className="rounded-2xl bg-white p-4 shadow-xs dark:bg-card">
            <div className="mb-3 flex items-center gap-2">
              <Clock className="h-5 w-5 text-foreground/70" />
              <p className="font-semibold">{p.availableSlots}</p>
            </div>
            <div className="space-y-2">
              {PET_TAXI_SLOTS.map((s) => {
                const rs = bookingsForSlot(selectedDate, s);
                return (
                  <div key={s} className="rounded-2xl bg-[#FFF9FB] px-3.5 py-2.5 dark:bg-muted/40">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium tabular-nums">{slotLabel(s)}</span>
                      {selectedDate < today ? (
                        <button
                          type="button"
                          disabled
                          className="cursor-not-allowed rounded-full border border-slate-200 bg-slate-100 px-5 py-1 text-xs font-semibold text-slate-400 dark:border-border dark:bg-muted dark:text-muted-foreground"
                        >
                          {p.book}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openBooking(selectedDate, s)}
                          className="rounded-full border border-[#E0457B] bg-white px-5 py-1 text-xs font-semibold text-[#E0457B] transition-colors hover:bg-[#E0457B] hover:text-white dark:bg-transparent"
                        >
                          {p.book}
                        </button>
                      )}
                    </div>
                    {rs.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {rs.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => setDetailId(r.id)}
                            title={selectedDate < today && !isDone(r) ? p.overdueTitle(1) : undefined}
                            className={cn(
                              "inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
                              selectedDate < today && !isDone(r)
                                ? "bg-red-50 pr-1 text-red-700 ring-1 ring-red-200 hover:bg-red-100 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-400/30 dark:hover:bg-red-500/25"
                                : "bg-[#FDE7EF] text-[#C2346A] hover:bg-[#F9D3E1] dark:bg-primary/15 dark:text-primary dark:hover:bg-primary/25"
                            )}
                          >
                            <span className="truncate">{reminderPetLabel(r, th)}</span>
                            {isDone(r) ? (
                              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                            ) : selectedDate < today ? (
                              // ไอคอนในวงกลมแบบการ์ดแจ้งเตือน = ยังไม่ได้ปรับสถานะ
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-500/25 dark:text-red-300">
                                <AlertCircle className="h-3.5 w-3.5" aria-hidden />
                              </span>
                            ) : null}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
                            {dayReminders
                .filter((r) => !slotOf(r.time))
                .map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setDetailId(r.id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl bg-[#FFF9FB] px-3.5 py-2.5 text-left dark:bg-muted/40"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="text-sm tabular-nums text-muted-foreground">{r.time}</span>
                      <span className="truncate rounded-full bg-[#FDE7EF] px-2 py-0.5 text-xs font-medium text-[#C2346A] dark:bg-primary/15 dark:text-primary">
                        {reminderPetLabel(r, th)}
                      </span>
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      </div>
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
            setDetailId(saved.id);
            if (mode === "create") toast.success(p.savedBooking);
            startTransition(() => {
              if (saved.date !== selectedDate) {
                router.push(href(saved.date, view));
              }
              router.refresh();
            });
          }}
        />
      )}
      {/* ---------- Detail popup ---------- */}
      {detail && (
        <DetailDialog
          item={detail}
          done={doneOverride[detail.id] ?? detail.done}
          today={today}
          fmtFullDate={fmtFullDate}
          onClose={() => setDetailId(null)}
          onEdit={() => openEdit(detail)}
          onToggleDone={() => toggleDone(detail)}
          onDelete={() => remove(detail)}
        />
      )}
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
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const legacy = state.mode === "edit" && !customerId && !!state.legacyName;
    if (!customerId && !legacy) {
      setError(p.customerRequiredNew);
      return;
    }
    if (customerId && selectedPets.length === 0) {
      setError(p.petRequired);
      return;
    }
    if (!date || !time) {
      setError(p.dateTimeRequired);
      return;
    }
    // จองหรือย้ายนัดไปวันที่ผ่านมาแล้วไม่ได้
    if (date < today) {
      setError(p.pastDateNotAllowed);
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
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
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
          {/* paw watermark bottom-left — แสดงเฉพาะตอนเลือกลูกค้าแล้ว (ไม่ให้ทับมุมช่องค้นหา) */}
          {customer && (
          <div aria-hidden className="pointer-events-none absolute bottom-3 left-3 text-[#FFD3E4]/80 dark:text-primary/10">
            <PawDecor className="h-12 w-12 -rotate-12" />
            <PawDecor className="absolute left-10 top-6 h-7 w-7 rotate-12" />
          </div>
          )}
          {/* ---------- ลูกค้า ---------- */}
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
          {customer && (
            <>
              {/* ---------- สัตว์เลี้ยง ---------- */}
              <div className="relative space-y-2.5">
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
              {error && <p className="relative text-sm text-destructive">{error}</p>}
              {/* ---------- Footer ---------- */}
              <div className="relative flex justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="h-11 rounded-full border border-[#F0DCE5] bg-white px-7 text-[15px] font-semibold text-[#2B2230] shadow-sm transition-colors hover:bg-[#FFF6FA] disabled:opacity-60 dark:border-border dark:bg-card dark:text-foreground"
                >
                  {p.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-gradient-to-r from-[#FF4F9A] to-[#E62B7B] px-7 text-[15px] font-semibold text-white shadow-[0_8px_20px_rgba(235,55,130,0.35)] transition-opacity hover:opacity-95 disabled:opacity-60"
                >
                  <CalendarCheck className="h-5 w-5" />
                  {saving ? p.saving : p.saveBooking}
                </button>
              </div>
            </>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );}

function DetailDialog({
  item,
  done,
  today,
  fmtFullDate,
  onClose,
  onEdit,
  onToggleDone,
  onDelete,}: {
  item: PetTaxiReminderItem;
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
  /** นัดของวันที่ผ่านมาแล้ว — แก้ไขไม่ได้ (ยังปรับสถานะจัดส่งได้) */
  const isPast = item.date < today;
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
                  isDone
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "bg-[#FFE4F0] text-[#D6337C] dark:bg-primary/15 dark:text-primary"
                )}
              >
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
                {isDone ? p.deliveredStatus : p.bookedStatus}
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
        </div>
      </DialogContent>
    </Dialog>
  );}
