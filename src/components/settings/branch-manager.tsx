"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Store } from "lucide-react";
import { upsertBranch } from "@/app/actions/branches";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
import { DataTableFooter } from "@/components/data-table-footer";
import {
  AddButton,
  EditPanel,
  ManagerCard,
  RowEditButton,
  SearchBox,
  StatusPill,
  cellClass,
  fieldClass,
  headClass,
  rowClass,
  stickyHeaderClass,
} from "@/components/settings/manager-parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useTablePagination } from "@/components/ui/table-pagination";

type BranchRow = {
  id: string;
  code: string;
  name: string;
  nameEn: string;
  address: string | null;
  phone: string | null;
  isActive: boolean;
};

const emptyForm = {
  code: "",
  name: "",
  nameEn: "",
  address: "",
  phone: "",
  isActive: true,
};

export function BranchManager({ branches }: { branches: BranchRow[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<BranchRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const patch = (change: Partial<typeof emptyForm>) => setForm((f) => ({ ...f, ...change }));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? branches.filter((b) => [b.code, b.name, b.nameEn].some((x) => x.toLowerCase().includes(q))) : branches;
  }, [branches, query]);
  const { paged, ...pagination } = useTablePagination(filtered, 10);
  const { setPage } = pagination;

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setOpen(true);
  }

  function openEdit(row: BranchRow) {
    setEditing(row);
    setForm({
      code: row.code,
      name: row.name,
      nameEn: row.nameEn,
      address: row.address ?? "",
      phone: row.phone ?? "",
      isActive: row.isActive,
    });
    setOpen(true);
  }

  function save() {
    startTransition(async () => {
      const result = await upsertBranch({ ...form, id: editing?.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      setOpen(false);
      router.refresh();
    });
  }

  const textField = (key: "code" | "name" | "nameEn" | "phone" | "address", label: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`branch-${key}`}>{label}</Label>
      <Input
        id={`branch-${key}`}
        value={form[key]}
        onChange={(e) => patch({ [key]: key === "code" ? e.target.value.toUpperCase() : e.target.value })}
        className={fieldClass}
      />
    </div>
  );

  return (
    <>
      <ManagerCard
        title={t.branch.manageTitle}
        tools={
          <>
            <SearchBox
              value={query}
              label={t.branch.searchPlaceholder}
              onChange={(v) => {
                setQuery(v);
                setPage(1);
              }}
            />
            <AddButton label={t.branch.addBranch} onClick={openCreate} />
          </>
        }
        footer={<DataTableFooter state={pagination} />}
      >
        <Table containerClassName="max-h-[65vh] overflow-y-auto">
          <TableHeader className={stickyHeaderClass}>
            <TableRow className="hover:bg-transparent">
              <TableHead className={headClass}>{t.branch.code}</TableHead>
              <TableHead className={headClass}>{t.branch.nameTh}</TableHead>
              <TableHead className={headClass}>{t.branch.nameEn}</TableHead>
              <TableHead className={headClass}>{t.branch.phone}</TableHead>
              <TableHead className={cn(headClass, "text-center")}>{t.common.status}</TableHead>
              <TableHead className={cn(headClass, "text-center")}>{t.common.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={6} className="py-16 text-center text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <Store className="h-10 w-10 opacity-40" />
                    {t.branch.noMatches}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              paged.map((b) => (
                <TableRow key={b.id} className={rowClass}>
                  <TableCell className={cn(cellClass, "font-medium")}>{b.code}</TableCell>
                  <TableCell className={cellClass}>{b.name}</TableCell>
                  <TableCell className={cellClass}>{b.nameEn}</TableCell>
                  <TableCell className={cn(cellClass, "tabular-nums")}>{b.phone || "-"}</TableCell>
                  <TableCell className={cn(cellClass, "text-center")}>
                    <StatusPill active={b.isActive} />
                  </TableCell>
                  <TableCell className={cn(cellClass, "text-center")}>
                    <RowEditButton name={b.name} onClick={() => openEdit(b)} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </ManagerCard>

      <EditPanel
        open={open}
        onOpenChange={setOpen}
        title={editing ? t.branch.editBranch : t.branch.addBranch}
        pending={isPending}
        canSave={!!form.code.trim() && !!form.name.trim()}
        onSave={save}
      >
        {textField("code", t.branch.code)}
        {textField("name", t.branch.nameTh)}
        {textField("nameEn", t.branch.nameEn)}
        {textField("phone", t.branch.phone)}
        {textField("address", t.branch.address)}
      </EditPanel>
    </>
  );
}
