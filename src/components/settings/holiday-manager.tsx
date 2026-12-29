"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { upsertHoliday, deleteHoliday } from "@/app/actions/settings";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PawPrint } from "@/components/dashboard-illustrations";
import { useI18n } from "@/components/i18n-provider";
import { useConfirm } from "@/components/confirm-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ThaiDatePicker } from "@/components/thai-date-picker";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type HolidayKind = "NORMAL" | "SPECIAL";

type Holiday = {
  id: string;
  date: string; // YYYY-MM-DD (เวลาไทย)
  title: string;
  kind: HolidayKind;
  extraCharge: number;
};

/** สีตามชนิดวันหยุด — ร้านหยุด = เทา (เหมือนปิดใช้งาน), หยุดพิเศษ = ชมพูเข้ม */
const KIND_STYLE: Record<
  "NORMAL" | "SPECIAL",
  { cell: string; chip: string; tile: string; badge: string; dot: string }
> = {
  NORMAL: {
    cell: "bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-300",
    chip: "bg-slate-300/70 text-slate-600 dark:bg-slate-600 dark:text-slate-200",
    tile: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300",
    badge:
      "bg-slate-100 text-slate-600 ring-1 ring-slate-300/80 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600",
    dot: "bg-slate-400",
  },
  SPECIAL: {
    cell: "bg-primary/30 text-foreground",
    chip: "bg-primary/35 text-primary",
    tile: "bg-primary/15 text-primary",
    badge: "bg-primary/10 text-primary ring-1 ring-primary/30",
    dot: "bg-primary",
  },
};

const empty = {
  date: "",
  title: "",
  kind: "SPECIAL" as HolidayKind,
  extraCharge: "0",
};
const PAGE_SIZE = 5;

const CARD =
  "rounded-3xl border border-border/70 bg-card p-5 shadow-[0_6px_24px_-12px_rgb(236_72_153/0.28)]";

/** วันที่แบบไทย (พ.ศ.) จากสตริง YYYY-MM-DD — ตรึงเวลาไทยกันวันเลื่อนข้ามโซน */
function fmt(
  dateStr: string,
  locale: string,
  opts: Intl.DateTimeFormatOptions,
) {
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "th-TH", {
    timeZone: "Asia/Bangkok",
    ...opts,
  }).format(new Date(`${dateStr}T12:00:00+07:00`));
}

