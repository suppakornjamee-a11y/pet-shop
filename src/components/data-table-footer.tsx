"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { TablePaginationState } from "@/components/ui/table-pagination";

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

/** เลขหน้าแบบมีเลขหน้าปัจจุบันอยู่ตรงกลาง (สูงสุด 5 ปุ่ม) */
function pageNumbers(page: number, totalPages: number): number[] {
  const span = 5;
  let start = Math.max(1, page - Math.floor(span / 2));
  const end = Math.min(totalPages, start + span - 1);
  start = Math.max(1, end - span + 1);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

/** ท้ายตารางแบบการ์ดชมพู: จำนวนต่อหน้า + ปุ่มเปลี่ยนหน้า — ใช้คู่กับ useTablePagination */
export function DataTableFooter({ state }: { state: Omit<TablePaginationState, "paged"> }) {
  const { t, locale } = useI18n();
  const { page, setPage, pageSize, changePageSize, totalPages, total } = state;
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const pagerButton =
    "inline-flex h-8 w-8 items-center justify-center rounded-full text-[#e1307c] transition-colors hover:bg-pink-50 disabled:text-muted-foreground disabled:opacity-50 dark:text-pink-300 dark:hover:bg-pink-500/15";

  return (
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
            aria-label={`${locale === "en" ? "Page" : "หน้า"} ${n}`}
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
  );
}
