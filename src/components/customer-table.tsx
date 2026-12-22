"use client";

import { useState, useTransition, useEffect } from "react";
import Link from "next/link";
import {
  Search,
  Users,
  Loader2,
  Eye,
  ChevronLeft,
  ChevronRight,
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  Filter,
  PawPrint as PawPrintIcon,
} from "lucide-react";
import { listCustomers, type CustomerFilter } from "@/app/actions/customers";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
import { SpeciesIcon } from "@/components/species-icon";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useTableSort, type SortDirection } from "@/components/ui/sortable-table";
import { useTablePagination } from "@/components/ui/table-pagination";

type Pet = { id: string; name: string; species: "DOG" | "CAT" | "SMALL_PET" };
export type CustomerRow = {
  id: string;
  name: string;
  nickname: string | null;
  phone: string;
  createdAt: string;
  createdVia: "STAFF" | "LIFF";
  lineLinked: boolean;
  pets: Pet[];
  visitCount: number;
  lastVisitAt: string | null;
};

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

type SortState = {
  key: string | null;
  direction: SortDirection;
  toggle: (key: string) => void;
};

/** หัวคอลัมน์กดเรียงได้ แบบหน้าประวัติลูกค้า — ลูกศรขึ้น/ลงสีชมพูตามแบบ */
function PinkSortableHead({
  sortKey,
  sort,
  className,
  children,
}: {
  sortKey: string;
  sort: SortState;
  className?: string;
  children: React.ReactNode;
}) {
  const active = sort.key === sortKey;
  const Icon = !active ? ChevronsUpDown : sort.direction === "asc" ? ArrowUp : ArrowDown;

  return (
    <TableHead
      className={cn(
        "h-11 px-4 text-left text-sm font-semibold text-foreground first:rounded-l-2xl last:rounded-r-2xl",
        className
      )}
    >
      <button
        type="button"
        onClick={() => sort.toggle(sortKey)}
        className="inline-flex items-center justify-center gap-1 transition-colors hover:text-primary"
      >
        {children}
        <Icon className={cn("h-3.5 w-3.5 text-primary", active ? "opacity-100" : "opacity-70")} />
      </button>
    </TableHead>
  );
}

/** ตัวกรองแบบ pill สีขาว ไอคอนชมพู ตามแบบ */
const pillTriggerClass =
  "h-10! w-full gap-2 rounded-full border-pink-200/80 bg-white pr-4 pl-4 text-sm shadow-none hover:bg-pink-50/40 dark:border-border dark:bg-background dark:hover:bg-muted/40 sm:w-44 [&_svg]:text-primary";