/** เลขหน้าที่จะแสดง: หน้าแรก/หน้าสุดท้าย/หน้าปัจจุบันและข้างเคียง ที่เหลือย่อเป็น … */
function pageItems(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, current - 1, current, current + 1]);
  const nums = [...set]
    .filter((n) => n >= 1 && n <= total)
    .sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) out.push("…");
    out.push(n);
  });
  return out;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function HolidayManager({ holidays }: { holidays: Holiday[] }) {
  const { t, locale } = useI18n();
  const h = t.settings.holidays;
  const confirm = useConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Holiday | null>(null);
  const [form, setForm] = useState(empty);

  const today = new Date();
  const [view, setView] = useState({
    year: today.getFullYear(),
    month: today.getMonth(),
  });
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<"ALL" | HolidayKind>("ALL");
  const [page, setPage] = useState(1);

  const byDate = useMemo(
    () => new Map(holidays.map((x) => [x.date, x])),
    [holidays],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return holidays.filter(
      (x) =>
        (kindFilter === "ALL" || x.kind === kindFilter) &&
        (!q || x.title.toLowerCase().includes(q)),
    );
  }, [holidays, query, kindFilter]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // ตารางปฏิทิน: เริ่มวันอาทิตย์ เติมวันของเดือนก่อน/หลังให้เต็มสัปดาห์
  const cells = useMemo(() => {
    const first = new Date(view.year, view.month, 1);
    const start = new Date(view.year, view.month, 1 - first.getDay());
    const days = new Date(view.year, view.month + 1, 0).getDate();
    const total = Math.ceil((first.getDay() + days) / 7) * 7;
    return Array.from({ length: total }, (_, i) => {
      const d = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + i,
      );
      return {
        key: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
        day: d.getDate(),
        inMonth: d.getMonth() === view.month,
      };
    });
  }, [view]);

  const monthLabel = fmt(`${view.year}-${pad(view.month + 1)}-15`, locale, {
    month: "long",
    year: "numeric",
  });
  // 2024-01-07 เป็นวันอาทิตย์ — ใช้สร้างหัวคอลัมน์ อา.–ส.
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    fmt(`2024-01-${pad(7 + i)}`, locale, { weekday: "short" }),
  );

  function shiftMonth(delta: number) {
    setView((v) => {
      const d = new Date(v.year, v.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  function openNew() {
    setEditing(null);
    setForm(empty);
    setOpen(true);
  }
  function openEdit(x: Holiday) {
    setEditing(x);
    setForm({
      date: x.date,
      title: x.title,
      kind: x.kind,
      extraCharge: String(x.extraCharge),
    });
    setOpen(true);
  }

  function save() {
    startTransition(async () => {
      const res = await upsertHoliday({
        id: editing?.id,
        date: form.date,
        title: form.title,
        kind: form.kind,
        extraCharge: form.kind === "NORMAL" ? 0 : form.extraCharge,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message);
      setOpen(false);
      router.refresh();
    });
  }

  async function remove(id: string) {
    if (!(await confirm({ title: h.confirmDelete, tone: "danger" }))) return;
    startTransition(async () => {
      const res = await deleteHoliday(id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message);
      router.refresh();
    });
  }

  const kindBadge = (k: HolidayKind) =>
    cn(
      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
      KIND_STYLE[k].badge,
    );
  const kindName = (k: HolidayKind) =>
    k === "NORMAL" ? h.kindNormal : h.kindSpecial;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* ปฏิทิน */}
      <section className={cn(CARD, "relative self-start")}>
        <PawPrint className="pointer-events-none absolute top-3 left-[46%] h-12 w-12 rotate-12 text-primary/15 lg:max-xl:hidden" />
        <PawPrint className="pointer-events-none absolute right-6 bottom-4 h-12 w-12 -rotate-12 text-primary/15" />
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-xl font-bold whitespace-nowrap lg:max-xl:text-[17px]">
            <CalendarDays className="h-5 w-5 text-primary" />
            {h.calendarTitle}
          </h2>

          <div className="flex items-center gap-2 lg:max-xl:gap-0.5">
            <button
              type="button"
              aria-label={h.prevMonth}
              onClick={() => shiftMonth(-1)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary hover:bg-primary/20"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-32 text-center font-semibold whitespace-nowrap lg:max-xl:min-w-[6.5rem] lg:max-xl:text-sm">
              {monthLabel}
            </span>
            <button
              type="button"
              aria-label={h.nextMonth}
              onClick={() => shiftMonth(1)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary hover:bg-primary/20"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 text-center text-sm">
          {/* หัวตารางต่อกันเป็นแถบเดียว (คอลัมน์ติดกัน) */}
          {weekdays.map((w, i) => (
            <div
              key={w}
              className={cn(
                "bg-primary/10 py-2.5 font-semibold text-primary lg:max-xl:text-xs lg:max-xl:leading-5",
                i === 0 && "rounded-l-xl",
                i === 6 && "rounded-r-xl",
                i > 0 && "border-l border-primary/15",
              )}
            >
              {w}
            </div>
          ))}
          {cells.map((c) => {
            const hol = byDate.get(c.key);
            return (
              <div key={c.key} className="p-[3px]">
                {/* วันหยุดปกติ/พิเศษหน้าตาเหมือนกัน (ทั้งช่องมีพื้น + ป้ายชื่อประเภท) ต่างกันแค่สี */}
                <div
                  className={cn(
                    "flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl font-medium",
                    !hol &&
                      (c.inMonth ? "bg-card" : "text-muted-foreground/40"),
                    hol && KIND_STYLE[hol.kind].cell,
                  )}
                >
                  <span>{c.day}</span>
                  {hol && (
                    <span
                      className={cn(
                        // แท็บเล็ตแนวนอน: ช่องแคบ คำจะตัดเป็น 2 บรรทัด ใช้สีช่องกับคำอธิบายใต้ปฏิทินแทน
                        "rounded-full px-1.5 text-[10px] leading-4 lg:max-xl:hidden",
                        KIND_STYLE[hol.kind].chip,
                      )}
                    >
                      {hol.kind === "NORMAL" ? h.kindNormal : h.kindSpecial}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex items-center gap-5 text-sm">
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-slate-300" />{" "}
            {h.kindNormal}
          </span>
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-primary/40" />{" "}
            {h.kindSpecial}
          </span>
        </div>
      </section>

      {/* รายการ */}
      <section className={cn(CARD, "relative")}>
        {/* แมวนอนพาดขอบบนการ์ด — เส้นตัวแมวตรงกับขอบการ์ด อุ้งเท้าห้อยทับลงมา */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/holiday-cat.webp"
          alt=""
          className="pointer-events-none absolute right-[6%] bottom-full z-10 hidden w-56 translate-y-[15%] md:block"
        />
        <PawPrint className="pointer-events-none absolute right-6 bottom-4 h-11 w-11 rotate-12 text-primary/15" />
        <PawPrint className="pointer-events-none absolute right-[4.5rem] bottom-3 h-6 w-6 -rotate-12 text-primary/15" />
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-xl font-bold">
            <ListChecks className="h-5 w-5 text-primary" />
            {h.listTitle}
          </h2>
          <Button
            onClick={openNew}
            className="h-10 rounded-full px-5 font-semibold"
          >
            <Plus /> {h.addHoliday}
          </Button>
        </div>

        <div className="mb-4 flex gap-3">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={h.searchPlaceholder}
              className="h-11 rounded-full bg-card pl-11"
            />
          </div>
          <select
            value={kindFilter}
            onChange={(e) => {
              setKindFilter(e.target.value as "ALL" | HolidayKind);
              setPage(1);
            }}
            className="h-11 rounded-full border border-input bg-card px-4 text-sm"
          >
            <option value="ALL">{h.filterAll}</option>
            <option value="NORMAL">{h.kindNormal}</option>
            <option value="SPECIAL">{h.kindSpecial}</option>
          </select>
        </div>

        <div className="space-y-2.5">
          {rows.map((x) => (
            <div
              key={x.id}
              className="flex items-center gap-4 rounded-2xl border border-border/60 bg-card p-3"
            >
              <div
                className={cn(
                  "flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl",
                  KIND_STYLE[x.kind].tile,
                )}
              >
                <span className="text-2xl leading-none font-bold">
                  {fmt(x.date, locale, { day: "numeric" })}
                </span>
                <span className="text-xs font-semibold">
                  {fmt(x.date, locale, { month: "short" })}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{x.title}</span>
                  <span className={kindBadge(x.kind)}>
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        KIND_STYLE[x.kind].dot,
                      )}
                    />
                    {kindName(x.kind)}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  {fmt(x.date, locale, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                  {x.kind === "SPECIAL" && (
                    <span className="rounded-full bg-emerald-500 px-2.5 py-0.5 text-xs font-semibold text-white tabular-nums">
                      +{formatNumber(x.extraCharge)}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-9 w-9"
                  onClick={() => openEdit(x)}
                >
                  <Pencil className="h-4 w-4 text-primary" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-9 w-9"
                  onClick={() => remove(x.id)}
                >
                  <Trash2 className="h-4 w-4 text-primary" />
                </Button>
              </div>
            </div>
          ))}
          {rows.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {holidays.length === 0 ? h.empty : h.noMatch}
            </p>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(safePage - 1)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {pageItems(safePage, pageCount).map((it, i) =>
              it === "…" ? (
                <span key={`gap-${i}`} className="px-1 text-muted-foreground">
                  …
                </span>
              ) : (
                <button
                  key={it}
                  type="button"
                  onClick={() => setPage(it)}
                  className={cn(
                    "flex h-9 min-w-9 items-center justify-center rounded-xl px-2 text-sm font-semibold",
                    it === safePage
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-card hover:bg-primary/10",
                  )}
                >
                  {it}
                </button>
              ),
            )}
            <button
              type="button"
              disabled={safePage >= pageCount}
              onClick={() => setPage(safePage + 1)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <span className="text-sm text-muted-foreground">
            {h.pageOf(safePage, pageCount)} · {h.totalCount(filtered.length)}
          </span>
        </div>
      </section>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? h.editHoliday : h.addHoliday}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>{h.kindLabel}</Label>
              <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
                {(["NORMAL", "SPECIAL"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setForm({ ...form, kind: k })}
                    className={cn(
                      "h-9 rounded-full text-sm font-medium transition-colors",
                      form.kind === k
                        ? "bg-primary text-primary-foreground"
                        : "text-foreground/70",
                    )}
                  >
                    {kindName(k)}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label>{h.dateLabel} *</Label>
              <ThaiDatePicker
                value={form.date}
                onChange={(v) => setForm({ ...form, date: v })}
                clearable={false}
              />
            </div>
            {form.kind === "SPECIAL" && (
              <div className="space-y-2">
                <Label>{h.extraChargeLabel} *</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.extraCharge}
                  onChange={(e) =>
                    setForm({ ...form, extraCharge: e.target.value })
                  }
                />
              </div>
            )}
            <div className="space-y-2 sm:col-span-2">
              <Label>{h.titleLabel} *</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              onClick={save}
              disabled={isPending || !form.date || !form.title}
            >
              {isPending ? <Loader2 className="animate-spin" /> : <Save />}
              {t.common.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
