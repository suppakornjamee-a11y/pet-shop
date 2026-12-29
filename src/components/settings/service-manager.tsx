"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { WandSparkles } from "lucide-react";
import { upsertService, deleteService } from "@/app/actions/settings";
import type { ServiceCategory, ServiceGroup, Species } from "@/generated/prisma/enums";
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
  cellClass,
  fieldClass,
  headClass,
  rowClass,
  stickyHeaderClass,
  type StatusFilter,
} from "@/components/settings/manager-parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useTablePagination } from "@/components/ui/table-pagination";

type ServiceRow = {
  id: string;
  name: string;
  category: ServiceCategory;
  group: ServiceGroup | null;
  speciesScope: Species | null;
  defaultOn: boolean;
  sortOrder: number;
  price: number;
  active: boolean;
  commissionPercent: number | null;
  commissionFlat: number | null;
};

/** หมวดที่พนักงานเห็น — รวมหมวดหลักกับหมวดย่อยของอาบน้ำไว้ชั้นเดียว เรียงเหมือนตอนสร้างออเดอร์ */
const SECTIONS = ["BATH", "GROOMING", "ADDON", "TREATMENT", "SPA", "OTHER", "BOARDING"] as const;
type Section = (typeof SECTIONS)[number];

const isGroup = (s: Section): s is Extract<Section, ServiceGroup> =>
  s === "ADDON" || s === "TREATMENT" || s === "SPA";

function sectionOf(s: Pick<ServiceRow, "category" | "group">): Section | null {
  const key = s.category === "BATH" && s.group ? s.group : s.category;
  return SECTIONS.find((x) => x === key) ?? null;
}

type CommissionMode = "none" | "percent" | "flat" | "both";

type FormState = {
  name: string;
  price: string;
  section: Section;
  species: "both" | "DOG" | "CAT";
  commission: CommissionMode;
  commissionPercent: string;
  commissionFlat: string;
  active: boolean;
  defaultOn: boolean;
  sortOrder: string;
};

const emptyForm: FormState = {
  name: "",
  price: "",
  section: "BATH",
  species: "both",
  commission: "none",
  commissionPercent: "",
  commissionFlat: "",
  active: true,
  defaultOn: false,
  sortOrder: "0",
};

