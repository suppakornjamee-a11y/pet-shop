"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Bath,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  ReceiptText,
  Search,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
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
import type { StatusTone } from "@/components/boarding-status-table";
import { BranchBadge } from "@/components/branch-badge";

export type ServiceHistoryItem = { name: string; kind: "SERVICE" | "PRODUCT" };

export type ServiceHistoryRow = {
  id: string;
  code: string;
  branchLabel?: string;
  customerName: string | null;
  customerPhone: string | null;
  petName: string | null;
  services: ServiceHistoryItem[];
  appointment: string;
  created: string;
  statusLabel: string;
  statusTone: StatusTone;
  total: number;
  totalLabel: string;
};

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

const toneClass: Record<StatusTone, { pill: string; dot: string }> = {
  green: { pill: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", dot: "bg-emerald-500" },
  amber: { pill: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300", dot: "bg-amber-500" },
  blue: { pill: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300", dot: "bg-sky-500" },
  purple: { pill: "bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300", dot: "bg-violet-500" },
  teal: { pill: "bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300", dot: "bg-teal-500" },
  fuchsia: { pill: "bg-fuchsia-50 text-fuchsia-700 dark:bg-fuchsia-950 dark:text-fuchsia-300", dot: "bg-fuchsia-500" },
  orange: { pill: "bg-orange-50 text-orange-700 dark:bg-orange-950 dark:text-orange-300", dot: "bg-orange-500" },
  sky: { pill: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300", dot: "bg-blue-500" },
  slate: { pill: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300", dot: "bg-slate-400" },
};

const servicePill =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium";

function csvCell(v: string | number) {
  const s = String(v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/** เลขหน้าแบบมีเลขหน้าปัจจุบันอยู่ตรงกลาง (สูงสุด 5 ปุ่ม) */
function pageNumbers(page: number, totalPages: number): number[] {
  const span = 5;
  let start = Math.max(1, page - Math.floor(span / 2));
  const end = Math.min(totalPages, start + span - 1);
  start = Math.max(1, end - span + 1);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

/** ตารางประวัติการจองอาบน้ำ (/orders/bath) และประวัติการจองบริการ (/orders/other)
 * — โครงเดียวกับตารางสถานะการจองโรงแรม ค้นหา/ส่งออก CSV/แบ่งหน้า ฝั่ง client จากรายการที่เซิร์ฟเวอร์โหลดมาแล้ว */
export function ServiceHistoryTable({
  rows,
  kind,
  fileDate,
  title,
  subtitle,
}: {
  rows: ServiceHistoryRow[];
  kind: "BATH" | "OTHER";
  fileDate: string;
  title: string;
  subtitle: string;
}) {
  const { t, locale } = useI18n();
  const en = locale === "en";
  const L = {
    search: en
      ? "Search customer name, booking no. or phone number..."
      : "ค้นหาชื่อลูกค้า, เลขที่จอง หรือเบอร์โทรศัพท์...",
    exportData: en ? "Export" : "ส่งออกข้อมูล",
    colCode: en ? "Booking No." : "เลขที่จอง",
    colCustomer: en ? "Customer" : "ชื่อลูกค้า",
    colService: en ? "Service" : "บริการ",
    catBath: en ? "Bath service" : "บริการอาบน้ำ",
    catOther: en ? "Other services" : "บริการอื่นๆ",
    colAppointment: t.orders.serviceDateLabel,
    colCreated: t.orders.createdDateLabel,
    colStatus: en ? "Status" : "สถานะ",
    colTotal: en ? "Total" : "ยอดรวม",
    colActions: en ? "Actions" : "จัดการ",
    page: en ? "Page" : "หน้า",
  };

  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    const digits = q.replace(/\D/g, "");
    return rows.filter((r) => {
      const hay = [r.code, r.customerName ?? "", r.petName ?? "", ...r.services.map((s) => s.name)]
        .join(" ")
        .toLowerCase();
      if (hay.includes(q)) return true;
      const phone = (r.customerPhone ?? "").replace(/\D/g, "");
      return digits.length > 0 && phone.includes(digits);
    });
  }, [rows, query]);

  const pagination = useTablePagination(filtered, 10);
  const { page, setPage, pageSize, changePageSize, totalPages, total } = pagination;
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  function serviceText(r: ServiceHistoryRow) {
    return r.services.map((s) => s.name).join(", ") || "-";
  }

  function exportCsv() {
    const header = [
      L.colCode,
      L.colCustomer,
      en ? "Pet" : "สัตว์เลี้ยง",
      L.colService,
      L.colAppointment,
      L.colCreated,
      L.colStatus,
      L.colTotal,
    ];
    const lines = [
      header,
      ...filtered.map((r) => [
        r.code,
        r.customerName ?? "",
        r.petName ?? "",
        serviceText(r),
        r.appointment,
        r.created,
        r.statusLabel,
        r.total,
      ]),
    ].map((cols) => cols.map(csvCell).join(","));
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${kind === "BATH" ? "bath" : "service"}-booking-history-${fileDate}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const headClass =
    "h-11 bg-[#fff3f7] px-4 @max-[73rem]:px-2.5 @max-[46rem]:px-2 text-sm font-semibold text-foreground first:rounded-l-2xl last:rounded-r-2xl dark:bg-muted/50";

  return (
    <>
      {/* หัวการ์ดตาราง + ช่องค้นหา + ปุ่มส่งออกข้อมูล */}
      <div className="flex flex-col gap-3 border-b border-pink-200/60 bg-gradient-to-r from-[#ffd6e7] via-[#ffe3ef] to-[#ffedf5] dark:border-border dark:from-pink-500/20 dark:via-pink-500/15 dark:to-pink-500/10 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-foreground">{title}</h1>
          <p className="text-sm text-foreground/70">{subtitle}</p>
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
        {/* เลื่อนข้อมูลในกรอบตาราง หัวคอลัมน์ล็อกค้างไว้ด้านบน */}
        <Table containerClassName="max-h-[65vh] overflow-y-auto">
          <TableHeader className="sticky top-0 z-10 bg-white dark:bg-card [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className={headClass}>{L.colCode}</TableHead>
              <TableHead className={headClass}>{L.colCustomer}</TableHead>
              {/* วัดจากความกว้างตาราง ไม่ใช่ขนาดจอ: ถ้าไม่พอ ซ่อนคอลัมน์บริการ (ทุกแถวเป็นคำเดียวกัน) ให้ยอดรวมกับปุ่มดูรายละเอียดไม่ล้น */}
              <TableHead className={cn(headClass, "@max-[73rem]:hidden")}>{L.colService}</TableHead>
              <TableHead className={cn(headClass, "text-center")}>{L.colAppointment}</TableHead>
              <TableHead className={cn(headClass, "text-center @min-[40rem]:@max-[50rem]:hidden")}>{L.colCreated}</TableHead>
              <TableHead className={cn(headClass, "text-center")}>{L.colStatus}</TableHead>
              <TableHead className={cn(headClass, "text-right")}>{L.colTotal}</TableHead>
              <TableHead className={cn(headClass, "text-center")}>{L.colActions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={8} className="py-16 text-center text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <ReceiptText className="h-10 w-10 opacity-40" />
                    {t.orders.empty}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              pagination.paged.map((r) => {
                const tone = toneClass[r.statusTone];
                return (
                  <TableRow key={r.id} className="border-pink-100/60 hover:bg-pink-50/30 dark:border-border dark:hover:bg-muted/30">
                    <TableCell className="px-4 py-2.5 @max-[73rem]:px-2.5 @max-[46rem]:px-2 font-medium tabular-nums">
                      <Link href={`/orders/${r.id}`} className="hover:text-primary">
                        <span className="inline-flex items-center gap-1.5">
                          {r.code}
                          {r.branchLabel ? <BranchBadge label={r.branchLabel} /> : null}
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 @max-[73rem]:px-2.5 @max-[46rem]:px-2">
                      <div className="min-w-0">
                        <div className="font-medium">
                          {r.customerName ? t.orders.customerLine(r.customerName) : "—"}
                        </div>
                        {r.petName && (
                          <div className="truncate text-xs text-muted-foreground">
                            {t.orders.petLine(r.petName)}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 @max-[73rem]:hidden">
                      {/* แสดงชิปเดียวตามประเภทรายการ ไม่แตกเป็นรายการบริการย่อยทุกตัว */}
                      <span
                        className={cn(
                          servicePill,
                          kind === "OTHER"
                            ? "bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300"
                            : "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300"
                        )}
                      >
                        {kind === "OTHER" ? (
                          <Sparkles className="h-3.5 w-3.5 text-violet-500" aria-hidden />
                        ) : (
                          <Bath className="h-3.5 w-3.5 text-sky-500" aria-hidden />
                        )}
                        {kind === "OTHER" ? L.catOther : L.catBath}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 @max-[73rem]:px-2.5 @max-[46rem]:px-2 text-center whitespace-nowrap tabular-nums @max-[73rem]:min-w-[6.5rem] @max-[73rem]:whitespace-normal">{r.appointment}</TableCell>
                    <TableCell className="px-4 py-2.5 @max-[73rem]:px-2.5 @max-[46rem]:px-2 text-center whitespace-nowrap tabular-nums @max-[73rem]:min-w-[6.5rem] @max-[73rem]:whitespace-normal @min-[40rem]:@max-[50rem]:hidden">{r.created}</TableCell>
                    <TableCell className="px-4 py-2.5 @max-[73rem]:px-2.5 @max-[46rem]:px-2 text-center">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium",
                          tone.pill
                        )}
                      >
                        <span aria-hidden className={cn("h-2 w-2 rounded-full", tone.dot)} />
                        {r.statusLabel}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 @max-[73rem]:px-2.5 @max-[46rem]:px-2 text-right font-bold tabular-nums">
                      {r.totalLabel}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 @max-[73rem]:px-2.5 @max-[46rem]:px-2 text-center">
                      <Link
                        href={`/orders/${r.id}`}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-pink-200 bg-pink-50/60 px-3 py-1 text-xs font-medium text-[#e1307c] transition-colors hover:bg-pink-100 dark:border-pink-500/30 dark:bg-pink-500/10 dark:text-pink-300 dark:hover:bg-pink-500/20"
                      >
                        <Eye className="h-3.5 w-3.5 @max-[56rem]:h-4 @max-[56rem]:w-4" aria-hidden />
                        <span className="@max-[56rem]:sr-only">{t.dashboard.viewDetails}</span>
                      </Link>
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
            items={Object.fromEntries(
              Array.from(new Set<number>([...PAGE_SIZE_OPTIONS, pageSize]))
                .sort((a, b) => a - b)
                .map((n) => [String(n), String(n)])
            )}
          >
            <SelectTrigger className="h-8! w-[72px] rounded-full border-pink-100 bg-white pl-3.5 dark:border-border dark:bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from(new Set<number>([...PAGE_SIZE_OPTIONS, pageSize]))
                .sort((a, b) => a - b)
                .map((n) => (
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#e1307c] transition-colors hover:bg-pink-50 disabled:text-muted-foreground dark:text-pink-300 dark:hover:bg-pink-500/15 disabled:opacity-50"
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#e1307c] transition-colors hover:bg-pink-50 disabled:text-muted-foreground dark:text-pink-300 dark:hover:bg-pink-500/15 disabled:opacity-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </>
  );
}
