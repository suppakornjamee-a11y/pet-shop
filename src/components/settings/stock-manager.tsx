"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ImagePlus, Loader2, Minus, Package, Plus, X } from "lucide-react";
import {
  upsertProduct,
  deleteProduct,
  adjustStock,
} from "@/app/actions/settings";
import type { ProductTarget } from "@/generated/prisma/enums";
import { formatBaht } from "@/lib/format";
import { fileToDataUrl } from "@/lib/file";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
import { catalogLabel } from "@/lib/catalog-label";
import { useConfirm } from "@/components/confirm-provider";
import { DataTableFooter } from "@/components/data-table-footer";
import { ProductImportExport } from "@/components/product-import-export";
import {
  AddButton,
  ChoiceButtons,
  EditPanel,
  FilterPills,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SortableHead, useTableSort } from "@/components/ui/sortable-table";
import { useTablePagination } from "@/components/ui/table-pagination";

type Product = {
  id: string;
  name: string;
  nameEn: string | null;
  target: ProductTarget;
  category: string | null;
  price: number;
  cost: number | null;
  unit: string;
  stockQty: number;
  active: boolean;
  imageUrl: string | null;
};

// หมวดหมู่/หน่วยของสินค้าฝั่งคาเฟ่คน — เป็นค่าที่เก็บลงฐานข้อมูลจริง (ไม่ใช่ข้อความ UI) จึงไม่ผ่าน i18n
const HUMAN_CATEGORIES = [
  "เครื่องดื่มร้อน",
  "เครื่องดื่มเย็น",
  "เครื่องดื่มปั่น",
  "เบเกอรี่",
  "อาหารมื้อหลัก",
  "อาหารทานเล่น",
  "เมนูคริสต์มาส",
] as const;
const HUMAN_UNITS = ["แก้ว", "จาน", "ชิ้น"] as const;

/** เหลือไม่เกินนี้ถือว่าใกล้หมด */
const LOW_STOCK = 5;

type StockFilter = "all" | "pet" | "human" | "low";

const FILTERS: Record<StockFilter, (p: Product) => boolean> = {
  all: () => true,
  pet: (p) => p.target === "PET",
  human: (p) => p.target === "HUMAN",
  // ของคนทำสดตามออเดอร์ไม่นับสต็อก และของที่ปิดขายแล้วไม่ต้องเตือนให้เติม
  low: (p) => p.target === "PET" && p.active && p.stockQty <= LOW_STOCK,
};

const empty = {
  name: "",
  nameEn: "",
  target: "PET" as ProductTarget,
  category: "",
  price: "",
  cost: "",
  unit: "ชิ้น",
  stockQty: "",
  imageUrl: "",
  active: true,
};

