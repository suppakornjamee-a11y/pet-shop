"use client";

import { useMemo, useState } from "react";
import { CarFront, ChevronLeft, ChevronRight, Download, Eye, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/components/i18n-provider";
import {
  customerDisplayName,
  customerFullName,
  petTaxiStatus,
  petTaxiStatusPill,
  reminderChipNames,
  slotLabel,
  slotOf,
  usePetTaxiDialogs,
  type PetTaxiCustomerOption,
  type PetTaxiReminderItem,
  type PetTaxiStatus,
} from "@/components/pet-taxi-board";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useTablePagination } from "@/components/ui/table-pagination";

type StatusFilter = "all" | PetTaxiStatus;

const statusDot: Record<PetTaxiStatus, string> = {
  booked: "bg-[#F0357F]",
  undelivered: "bg-red-500",
  delivered: "bg-emerald-500",
};

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

function csvCell(v: string) {
  return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}

/** เลขหน้าแบบมีเลขหน้าปัจจุบันอยู่ตรงกลาง (สูงสุด 5 ปุ่ม) */
function pageNumbers(page: number, totalPages: number): number[] {
  const span = 5;
  let start = Math.max(1, page - Math.floor(span / 2));
  const end = Math.min(totalPages, start + span - 1);
  start = Math.max(1, end - span + 1);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

const timeText = (r: PetTaxiReminderItem) => {
  const slot = slotOf(r.time);
  return slot ? slotLabel(slot) : r.time;
};

/** ตัวกรองสถานะ + ตารางประวัติการจอง Pet Taxi — ดูรายละเอียด/ปรับสถานะ/แก้ไข/ยกเลิกผ่านป๊อปอัปเดียวกับหน้าปฏิทิน
 * ค้นหา กรองสถานะ แบ่งหน้า และส่งออก CSV ทำฝั่ง client จากรายการที่เซิร์ฟเวอร์โหลดมาแล้ว */
export function PetTaxiHistory({
  reminders,
  customers,
  today,
  fileDate,
}: {
  reminders: PetTaxiReminderItem[];
  customers: PetTaxiCustomerOption[];
  today: string;
  fileDate: string;
}) {
  const { t, locale } = useI18n();
  const p = t.petTaxi;
  const en = locale === "en";
  const { allReminders, isDone, openDetail, dialogs } = usePetTaxiDialogs({ reminders, customers, today });

  const L = {
    search: en ? "Search customer, pet or phone number..." : "ค้นหาชื่อลูกค้า, สัตว์เลี้ยง หรือเบอร์โทรศัพท์...",
    exportData: en ? "Export" : "ส่งออกข้อมูล",
    colStatus: en ? "Status" : "สถานะ",
    colActions: en ? "Actions" : "จัดการ",
    page: en ? "Page" : "หน้า",
  };
  const filters: { value: StatusFilter; label: string }[] = [
    { value: "all", label: t.orders.filterAll },
    { value: "booked", label: p.bookedStatus },
    { value: "undelivered", label: p.undeliveredStatus },
    { value: "delivered", label: p.deliveredStatus },
  ];

  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");

  // แก้ไขแล้วย้ายวันออกนอกช่วงที่ดูอยู่ รายการนั้นไม่ต้องค้างในตาราง
  const inRange = useMemo(() => {
    const ids = new Set(reminders.map((r) => r.id));
    return allReminders.filter((r) => ids.has(r.id));
  }, [allReminders, reminders]);

  const customerOf = (r: PetTaxiReminderItem) =>
    customerDisplayName(customerFullName(r.customerName, r.customerNickname), !en);
  const petNamesOf = (r: PetTaxiReminderItem) =>
    r.petName || (r.pets && r.pets.length > 0) ? reminderChipNames(r) : ["-"];
  const petsOf = (r: PetTaxiReminderItem) => petNamesOf(r).join(", ");
  const statusLabel: Record<PetTaxiStatus, string> = {
    booked: p.bookedStatus,
    undelivered: p.undeliveredStatus,
    delivered: p.deliveredStatus,
  };
  const statusOf = (r: PetTaxiReminderItem) => petTaxiStatus(isDone(r), r.date, today);

  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const filtered = inRange.filter((r) => {
    if (status !== "all" && statusOf(r) !== status) return false;
    if (!q) return true;
    if (`${customerOf(r)} ${petsOf(r)} ${r.pickupLocation ?? ""}`.toLowerCase().includes(q)) return true;
    return digits.length > 0 && (r.phone ?? "").replace(/\D/g, "").includes(digits);
  });

  const { paged, page, setPage, pageSize, changePageSize, totalPages, total } = useTablePagination(filtered, 10);
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const dateText = (r: PetTaxiReminderItem) => formatDate(`${r.date}T00:00:00+07:00`, locale);

  function exportCsv() {
    const lines = [
      [p.rideDate, p.time, p.customerName, p.phone, p.legacyPet, p.pickupShort, p.note, p.recordedBy, L.colStatus],
      ...filtered.map((r) => [
        dateText(r),
        timeText(r),
        customerFullName(r.customerName, r.customerNickname),
        r.phone ?? "",
        petsOf(r),
        r.pickupLocation ?? "",
        r.note ?? "",
        r.createdByName ?? "",
        statusLabel[statusOf(r)],
      ]),
    ].map((cols) => cols.map(csvCell).join(","));
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pet-taxi-history-${fileDate}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const cell = "px-4 py-2.5 @max-[60rem]:px-2.5";
  const head = cn(
    "h-11 bg-[#fff3f7] px-4 text-sm font-semibold text-foreground first:rounded-l-2xl last:rounded-r-2xl @max-[60rem]:px-2.5 dark:bg-muted/50"
  );
  const pagerButton =
    "inline-flex h-8 w-8 items-center justify-center rounded-full text-[#e1307c] transition-colors hover:bg-pink-50 disabled:text-muted-foreground disabled:opacity-50 dark:text-pink-300 dark:hover:bg-pink-500/15";

  return (
    <>
      {/* ตัวกรองสถานะ */}
      <div className="mb-6 flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={status === f.value}
            onClick={() => {
              setStatus(f.value);
              setPage(1);
            }}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors",
              status === f.value
                ? "border-transparent bg-gradient-to-r from-[#f05294] to-[#e1307c] font-semibold text-white shadow-sm"
                : "border-pink-100/90 bg-white font-medium text-foreground/75 hover:bg-pink-50 hover:text-[#e1307c] dark:border-border dark:bg-card dark:hover:bg-pink-500/15 dark:hover:text-pink-300"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="relative overflow-hidden rounded-3xl border border-pink-100/90 bg-white shadow-[0_4px_20px_rgba(236,72,153,0.06)] dark:border-border dark:bg-card">
        {/* หัวการ์ดตาราง + ช่องค้นหา + ปุ่มส่งออกข้อมูล */}
        <div className="flex flex-col gap-3 border-b border-pink-200/60 bg-gradient-to-r from-[#ffd6e7] via-[#ffe3ef] to-[#ffedf5] px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between dark:border-border dark:from-pink-500/20 dark:via-pink-500/15 dark:to-pink-500/10">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-foreground">{t.nav.ordersPetTaxi}</h1>
          </div>
          <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-center lg:w-auto lg:shrink-0">
            <div className="relative flex-1 lg:w-[320px] xl:w-[380px]">
              <Search className="absolute top-1/2 left-4 h-4.5 w-4.5 -translate-y-1/2 text-muted-foreground/70" />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                aria-label={L.search}
                className="h-10 rounded-full border-pink-200/80 bg-white pr-4 pl-11 shadow-none dark:border-border dark:bg-background"
              />
            </div>
            <button
              type="button"
              onClick={exportCsv}
              disabled={filtered.length === 0}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#f05294] to-[#e1307c] px-5 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(225,48,124,0.25)] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Download className="h-4 w-4" aria-hidden />
              {L.exportData}
            </button>
          </div>
        </div>

        <div className="@container px-3 pt-4 sm:px-4">
          <Table containerClassName="max-h-[65vh] overflow-y-auto">
            <TableHeader className="sticky top-0 z-10 bg-white dark:bg-card [&_tr]:border-b-0">
              <TableRow className="hover:bg-transparent">
                <TableHead className={head}>{p.rideDate}</TableHead>
                <TableHead className={head}>{p.customerName}</TableHead>
                <TableHead className={head}>{p.legacyPet}</TableHead>
                <TableHead className={head}>{p.pickupShort}</TableHead>
                <TableHead className={cn(head, "text-center")}>{L.colStatus}</TableHead>
                <TableHead className={cn(head, "text-center")}>{L.colActions}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={6} className="py-16 text-center text-muted-foreground">
                    <div className="flex flex-col items-center gap-2">
                      <CarFront className="h-10 w-10 opacity-40" />
                      {p.historyEmpty}
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                paged.map((r) => {
                  const rowStatus = statusOf(r);
                  return (
                    <TableRow key={r.id} className="border-pink-100/60 hover:bg-pink-50/30 dark:border-border dark:hover:bg-muted/30">
                      <TableCell className={cn(cell, "whitespace-nowrap tabular-nums")}>
                        <div className="font-medium">{dateText(r)}</div>
                        <div className="text-xs text-muted-foreground">{timeText(r)}</div>
                      </TableCell>
                      <TableCell className={cell}>
                        <div className="font-medium">{customerOf(r)}</div>
                        {r.phone && <div className="text-xs text-muted-foreground tabular-nums">{r.phone}</div>}
                      </TableCell>
                      {/* หลายตัวขึ้นบรรทัดละชื่อ ชื่อจะได้ไม่ถูกตัดกลางคำ */}
                      <TableCell className={cn(cell, "whitespace-nowrap")}>
                        {petNamesOf(r).map((n, i) => (
                          <div key={i}>{n}</div>
                        ))}
                      </TableCell>
                      <TableCell className={cn(cell, "min-w-[8rem] whitespace-normal")}>
                        <span className="line-clamp-2" title={r.pickupLocation ?? undefined}>
                          {r.pickupLocation?.trim() || "-"}
                        </span>
                      </TableCell>
                      <TableCell className={cn(cell, "text-center")}>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium",
                            petTaxiStatusPill[rowStatus]
                          )}
                        >
                          <span aria-hidden className={cn("h-2 w-2 rounded-full", statusDot[rowStatus])} />
                          {statusLabel[rowStatus]}
                        </span>
                      </TableCell>
                      <TableCell className={cn(cell, "text-center")}>
                        <button
                          type="button"
                          onClick={() => openDetail(r.id)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-pink-200 bg-pink-50/60 px-3 py-1 text-xs font-medium text-[#e1307c] transition-colors hover:bg-pink-100 dark:border-pink-500/30 dark:bg-pink-500/10 dark:text-pink-300 dark:hover:bg-pink-500/20"
                        >
                          <Eye className="h-3.5 w-3.5 @max-[56rem]:h-4 @max-[56rem]:w-4" aria-hidden />
                          <span className="@max-[56rem]:sr-only">{t.dashboard.viewDetails}</span>
                        </button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* แบ่งหน้า */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-sm sm:px-6">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">{t.common.rowsPerPage}</span>
            <Select
              value={String(pageSize)}
              onValueChange={(v) => changePageSize(Number(v ?? pageSize))}
              items={Object.fromEntries(PAGE_SIZE_OPTIONS.map((n) => [String(n), String(n)]))}
            >
              <SelectTrigger className="h-8! w-[72px] rounded-full border-pink-100 bg-white pl-3.5 dark:border-border dark:bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZE_OPTIONS.map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="mr-2 text-muted-foreground tabular-nums">{t.common.pageRange(from, to, total)}</span>
            <button
              type="button"
              aria-label={t.common.previousPage}
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className={pagerButton}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {pageNumbers(page, totalPages).map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`${L.page} ${n}`}
                aria-current={n === page ? "page" : undefined}
                onClick={() => setPage(n)}
                className={cn(
                  "inline-flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-sm tabular-nums transition-colors",
                  n === page
                    ? "bg-gradient-to-r from-[#f05294] to-[#e1307c] font-semibold text-white shadow-sm"
                    : "text-foreground/75 hover:bg-pink-50 dark:hover:bg-pink-500/15"
                )}
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              aria-label={t.common.nextPage}
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
              className={pagerButton}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {dialogs}
    </>
  );
}
