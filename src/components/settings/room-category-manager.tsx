"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Hotel } from "lucide-react";
import { upsertRoomCategory, deleteRoomCategory } from "@/app/actions/settings";
import type { BillingUnit } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
import { useConfirm } from "@/components/confirm-provider";
import { DataTableFooter } from "@/components/data-table-footer";
import {
  AddButton,
  ChoiceButtons,
  EditPanel,
  ManagerCard,
  RowEditButton,
  SearchBox,
  SwitchGroup,
  SwitchRow,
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

type RoomCategoryRow = {
  id: string;
  name: string;
  billingUnit: BillingUnit;
  sortOrder: number;
  description: string | null;
  active: boolean;
  roomCount: number;
  activeRoomCount: number;
};

const empty = {
  name: "",
  billingUnit: "PER_NIGHT" as BillingUnit,
  sortOrder: "0",
  description: "",
  active: true,
};

export function RoomCategoryManager({ categories }: { categories: RoomCategoryRow[] }) {
  const { t } = useI18n();
  const s = t.settings.rooms;
  const confirm = useConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RoomCategoryRow | null>(null);
  const [form, setForm] = useState(empty);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? categories.filter((c) => c.name.toLowerCase().includes(q)) : categories;
  }, [categories, query]);
  const { paged, ...pagination } = useTablePagination(filtered, 20);
  const { setPage } = pagination;

  const patch = (change: Partial<typeof empty>) => setForm((f) => ({ ...f, ...change }));

  function openNew() {
    setEditing(null);
    setForm(empty);
    setOpen(true);
  }

  function openEdit(c: RoomCategoryRow) {
    setEditing(c);
    setForm({
      name: c.name,
      billingUnit: c.billingUnit,
      sortOrder: String(c.sortOrder),
      description: c.description ?? "",
      active: c.active,
    });
    setOpen(true);
  }

  function save() {
    startTransition(async () => {
      const res = await upsertRoomCategory({
        id: editing?.id,
        name: form.name.trim(),
        billingUnit: form.billingUnit,
        sortOrder: Number(form.sortOrder || 0),
        description: form.description.trim() || null,
        active: form.active,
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

  async function remove(category: RoomCategoryRow) {
    if (!(await confirm({ title: s.confirmDeleteCategory, description: category.name, tone: "danger" }))) return;
    startTransition(async () => {
      const res = await deleteRoomCategory(category.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <ManagerCard
        title={s.tabCategories}
        tools={
          <>
            <SearchBox
              value={query}
              label={s.searchCategory}
              onChange={(v) => {
                setQuery(v);
                setPage(1);
              }}
            />
            <AddButton label={s.addCategory} onClick={openNew} />
          </>
        }
        footer={<DataTableFooter state={pagination} />}
      >
        <Table containerClassName="max-h-[65vh] overflow-y-auto">
          <TableHeader className={stickyHeaderClass}>
            <TableRow className="hover:bg-transparent">
              <TableHead className={headClass}>{s.categoryNameLabel}</TableHead>
              <TableHead className={headClass}>{s.billingUnitLabel}</TableHead>
              <TableHead className={cn(headClass, "text-center")}>{s.colRoomCount}</TableHead>
              <TableHead className={cn(headClass, "text-center")}>{s.colActiveCount}</TableHead>
              <TableHead className={cn(headClass, "text-center")}>{t.common.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={5} className="py-16 text-center text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <Hotel className="h-10 w-10 opacity-40" />
                    {categories.length === 0 ? s.noCategoriesEmpty : s.noCategoryMatches}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              paged.map((c) => {
                const hints = [c.active ? null : t.common.inactive, c.description].filter(Boolean);
                return (
                  <TableRow key={c.id} className={rowClass}>
                    <TableCell className={cn(cellClass, "min-w-[11rem] whitespace-normal")}>
                      <div className="font-medium">{c.name}</div>
                      {hints.length > 0 && <div className="text-xs text-muted-foreground">{hints.join(" · ")}</div>}
                    </TableCell>
                    <TableCell className={cn(cellClass, "whitespace-nowrap")}>
                      {t.labels.billingUnit[c.billingUnit]}
                    </TableCell>
                    <TableCell className={cn(cellClass, "text-center tabular-nums")}>{c.roomCount}</TableCell>
                    <TableCell className={cn(cellClass, "text-center tabular-nums")}>
                      {c.active ? c.activeRoomCount : 0}
                    </TableCell>
                    <TableCell className={cn(cellClass, "text-center")}>
                      <RowEditButton name={c.name} onClick={() => openEdit(c)} />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </ManagerCard>

      <EditPanel
        open={open}
        onOpenChange={setOpen}
        title={editing ? s.editCategory : s.addCategory}
        pending={isPending}
        canSave={!!form.name.trim()}
        onSave={save}
        deleteLabel={s.deleteCategory}
        onDelete={editing ? () => remove(editing) : undefined}
      >
        <div className="space-y-1.5">
          <Label htmlFor="category-name">{s.categoryNameLabel}</Label>
          <Input
            id="category-name"
            required
            value={form.name}
            onChange={(e) => patch({ name: e.target.value })}
            className={fieldClass}
          />
        </div>

        <ChoiceButtons<BillingUnit>
          label={s.billingUnitLabel}
          value={form.billingUnit}
          options={[
            { value: "PER_NIGHT", label: t.labels.billingUnit.PER_NIGHT },
            { value: "PER_VISIT", label: t.labels.billingUnit.PER_VISIT },
          ]}
          onChange={(billingUnit) => patch({ billingUnit })}
        />

        <div className="space-y-1.5">
          <Label htmlFor="category-description">{s.descriptionLabel}</Label>
          <Input
            id="category-description"
            value={form.description}
            placeholder={s.descriptionPlaceholder}
            onChange={(e) => patch({ description: e.target.value })}
            className={fieldClass}
          />
        </div>

        <SwitchGroup>
          <SwitchRow
            title={t.settings.shared.active}
            hint={s.categoryActiveHint}
            checked={form.active}
            onChange={(active) => patch({ active })}
          />
        </SwitchGroup>

        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="category-order">{s.sortOrderLabel}</Label>
          <Input
            id="category-order"
            type="number"
            step={1}
            value={form.sortOrder}
            onChange={(e) => patch({ sortOrder: e.target.value })}
            className={cn(fieldClass, "w-24 text-center")}
          />
        </div>
      </EditPanel>
    </>
  );
}
