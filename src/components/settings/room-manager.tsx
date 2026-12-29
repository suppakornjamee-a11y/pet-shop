"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Hotel } from "lucide-react";
import { upsertRoom, deleteRoom } from "@/app/actions/settings";
import type { RoomSize, BillingUnit } from "@/generated/prisma/enums";
import { formatBaht } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
import { useConfirm } from "@/components/confirm-provider";
import { DataTableFooter } from "@/components/data-table-footer";
import {
  AddButton,
  ChoiceButtons,
  EditPanel,
  FilterPills,
  ManagerCard,
  RowEditButton,
  SearchBox,
  StatusPill,
  StatusSelect,
  SwitchGroup,
  SwitchRow,
  ToggleButtons,
  cellClass,
  fieldClass,
  headClass,
  rowClass,
  stickyHeaderClass,
  type StatusFilter,
} from "@/components/settings/manager-parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useTablePagination } from "@/components/ui/table-pagination";

type Category = {
  id: string;
  name: string;
  billingUnit: BillingUnit;
  active: boolean;
};

type Room = {
  id: string;
  categoryId: string;
  name: string;
  sortOrder: number;
  size: RoomSize | null;
  hasAir: boolean;
  hasFan: boolean;
  hasCctv: boolean;
  cctvModel: string | null;
  cctvSerial: string | null;
  pricePerNight: number;
  equipment: string | null;
  active: boolean;
};

type FormState = {
  categoryId: string;
  name: string;
  sortOrder: string;
  size: RoomSize | "none";
  hasAir: boolean;
  hasFan: boolean;
  hasCctv: boolean;
  cctvModel: string;
  cctvSerial: string;
  pricePerNight: string;
  equipment: string;
  active: boolean;
};

const emptyForm = (categoryId: string): FormState => ({
  categoryId,
  name: "",
  sortOrder: "0",
  size: "none",
  hasAir: false,
  hasFan: false,
  hasCctv: false,
  cctvModel: "",
  cctvSerial: "",
  pricePerNight: "",
  equipment: "",
  active: true,
});

/** แท็กคั่นด้วยจุลภาค (ขึ้นบรรทัดใหม่ก็นับเป็นตัวคั่น) */
const splitTags = (value: string | null) =>
  (value ?? "")
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);