export function ServiceManager({ services }: { services: ServiceRow[] }) {
  const { t } = useI18n();
  const s = t.settings.services;
  const confirm = useConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [section, setSection] = useState<Section | "all">("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceRow | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);

  // เรียงหมวดตามลำดับเดียวกับตอนสร้างออเดอร์ แล้วไล่ตามราคาในหมวด ให้หน้าตั้งค่ากับหน้าใช้งานจริงตรงกัน
  const rows = useMemo(
    () =>
      services
        .flatMap((service) => {
          const key = sectionOf(service);
          return key ? [{ ...service, section: key }] : [];
        })
        .sort(
          (a, b) =>
            SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section) ||
            a.price - b.price ||
            a.name.localeCompare(b.name, "th")
        ),
    [services]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (section === "all" || r.section === section) &&
        (status === "all" || r.active === (status === "active")) &&
        (!q || r.name.toLowerCase().includes(q))
    );
  }, [rows, section, status, query]);

  const { paged, ...pagination } = useTablePagination(filtered, 10);
  const { setPage } = pagination;

  const sectionLabel = (key: Section) =>
    isGroup(key) ? t.labels.serviceGroup[key] : t.labels.serviceCategory[key];
  const speciesLabels = { both: s.speciesBoth, DOG: t.labels.species.DOG, CAT: t.labels.species.CAT };
  const sectionTabs = [
    { key: "all" as const, label: t.orders.filterAll, count: rows.length },
    ...SECTIONS.map((key) => ({
      key,
      label: sectionLabel(key),
      count: rows.filter((r) => r.section === key).length,
    })).filter((x) => x.count > 0),
  ];

  const patch = (change: Partial<FormState>) => setForm((f) => ({ ...f, ...change }));

  function openNew() {
    setEditing(null);
    setForm({ ...emptyForm, section: section === "all" ? "BATH" : section });
    setOpen(true);
  }

  function openEdit(r: ServiceRow & { section: Section }) {
    setEditing(r);
    setForm({
      name: r.name,
      price: r.price > 0 ? String(r.price) : "",
      section: r.section,
      species: r.speciesScope === "DOG" || r.speciesScope === "CAT" ? r.speciesScope : "both",
      commission: r.commissionPercent
        ? r.commissionFlat
          ? "both"
          : "percent"
        : r.commissionFlat
          ? "flat"
          : "none",
      commissionPercent: r.commissionPercent != null ? String(r.commissionPercent) : "",
      commissionFlat: r.commissionFlat != null ? String(r.commissionFlat) : "",
      active: r.active,
      defaultOn: r.defaultOn,
      sortOrder: String(r.sortOrder),
    });
    setOpen(true);
  }

  const usesPercent = form.commission === "percent" || form.commission === "both";
  const usesFlat = form.commission === "flat" || form.commission === "both";

  function save() {
    startTransition(async () => {
      const res = await upsertService({
        id: editing?.id,
        name: form.name.trim(),
        category: isGroup(form.section) ? "BATH" : form.section,
        group: isGroup(form.section) ? form.section : undefined,
        speciesScope: form.species === "both" ? undefined : form.species,
        defaultOn: form.defaultOn,
        sortOrder: Number(form.sortOrder || 0),
        price: Number(form.price || 0),
        active: form.active,
        commissionPercent: usesPercent && form.commissionPercent ? Number(form.commissionPercent) : undefined,
        commissionFlat: usesFlat && form.commissionFlat ? Number(form.commissionFlat) : undefined,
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

  async function remove(service: ServiceRow) {
    if (!(await confirm({ title: s.confirmDelete, description: service.name, tone: "danger" }))) return;
    startTransition(async () => {
      const res = await deleteService(service.id);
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
        items={sectionTabs}
        value={section}
        onChange={(key) => {
          setSection(key);
          setPage(1);
        }}
      />

      <ManagerCard
        title={s.title}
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
            <AddButton label={s.addService} onClick={openNew} />
          </>
        }
        footer={<DataTableFooter state={pagination} />}
      >
        <Table containerClassName="max-h-[65vh] overflow-y-auto">
          <TableHeader className={stickyHeaderClass}>
            <TableRow className="hover:bg-transparent">
              <TableHead className={headClass}>{s.colName}</TableHead>
              <TableHead className={headClass}>{s.colSection}</TableHead>
              <TableHead className={headClass}>{s.speciesScopeLabel}</TableHead>
              <TableHead className={cn(headClass, "text-right")}>{s.colPrice}</TableHead>
              <TableHead className={cn(headClass, "text-center")}>{t.common.status}</TableHead>
              <TableHead className={cn(headClass, "text-center")}>{t.common.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={6} className="py-16 text-center text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <WandSparkles className="h-10 w-10 opacity-40" />
                    {services.length === 0 ? s.empty : s.noMatches}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              paged.map((r) => {
                const hints = [
                  r.defaultOn ? s.defaultOnTitle : null,
                  r.commissionPercent || r.commissionFlat
                    ? s.commissionBadge(r.commissionPercent ?? 0, r.commissionFlat ?? 0)
                    : null,
                ].filter(Boolean);
                return (
                  <TableRow key={r.id} className={rowClass}>
                    <TableCell className={cn(cellClass, "min-w-[11rem] whitespace-normal")}>
                      <div className="font-medium">{r.name}</div>
                      {hints.length > 0 && <div className="text-xs text-muted-foreground">{hints.join(" · ")}</div>}
                    </TableCell>
                    <TableCell className={cn(cellClass, "whitespace-nowrap")}>{sectionLabel(r.section)}</TableCell>
                    <TableCell className={cn(cellClass, "whitespace-nowrap")}>
                      {r.speciesScope ? t.labels.species[r.speciesScope] : s.speciesBoth}
                    </TableCell>
                    <TableCell className={cn(cellClass, "text-right whitespace-nowrap tabular-nums")}>
                      {r.price > 0 ? (
                        <span className="font-bold">{formatBaht(r.price)}</span>
                      ) : (
                        // ราคา 0 + ติ๊กให้อัตโนมัติในหมวดอาบน้ำ = รายการที่รวมอยู่ในค่าอาบน้ำแล้ว ไม่ใช่ลืมตั้งราคา
                        <span className="text-xs text-muted-foreground">
                          {r.section === "BATH" && r.defaultOn ? s.includedInBath : s.noPriceBadge}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className={cn(cellClass, "text-center")}>
                      <StatusPill active={r.active} />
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
        title={editing ? s.editService : s.addService}
        pending={isPending}
        canSave={!!form.name.trim()}
        onSave={save}
        deleteLabel={s.deleteThis}
        onDelete={editing ? () => remove(editing) : undefined}
      >
        <div className="space-y-1.5">
          <Label htmlFor="service-name">{s.colName}</Label>
          <Input
            id="service-name"
            required
            value={form.name}
            placeholder={s.namePlaceholder}
            onChange={(e) => patch({ name: e.target.value })}
            className={fieldClass}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="service-price">{s.priceFieldLabel}</Label>
            <Input
              id="service-price"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder="0"
              value={form.price}
              onChange={(e) => patch({ price: e.target.value })}
              className={cn(fieldClass, "font-semibold")}
            />
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label>{s.colSection}</Label>
            <Select
              value={form.section}
              onValueChange={(v) => patch({ section: (v as Section) ?? "BATH" })}
              items={Object.fromEntries(SECTIONS.map((k) => [k, sectionLabel(k)]))}
            >
              <SelectTrigger aria-label={s.colSection} className={cn(fieldClass, "h-11! w-full")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SECTIONS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {sectionLabel(k)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <ChoiceButtons
          label={s.speciesScopeLabel}
          value={form.species}
          options={(["both", "DOG", "CAT"] as const).map((k) => ({ value: k, label: speciesLabels[k] }))}
          onChange={(species) => patch({ species })}
        />

        <div className="space-y-2">
          <ChoiceButtons<CommissionMode>
            label={s.commissionTitle}
            value={form.commission}
            options={[
              { value: "none", label: s.commissionNone },
              { value: "percent", label: s.commissionPercentShort },
              { value: "flat", label: s.commissionFlatShort },
              // ข้อมูลเดิมบางรายการอาจตั้งไว้ทั้งสองแบบ — ให้เห็นและแก้ได้ ไม่ตัดค่าทิ้งเงียบๆ
              ...(editing?.commissionPercent && editing.commissionFlat
                ? [{ value: "both" as const, label: s.commissionBoth }]
                : []),
            ]}
            onChange={(commission) => patch({ commission })}
          />
          {usesPercent && (
            <Input
              type="number"
              min={0}
              max={100}
              step="any"
              required
              aria-label={s.commissionPercentLabel}
              placeholder={s.commissionPercentLabel}
              value={form.commissionPercent}
              onChange={(e) => patch({ commissionPercent: e.target.value })}
              className={fieldClass}
            />
          )}
          {usesFlat && (
            <Input
              type="number"
              min={0}
              step={1}
              required
              aria-label={s.commissionFlatLabel}
              placeholder={s.commissionFlatLabel}
              value={form.commissionFlat}
              onChange={(e) => patch({ commissionFlat: e.target.value })}
              className={fieldClass}
            />
          )}
        </div>

        <SwitchGroup>
          <SwitchRow
            title={t.settings.shared.active}
            hint={s.activeHint}
            checked={form.active}
            onChange={(active) => patch({ active })}
          />
          <SwitchRow
            title={s.defaultOnTitle}
            hint={s.defaultOnHint}
            checked={form.defaultOn}
            onChange={(defaultOn) => patch({ defaultOn })}
          />
        </SwitchGroup>

        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="service-order">{s.sortOrderLabel}</Label>
          <Input
            id="service-order"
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