/** เลขหน้าแบบมีเลขหน้าปัจจุบันอยู่ตรงกลาง (สูงสุด 5 ปุ่ม) — แบบเดียวกับหน้าประวัติการจอง */
function pageNumbers(page: number, totalPages: number): number[] {
  const span = 5;
  let start = Math.max(1, page - Math.floor(span / 2));
  const end = Math.min(totalPages, start + span - 1);
  start = Math.max(1, end - span + 1);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

export function CustomerTable({
  initial,
  title,
  subtitle,
}: {
  initial: CustomerRow[];
  title: string;
  subtitle: string;
}) {
  const { t, locale } = useI18n();
  const [query, setQuery] = useState("");
  const [createdVia, setCreatedVia] = useState<NonNullable<CustomerFilter["createdVia"]>>("ALL");
  const [species, setSpecies] = useState<NonNullable<CustomerFilter["species"]>>("ALL");
  const [rows, setRows] = useState<CustomerRow[]>(initial);
  const [isPending, startTransition] = useTransition();

  const sort = useTableSort<CustomerRow>(rows, {
    name: (c) => c.name,
    pets: (c) => c.pets.map((p) => p.name).join(", "),
    phone: (c) => c.phone,
    visitCount: (c) => c.visitCount,
    lastVisitAt: (c) => c.lastVisitAt,
  });
  const pagination = useTablePagination(sort.sorted);
  const { page, setPage, pageSize, changePageSize, totalPages, total } = pagination;
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      startTransition(async () => {
        const res = await listCustomers({ query, createdVia, species });
        setRows(res as CustomerRow[]);
      });
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [query, createdVia, species]);

  return (
    <>
      {/* หัวการ์ดตาราง + ช่องค้นหา + ตัวกรอง — สไตล์เดียวกับหน้าประวัติการจองอาบน้ำ/โรงแรม */}
      <div className="flex flex-col gap-3 border-b border-pink-200/60 bg-gradient-to-r from-[#ffd6e7] via-[#ffe3ef] to-[#ffedf5] px-5 py-4 sm:px-6 dark:border-border dark:from-pink-500/20 dark:via-pink-500/15 dark:to-pink-500/10 xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-foreground">{title}</h1>
          <p className="text-sm text-foreground/70">{subtitle}</p>
        </div>

        <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-center xl:w-auto xl:shrink-0">
          <div className="relative flex-1 xl:w-[300px] 2xl:w-[360px]">
            <Search className="absolute top-1/2 left-4 h-4.5 w-4.5 -translate-y-1/2 text-muted-foreground/70" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.customers.searchPlaceholder}
              aria-label={t.customers.searchPlaceholder}
              className="h-10 rounded-full border-pink-200/80 bg-white pr-4 pl-11 shadow-none dark:border-border dark:bg-background"
            />
          </div>
          <Select
            value={createdVia}
            onValueChange={(v) => setCreatedVia(v as typeof createdVia)}
            items={[
              { value: "ALL", label: t.customers.filterChannelAll },
              { value: "STAFF", label: t.customers.filterChannelStaff },
              { value: "LIFF", label: t.customers.filterChannelLiff },
            ]}
          >
            <SelectTrigger className={pillTriggerClass} aria-label={t.customers.filterChannelAll}>
              <Filter className="h-4 w-4 shrink-0 text-primary" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t.customers.filterChannelAll}</SelectItem>
              <SelectItem value="STAFF">{t.customers.filterChannelStaff}</SelectItem>
              <SelectItem value="LIFF">{t.customers.filterChannelLiff}</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={species}
            onValueChange={(v) => setSpecies(v as typeof species)}
            items={[
              { value: "ALL", label: t.customers.filterSpeciesAll },
              { value: "DOG", label: t.labels.species.DOG },
              { value: "CAT", label: t.labels.species.CAT },
              { value: "SMALL_PET", label: t.labels.species.SMALL_PET },
            ]}
          >
            <SelectTrigger className={pillTriggerClass} aria-label={t.customers.filterSpeciesAll}>
              <PawPrintIcon className="h-4 w-4 shrink-0 text-primary" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t.customers.filterSpeciesAll}</SelectItem>
              <SelectItem value="DOG">{t.labels.species.DOG}</SelectItem>
              <SelectItem value="CAT">{t.labels.species.CAT}</SelectItem>
              <SelectItem value="SMALL_PET">{t.labels.species.SMALL_PET}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="overflow-x-auto px-3 pt-4 sm:px-4">
        <Table>
          <TableHeader className="[&_tr]:border-b-0">
            <TableRow className="bg-[#fff3f7] hover:bg-[#fff3f7] dark:bg-muted/50 dark:hover:bg-muted/50">
              <PinkSortableHead sortKey="name" sort={sort}>
                {t.customers.columnCustomer}
              </PinkSortableHead>
              <PinkSortableHead sortKey="pets" sort={sort}>
                {t.customers.columnPets}
              </PinkSortableHead>
              <PinkSortableHead sortKey="phone" sort={sort}>
                {t.customers.columnPhone}
              </PinkSortableHead>
              <PinkSortableHead sortKey="visitCount" sort={sort} className="text-center">
                {t.customers.columnVisitCount}
              </PinkSortableHead>
              <PinkSortableHead sortKey="lastVisitAt" sort={sort} className="text-center">
                {t.customers.columnLastVisit}
              </PinkSortableHead>
              <TableHead className="h-11 rounded-r-2xl px-4 text-center text-sm font-semibold text-foreground">
                {t.customers.columnDetail}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={6} className="py-16 text-center text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    {isPending ? (
                      <Loader2 className="h-8 w-8 animate-spin opacity-40" />
                    ) : (
                      <Users className="h-10 w-10 opacity-40" />
                    )}
                    {isPending ? t.customers.searching : t.customers.notFound}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              pagination.paged.map((c) => (
                <TableRow key={c.id} className="border-pink-100/60 hover:bg-pink-50/30 dark:border-border dark:hover:bg-muted/30">
                  <TableCell className="px-4 py-2.5">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pink-50 text-xs font-semibold text-primary ring-1 ring-pink-100 dark:bg-primary/15 dark:ring-primary/25"
                      >
                        {c.name.trim().charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium">{c.name}</div>
                        {c.nickname && (
                          <div className="text-xs text-muted-foreground">{c.nickname}</div>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-2.5">
                    {c.pets.length === 0 ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {c.pets.map((p) => (
                          <span
                            key={p.id}
                            className="inline-flex items-center gap-1.5 rounded-full bg-pink-50/90 px-3 py-1 text-sm dark:bg-muted/60"
                          >
                            <SpeciesIcon species={p.species} className="h-3.5 w-3.5" />
                            {p.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 tabular-nums">{c.phone}</TableCell>
                  <TableCell className="px-4 py-2.5 text-center tabular-nums">
                    {c.visitCount}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 text-center text-muted-foreground">
                    {c.lastVisitAt ? formatDate(c.lastVisitAt, locale) : "-"}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 text-center">
                    <Link
                      href={`/customers/${c.id}`}
                      aria-label={t.customers.viewDetail}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-pink-200 bg-pink-50/60 px-3 py-1 text-xs font-medium text-[#e1307c] transition-colors hover:bg-pink-100 dark:border-pink-500/30 dark:bg-pink-500/10 dark:text-pink-300 dark:hover:bg-pink-500/20"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden />
                      {t.customers.viewDetail}
                    </Link>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* แบ่งหน้า — แบบเดียวกับหน้าประวัติการจอง */}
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#e1307c] transition-colors hover:bg-pink-50 disabled:text-muted-foreground disabled:opacity-50 dark:text-pink-300 dark:hover:bg-pink-500/15"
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#e1307c] transition-colors hover:bg-pink-50 disabled:text-muted-foreground disabled:opacity-50 dark:text-pink-300 dark:hover:bg-pink-500/15"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </>
  );
}