export function StockManager({ products }: { products: Product[] }) {
  const { t, locale } = useI18n();
  const s = t.settings.stock;
  const confirm = useConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState(empty);

  const [uploading, setUploading] = useState(false);

  const [filter, setFilter] = useState<StockFilter>("all");
  const [query, setQuery] = useState("");

  // ร้านมีสินค้าหลักพันรายการ ไล่ดูทีละหน้าไม่ไหว ต้องค้นได้ทั้งชื่อไทย/อังกฤษ/หมวด
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter(
      (p) =>
        FILTERS[filter](p) &&
        (!q ||
          p.name.toLowerCase().includes(q) ||
          (p.nameEn ?? "").toLowerCase().includes(q) ||
          (p.category ?? "").toLowerCase().includes(q))
    );
  }, [products, filter, query]);

  const sort = useTableSort<Product>(filtered, {
    name: (p) => p.name,
    category: (p) => p.category,
    price: (p) => p.price,
    // ของคนไม่นับสต็อก จัดไปท้ายตารางเสมอด้วยการคืนค่าว่าง
    stockQty: (p) => (p.target === "HUMAN" ? null : p.stockQty),
  });
  const { paged, ...pagination } = useTablePagination(sort.sorted, 10);
  const { setPage } = pagination;
  const [imageError, setImageError] = useState("");

  const [adjustQty, setAdjustQty] = useState("");
  const [adjustType, setAdjustType] = useState<"IN" | "OUT" | "ADJUST">("IN");

  const patch = (change: Partial<typeof empty>) => setForm((prev) => ({ ...prev, ...change }));

  function resetAdjust() {
    setAdjustType("IN");
    setAdjustQty("");
  }

  function openNew() {
    setEditing(null);
    setForm(empty);
    resetAdjust();
    if (filter === "human") changeTarget("HUMAN");
    setImageError("");
    setOpen(true);
  }
  function openEdit(p: Product) {
    setEditing(p);
    setForm({
      name: p.name,
      nameEn: p.nameEn ?? "",
      target: p.target,
      category: p.category ?? "",
      price: String(p.price),
      cost: p.cost != null ? String(p.cost) : "",
      unit: p.unit,
      stockQty: String(p.stockQty),
      imageUrl: p.imageUrl ?? "",
      active: p.active,
    });
    resetAdjust();
    setImageError("");
    setOpen(true);
  }

  const isHuman = form.target === "HUMAN";

  const quantity = Number(adjustQty || 0);
  const currentQty = editing?.stockQty ?? 0;
  // ตัดเกินจำนวนที่มี ระบบเก็บเป็น 0 ไม่ติดลบ (applyBranchStockChange) — ตัวอย่างต้องบอกตรงกัน
  const nextQty =
    adjustQty === ""
      ? currentQty
      : adjustType === "IN"
        ? currentQty + quantity
        : adjustType === "OUT"
          ? Math.max(0, currentQty - quantity)
          : quantity;
  const adjusting = !!editing && !isHuman && nextQty !== currentQty;

  /**
   * สลับประเภทสินค้า — หมวดหมู่กับหน่วยของสองฝั่งเป็นคนละชุดกัน ต้องล้างค่าข้ามฝั่งทิ้งทุกครั้ง
   *
   * ฝั่งคนเลือกจากลิสต์ตายตัว ส่วนฝั่งสัตว์พิมพ์เอง — ถ้าไม่ล้าง สลับจากคนมาเป็นสัตว์แล้วค่าเดิม
   * อย่าง "เบเกอรี่ / แก้ว" จะค้างอยู่ในช่องพิมพ์เอง แล้วถูกบันทึกติดไปกับสินค้าสัตว์โดยไม่มีใครทันสังเกต
   * (ขามาฝั่งคนต้องดันเป็นตัวเลือกแรกเสมอ เพราะ Select ของ base-ui ที่ค่าไม่อยู่ในลิสต์จะโชว์ว่าง)
   */
  function changeTarget(target: ProductTarget) {
    setForm((prev) => ({
      ...prev,
      target,
      category:
        target === "HUMAN"
          ? (HUMAN_CATEGORIES as readonly string[]).includes(prev.category)
            ? prev.category
            : HUMAN_CATEGORIES[0]
          : (HUMAN_CATEGORIES as readonly string[]).includes(prev.category)
            ? ""
            : prev.category,
      unit:
        target === "HUMAN"
          ? (HUMAN_UNITS as readonly string[]).includes(prev.unit)
            ? prev.unit
            : HUMAN_UNITS[0]
          : (HUMAN_UNITS as readonly string[]).includes(prev.unit)
            ? empty.unit
            : prev.unit,
    }));
  }

  async function handleImage(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setImageError("");
    try {
      // จำกัด 1MB เพราะรูปถูกเก็บเป็น data URL ลงฐานข้อมูลโดยตรง (แนวเดียวกับรูปสัตว์เลี้ยง)
      setForm((prev) => ({ ...prev, imageUrl: "" }));
      const dataUrl = await fileToDataUrl(file, 1024 * 1024, locale);
      setForm((prev) => ({ ...prev, imageUrl: dataUrl }));
    } catch (e) {
      setImageError(e instanceof Error ? e.message : s.uploadFailed);
    } finally {
      setUploading(false);
    }
  }

  function save() {
    startTransition(async () => {
      const res = await upsertProduct({
        id: editing?.id,
        name: form.name.trim(),
        nameEn: form.nameEn.trim() || null,
        target: form.target,
        category: form.category.trim() || null,
        price: Number(form.price || 0),
        cost: form.cost ? Number(form.cost) : null,
        unit: form.unit || "ชิ้น",
        // แก้ไขของเดิมไม่ส่งจำนวนไป — ปรับผ่าน adjustStock ด้านล่าง จะได้ไม่ทับยอดที่ขายไประหว่างเปิดหน้านี้ค้างไว้
        stockQty: editing ? undefined : Number(form.stockQty || 0),
        imageUrl: form.imageUrl || null,
        active: form.active,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (editing && adjusting) {
        const adjusted = await adjustStock({ productId: editing.id, type: adjustType, quantity });
        if (!adjusted.ok) {
          toast.error(adjusted.error);
          return;
        }
      }
      toast.success(res.message);
      setOpen(false);
      router.refresh();
    });
  }

  async function remove(product: Product) {
    if (!(await confirm({ title: s.confirmDelete, description: product.name, tone: "danger" }))) return;
    startTransition(async () => {
      const res = await deleteProduct(product.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message);
      setOpen(false);
      router.refresh();
    });
  }

  const pills = (
    [
      ["all", t.orders.filterAll],
      ["pet", s.filterPet],
      ["human", s.filterHuman],
      ["low", s.filterLow],
    ] as const
  ).map(([key, label]) => ({ key, label, count: products.filter(FILTERS[key]).length }));

  const unitLabel = catalogLabel(form.unit, locale);
  const stepClass =
    "inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-pink-50 text-[#e1307c] transition-colors hover:bg-pink-100 disabled:opacity-40 dark:bg-pink-500/10 dark:text-pink-300 dark:hover:bg-pink-500/20";
  const sortHead = cn(headClass, "text-foreground");
  const numberField = (key: "price" | "cost" | "stockQty", label: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`product-${key}`}>{label}</Label>
      <Input
        id={`product-${key}`}
        type="number"
        inputMode="numeric"
        min={0}
        step={1}
        value={form[key]}
        placeholder={key === "cost" ? s.optional : "0"}
        onChange={(e) => patch({ [key]: e.target.value })}
        className={cn(fieldClass, key === "price" && "font-semibold")}
      />
    </div>
  );
  /** ของคนเลือกจากรายการตายตัว ของสัตว์พิมพ์เอง */
  const catalogField = (key: "category" | "unit", label: string, options: readonly string[]) => (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={isHuman ? undefined : `product-${key}`}>{label}</Label>
      {isHuman ? (
        <Select
          value={form[key]}
          onValueChange={(v) => patch({ [key]: v ?? "" })}
          items={Object.fromEntries(options.map((x) => [x, catalogLabel(x, locale)]))}
        >
          <SelectTrigger aria-label={label} className={cn(fieldClass, "h-11! w-full")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((x) => (
              <SelectItem key={x} value={x}>
                {catalogLabel(x, locale)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Input
          id={`product-${key}`}
          value={form[key]}
          onChange={(e) => patch({ [key]: e.target.value })}
          className={fieldClass}
        />
      )}
    </div>
  );

  return (
    <>
      <FilterPills
        items={pills}
        value={filter}
        onChange={(key) => {
          setFilter(key);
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
            <ProductImportExport />
            <AddButton label={s.addProduct} onClick={openNew} />
          </>
        }
        footer={<DataTableFooter state={pagination} />}
      >
        <Table containerClassName="max-h-[65vh] overflow-y-auto">
          <TableHeader className={stickyHeaderClass}>
            <TableRow className="hover:bg-transparent">
              <SortableHead sortKey="name" sort={sort} className={sortHead}>
                {s.columnProduct}
              </SortableHead>
              <SortableHead sortKey="category" sort={sort} className={sortHead}>
                {s.columnCategory}
              </SortableHead>
              <SortableHead sortKey="price" sort={sort} className={cn(sortHead, "text-right")}>
                {s.columnPrice}
              </SortableHead>
              <SortableHead sortKey="stockQty" sort={sort} className={cn(sortHead, "text-right")}>
                {s.columnStock}
              </SortableHead>
              <TableHead className={cn(headClass, "text-center")}>{s.columnActions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={5} className="py-16 text-center text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <Package className="h-10 w-10 opacity-40" />
                    {products.length === 0 ? s.empty : s.noMatches}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              paged.map((p) => (
                <TableRow key={p.id} className={rowClass}>
                  <TableCell className={cn(cellClass, "min-w-[14rem] whitespace-normal")}>
                    <div className="flex items-center gap-3">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.imageUrl} alt="" className="h-11 w-11 shrink-0 rounded-xl border border-pink-100 object-cover dark:border-border" />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-pink-100 bg-pink-50/60 dark:border-border dark:bg-muted/50">
                          <ImagePlus className="h-4.5 w-4.5 text-pink-300" aria-hidden />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-medium">{p.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {[p.nameEn, p.target === "HUMAN" ? s.filterHuman : s.filterPet, p.active ? null : s.inactiveBadge]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className={cn(cellClass, "whitespace-nowrap")}>
                    {p.category ? catalogLabel(p.category, locale) : "-"}
                  </TableCell>
                  <TableCell className={cn(cellClass, "text-right font-bold whitespace-nowrap tabular-nums")}>
                    {formatBaht(p.price)}
                  </TableCell>
                  <TableCell className={cn(cellClass, "text-right whitespace-nowrap tabular-nums")}>
                    {/* ของคน (คาเฟ่) ทำสดตามออเดอร์ ไม่นับสต็อก — ดู src/components/shop-menu.tsx */}
                    {p.target === "HUMAN" ? (
                      <span className="text-muted-foreground">-</span>
                    ) : (
                      <>
                        <span className={cn("font-bold", p.stockQty <= LOW_STOCK && "text-rose-600 dark:text-rose-400")}>
                          {p.stockQty}
                        </span>{" "}
                        <span className="text-xs text-muted-foreground">{catalogLabel(p.unit, locale)}</span>
                      </>
                    )}
                  </TableCell>
                  <TableCell className={cn(cellClass, "text-center")}>
                    <RowEditButton name={p.name} onClick={() => openEdit(p)} />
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
        title={editing ? s.editProduct : s.addProduct}
        pending={isPending || uploading}
        canSave={!!form.name.trim()}
        onSave={save}
        deleteLabel={s.deleteThis}
        onDelete={editing ? () => remove(editing) : undefined}
      >
        {/* เก็บเป็น data URL เหมือนรูปสัตว์เลี้ยง แล้วไปโชว์บนการ์ดหน้าร้านอาหาร */}
        <div className="flex items-center gap-4">
          {form.imageUrl ? (
            <div className="relative w-fit shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={form.imageUrl} alt="" className="h-24 w-24 rounded-2xl border border-pink-100 bg-background object-cover dark:border-border" />
              <button
                type="button"
                onClick={() => patch({ imageUrl: "" })}
                aria-label={s.removeImage}
                className="absolute -top-2 -right-2 flex h-8 w-8 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm hover:text-destructive"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <label className="flex h-24 w-24 shrink-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-pink-300 bg-pink-50/60 text-xs font-medium text-[#e1307c] transition-colors focus-within:ring-3 focus-within:ring-ring/50 hover:bg-pink-100/70 dark:border-pink-500/40 dark:bg-pink-500/10 dark:text-pink-300">
              {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" aria-hidden />}
              {s.addImage}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={uploading}
                onChange={(e) => handleImage(e.target.files?.[0])}
              />
            </label>
          )}
          <p className={cn("text-xs", imageError ? "text-destructive" : "text-muted-foreground")}>
            {imageError || s.imageHint}
          </p>
        </div>

        <ChoiceButtons<ProductTarget>
          label={s.targetLabel}
          value={form.target}
          options={[
            { value: "PET", label: s.targetPet },
            { value: "HUMAN", label: s.targetHuman },
          ]}
          onChange={changeTarget}
        />

        <div className="space-y-1.5">
          <Label htmlFor="product-name">{s.productNameLabel}</Label>
          <Input
            id="product-name"
            required
            value={form.name}
            onChange={(e) => patch({ name: e.target.value })}
            className={fieldClass}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="product-name-en">{s.productNameEnLabel}</Label>
          <Input
            id="product-name-en"
            value={form.nameEn}
            placeholder={s.optional}
            onChange={(e) => patch({ nameEn: e.target.value })}
            className={fieldClass}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          {catalogField("category", s.columnCategory, HUMAN_CATEGORIES)}
          {catalogField("unit", s.unitLabel, HUMAN_UNITS)}
          {numberField("price", s.priceSellLabel)}
          {numberField("cost", s.costLabel)}
        </div>
        {!isHuman && !editing && numberField("stockQty", s.stockQtyLabel)}

        <SwitchGroup>
          <SwitchRow
            title={s.activeLabel}
            hint={s.activeHint}
            checked={form.active}
            onChange={(active) => patch({ active })}
          />
        </SwitchGroup>

        {/* ของคนทำสดตามออเดอร์ ไม่นับสต็อก ส่วนสินค้าใหม่กรอกจำนวนคงเหลือตรงๆ ด้านบน */}
        {editing && !isHuman && (
          <div className="space-y-3 rounded-2xl border border-pink-200/70 px-4 py-3.5 dark:border-border">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">{s.adjustStock}</p>
                <p className="text-xs text-muted-foreground">{s.stockNow(currentQty, unitLabel)}</p>
              </div>
              {adjusting && (
                <span
                  aria-live="polite"
                  className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium whitespace-nowrap text-emerald-700 tabular-nums dark:bg-emerald-950 dark:text-emerald-300"
                >
                  {s.stockAfter(nextQty, unitLabel)}
                </span>
              )}
            </div>
            <div role="group" aria-label={s.adjustStock} className="grid grid-cols-3 rounded-full bg-pink-50 p-1 dark:bg-muted/60">
              {(
                [
                  ["IN", s.adjustTypeIn],
                  ["OUT", s.adjustTypeOut],
                  ["ADJUST", s.adjustTypeSet],
                ] as const
              ).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={adjustType === type}
                  onClick={() => setAdjustType(type)}
                  className={cn(
                    "h-9 rounded-full text-sm whitespace-nowrap transition-colors",
                    adjustType === type
                      ? "bg-white font-semibold text-[#e1307c] shadow-sm dark:bg-background dark:text-pink-300"
                      : "text-foreground/70 hover:text-foreground"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex h-11 items-center rounded-full border border-pink-200/80 bg-white px-1 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:border-border dark:bg-background">
              <button
                type="button"
                aria-label={s.decrease}
                disabled={quantity <= 0}
                onClick={() => setAdjustQty(String(Math.max(0, quantity - 1)))}
                className={stepClass}
              >
                <Minus className="size-4" aria-hidden />
              </button>
              <input
                id="adjust-quantity"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                placeholder="0"
                aria-label={s.quantityLabel}
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                className="h-full min-w-0 flex-1 [appearance:textfield] bg-transparent text-center text-base font-semibold tabular-nums outline-none placeholder:text-muted-foreground/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <button
                type="button"
                aria-label={s.increase}
                onClick={() => setAdjustQty(String(quantity + 1))}
                className={stepClass}
              >
                <Plus className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        )}
      </EditPanel>
    </>
  );
}