export function RoomManager({ categories, rooms }: { categories: Category[]; rooms: Room[] }) {
  const { t } = useI18n();
  const s = t.settings.rooms;
  const confirm = useConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [categoryId, setCategoryId] = useState("all");
  // ห้องเก่าที่ปิดไว้มีเยอะกว่าห้องที่ใช้จริงหลายเท่า — เปิดหน้ามาให้เห็นเฉพาะห้องที่ลูกค้าจองได้
  const [status, setStatus] = useState<StatusFilter>("active");
  const [query, setQuery] = useState("");

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Room | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm(""));

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  // จองได้จริงต้องเปิดทั้งตัวห้องและหมวดของห้อง (เงื่อนไขเดียวกับหน้าจองที่พัก)
  const rows = useMemo(
    () => rooms.map((r) => ({ ...r, bookable: r.active && (categoryById.get(r.categoryId)?.active ?? false) })),
    [rooms, categoryById]
  );
  const inStatus = useMemo(
    () => rows.filter((r) => status === "all" || r.bookable === (status === "active")),
    [rows, status]
  );
  const pills = [
    { key: "all", label: t.orders.filterAll, count: inStatus.length },
    ...categories
      .map((c) => ({ key: c.id, label: c.name, count: inStatus.filter((r) => r.categoryId === c.id).length }))
      .filter((x) => x.count > 0),
  ];
  // เปลี่ยนสถานะแล้วหมวดที่เลือกค้างไว้อาจไม่มีห้องเหลือ — ถอยกลับไป "ทั้งหมด" แทนตารางว่าง
  const activeCategory = pills.some((x) => x.key === categoryId) ? categoryId : "all";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inStatus.filter(
      (r) => (activeCategory === "all" || r.categoryId === activeCategory) && (!q || r.name.toLowerCase().includes(q))
    );
  }, [inStatus, activeCategory, query]);

  const { paged, ...pagination } = useTablePagination(filtered, 10);
  const { setPage } = pagination;

  const patch = (change: Partial<FormState>) => setForm((f) => ({ ...f, ...change }));
  const formCategory = categoryById.get(form.categoryId);

  function openNew() {
    setEditing(null);
    const fallback = categories.find((c) => c.active) ?? categories[0];
    setForm(emptyForm(activeCategory === "all" ? (fallback?.id ?? "") : activeCategory));
    setOpen(true);
  }

  function openEdit(r: Room) {
    setEditing(r);
    setForm({
      categoryId: r.categoryId,
      name: r.name,
      sortOrder: String(r.sortOrder),
      size: r.size ?? "none",
      hasAir: r.hasAir,
      hasFan: r.hasFan,
      hasCctv: r.hasCctv,
      cctvModel: r.cctvModel ?? "",
      cctvSerial: r.cctvSerial ?? "",
      pricePerNight: String(r.pricePerNight),
      equipment: splitTags(r.equipment).join(", "),
      active: r.active,
    });
    setOpen(true);
  }

  function save() {
    startTransition(async () => {
      const res = await upsertRoom({
        id: editing?.id,
        categoryId: form.categoryId,
        name: form.name.trim(),
        sortOrder: Number(form.sortOrder || 0),
        size: form.size === "none" ? null : form.size,
        hasAir: form.hasAir,
        hasFan: form.hasFan,
        hasCctv: form.hasCctv,
        cctvModel: form.cctvModel || undefined,
        cctvSerial: form.cctvSerial || undefined,
        pricePerNight: Number(form.pricePerNight || 0),
        equipment: splitTags(form.equipment).join(",") || null,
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

  async function remove(room: Room) {
    if (!(await confirm({ title: s.confirmDelete, description: room.name, tone: "danger" }))) return;
    startTransition(async () => {
      const res = await deleteRoom(room.id);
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
      <FilterPills
        items={pills}
        value={activeCategory}
        onChange={(key) => {
          setCategoryId(key);
          setPage(1);
        }}
      />

      <ManagerCard
        title={s.listTitle}
        tools={
          <>
            <SearchBox
              value={query}
              label={s.searchPlaceholder}
              onChange={(v) => {
                setQuery(v);
                setPage(1);
              }}
            />
            <StatusSelect
              value={status}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            />
            {categories.length > 0 && <AddButton label={s.addRoom} onClick={openNew} />}
          </>
        }
        footer={<DataTableFooter state={pagination} />}
      >
        <Table containerClassName="max-h-[65vh] overflow-y-auto">
          <TableHeader className={stickyHeaderClass}>
            <TableRow className="hover:bg-transparent">
              <TableHead className={headClass}>{s.colRoom}</TableHead>
              <TableHead className={headClass}>{s.categoryLabel}</TableHead>
              <TableHead className={headClass}>{s.sizeLabel}</TableHead>
              <TableHead className={cn(headClass, "text-right")}>{t.common.price}</TableHead>
              <TableHead className={cn(headClass, "text-center")}>{t.common.status}</TableHead>
              <TableHead className={cn(headClass, "text-center")}>{t.common.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={6} className="py-16 text-center text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <Hotel className="h-10 w-10 opacity-40" />
                    {categories.length === 0 ? s.noCategoriesHint : rooms.length === 0 ? s.empty : s.noMatches}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              paged.map((r) => {
                const category = categoryById.get(r.categoryId);
                const hints = [
                  r.hasAir ? s.hasAir : null,
                  r.hasFan ? s.hasFan : null,
                  r.hasCctv ? s.hasCctv : null,
                  ...splitTags(r.equipment),
                ].filter(Boolean);
                return (
                  <TableRow key={r.id} className={rowClass}>
                    <TableCell className={cn(cellClass, "min-w-[14rem] whitespace-normal")}>
                      <div className="font-medium">{r.name}</div>
                      {hints.length > 0 && <div className="text-xs text-muted-foreground">{hints.join(" · ")}</div>}
                    </TableCell>
                    <TableCell className={cn(cellClass, "min-w-[7rem] whitespace-normal")}>{category?.name}</TableCell>
                    <TableCell className={cn(cellClass, "whitespace-nowrap")}>
                      {r.size ? t.labels.roomSize[r.size] : "-"}
                    </TableCell>
                    <TableCell className={cn(cellClass, "text-right whitespace-nowrap tabular-nums")}>
                      <div className="font-bold">{formatBaht(r.pricePerNight)}</div>
                      {category && (
                        <div className="text-xs text-muted-foreground">{t.labels.billingUnit[category.billingUnit]}</div>
                      )}
                    </TableCell>
                    <TableCell className={cn(cellClass, "text-center")}>
                      <StatusPill active={r.bookable} />
                    </TableCell>
                    <TableCell className={cn(cellClass, "text-center")}>
                      <RowEditButton name={r.name} onClick={() => openEdit(r)} />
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
        title={editing ? s.editRoom : s.addRoom}
        pending={isPending}
        canSave={!!form.name.trim() && !!form.categoryId}
        onSave={save}
        deleteLabel={s.deleteRoom}
        onDelete={editing ? () => remove(editing) : undefined}
      >
        <div className="space-y-1.5">
          <Label htmlFor="room-name">{s.colRoom}</Label>
          <Input
            id="room-name"
            required
            value={form.name}
            onChange={(e) => patch({ name: e.target.value })}
            className={fieldClass}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0 space-y-1.5">
            <Label>{s.categoryLabel}</Label>
            <Select
              value={form.categoryId}
              onValueChange={(v) => patch({ categoryId: v ?? "" })}
              items={Object.fromEntries(categories.map((c) => [c.id, c.name]))}
            >
              <SelectTrigger aria-label={s.categoryLabel} className={cn(fieldClass, "h-11! w-full")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="room-price">
              {formCategory?.billingUnit === "PER_VISIT" ? s.pricePerVisitLabel : s.pricePerNightLabel}
            </Label>
            <Input
              id="room-price"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder="0"
              value={form.pricePerNight}
              onChange={(e) => patch({ pricePerNight: e.target.value })}
              className={cn(fieldClass, "font-semibold")}
            />
          </div>
        </div>

        <ChoiceButtons<FormState["size"]>
          label={s.sizeLabel}
          value={form.size}
          options={[
            { value: "none", label: s.noSize },
            { value: "SMALL", label: "S" },
            { value: "MEDIUM", label: "M" },
            { value: "LARGE", label: "L" },
            { value: "XLARGE", label: "XL" },
          ]}
          onChange={(size) => patch({ size })}
        />

        <div className="space-y-2">
          <ToggleButtons
            label={s.gearTitle}
            options={[
              { label: s.hasAir, on: form.hasAir, onChange: (hasAir) => patch({ hasAir }) },
              { label: s.hasFan, on: form.hasFan, onChange: (hasFan) => patch({ hasFan }) },
              { label: s.hasCctv, on: form.hasCctv, onChange: (hasCctv) => patch({ hasCctv }) },
            ]}
          />
          {form.hasCctv && (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <Label htmlFor="room-cctv-model">{s.cctvModelLabel}</Label>
                <Input
                  id="room-cctv-model"
                  value={form.cctvModel}
                  onChange={(e) => patch({ cctvModel: e.target.value })}
                  className={fieldClass}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="room-cctv-serial">{s.cctvSerialLabel}</Label>
                <Input
                  id="room-cctv-serial"
                  value={form.cctvSerial}
                  onChange={(e) => patch({ cctvSerial: e.target.value })}
                  className={fieldClass}
                />
              </div>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="room-tags">{s.tagsLabel}</Label>
          <Textarea
            id="room-tags"
            value={form.equipment}
            onChange={(e) => patch({ equipment: e.target.value })}
            className={cn(fieldClass, "h-auto min-h-20 px-3")}
          />
        </div>

        <SwitchGroup>
          <SwitchRow
            title={t.settings.shared.active}
            hint={formCategory && !formCategory.active ? s.categoryOffHint : s.activeHint}
            checked={form.active}
            onChange={(active) => patch({ active })}
          />
        </SwitchGroup>

        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="room-order">{s.sortOrderLabel}</Label>
          <Input
            id="room-order"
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
