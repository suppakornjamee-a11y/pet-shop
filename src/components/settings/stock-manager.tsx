"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Save, Plus, Pencil, Trash2, PackagePlus, ImagePlus, X, Search } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { TablePagination, useTablePagination } from "@/components/ui/table-pagination";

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
};

export function StockManager({ products }: { products: Product[] }) {
  const { t, locale } = useI18n();
  const confirm = useConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState(empty);

  const [uploading, setUploading] = useState(false);

  const [query, setQuery] = useState("");

  // ร้านมีสินค้าหลักพันรายการ ไล่ดูทีละหน้าไม่ไหว ต้องค้นได้ทั้งชื่อไทย/อังกฤษ/หมวด
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.nameEn ?? "").toLowerCase().includes(q) ||
        (p.category ?? "").toLowerCase().includes(q)
    );
  }, [products, query]);

  const sort = useTableSort<Product>(filtered, {
    name: (p) => p.name,
    category: (p) => p.category,
    price: (p) => p.price,
    // ของคนไม่นับสต็อก จัดไปท้ายตารางเสมอด้วยการคืนค่าว่าง
    stockQty: (p) => (p.target === "HUMAN" ? null : p.stockQty),
  });
  const pagination = useTablePagination(sort.sorted);
  const [imageError, setImageError] = useState("");

  const [adjustFor, setAdjustFor] = useState<Product | null>(null);
  const [adjustQty, setAdjustQty] = useState("");
  const [adjustType, setAdjustType] = useState<"IN" | "OUT" | "ADJUST">("IN");

  function openNew() {
    setEditing(null);
    setForm(empty);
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
    });
    setImageError("");
    setOpen(true);
  }

  const isHuman = form.target === "HUMAN";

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
      setImageError(e instanceof Error ? e.message : t.settings.stock.uploadFailed);
    } finally {
      setUploading(false);
    }
  }

  function save() {
    startTransition(async () => {
      const res = await upsertProduct({
        id: editing?.id,
        name: form.name,
        nameEn: form.nameEn || undefined,
        target: form.target,
        category: form.category || undefined,
        price: Number(form.price || 0),
        cost: form.cost ? Number(form.cost) : undefined,
        unit: form.unit || "ชิ้น",
        stockQty: Number(form.stockQty || 0),
        imageUrl: form.imageUrl || null,
        active: true,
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
    if (!(await confirm({ title: t.settings.stock.confirmDelete, tone: "danger" }))) return;
    startTransition(async () => {
      const res = await deleteProduct(id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message);
      router.refresh();
    });
  }

  function doAdjust() {
    if (!adjustFor) return;
    startTransition(async () => {
      const res = await adjustStock({
        productId: adjustFor.id,
        type: adjustType,
        quantity: Number(adjustQty || 0),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message);
      setAdjustFor(null);
      setAdjustQty("");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.settings.stock.searchPlaceholder}
            className="pl-9"
          />
        </div>
        <Button onClick={openNew}>
          <Plus /> {t.settings.stock.addProduct}
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="border-b bg-muted/50 text-muted-foreground">
                <TableRow className="hover:bg-transparent">
                  <SortableHead sortKey="name" sort={sort}>
                    {t.settings.stock.columnProduct}
                  </SortableHead>
                  <SortableHead sortKey="category" sort={sort}>
                    {t.settings.stock.columnCategory}
                  </SortableHead>
                  <SortableHead sortKey="price" sort={sort} className="text-center">
                    {t.settings.stock.columnPrice}
                  </SortableHead>
                  <SortableHead sortKey="stockQty" sort={sort} className="text-center">
                    {t.settings.stock.columnStock}
                  </SortableHead>
                  <TableHead className="px-4 text-center font-medium text-muted-foreground">
                    {t.settings.stock.columnActions}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagination.paged.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {p.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.imageUrl}
                            alt=""
                            className="h-10 w-10 shrink-0 rounded-md border object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-muted/50">
                            <ImagePlus className="h-4 w-4 text-muted-foreground/40" />
                          </div>
                        )}
                        <div>
                          <div className="font-medium">{p.name}</div>
                          {p.nameEn && (
                            <div className="text-xs text-muted-foreground">{p.nameEn}</div>
                          )}
                          <div className="mt-0.5 flex flex-wrap items-center gap-1">
                            <Badge variant="secondary" className="text-[10px]">
                              {t.labels.productTarget[p.target]}
                            </Badge>
                            {!p.active && (
                              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                                {t.settings.stock.inactiveBadge}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-muted-foreground">
                      {p.category ? catalogLabel(p.category, locale) : "-"}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-center tabular-nums">
                      {formatBaht(p.price)}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-center tabular-nums">
                      {/* ของคน (คาเฟ่) ทำสดตามออเดอร์ ไม่นับสต็อก — ดู src/components/shop-menu.tsx */}
                      {p.target === "HUMAN" ? (
                        <span className="text-muted-foreground">-</span>
                      ) : (
                        <>
                          <span className={cn("font-medium", p.stockQty <= 5 && "text-rose-600")}>
                            {p.stockQty}
                          </span>{" "}
                          <span className="text-xs text-muted-foreground">{catalogLabel(p.unit, locale)}</span>
                        </>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <div className="flex justify-center gap-1">
                        {p.target !== "HUMAN" && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => setAdjustFor(p)}
                            title={t.settings.stock.adjustStock}
                          >
                            <PackagePlus className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          onClick={() => openEdit(p)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          onClick={() => remove(p.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {products.length === 0 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                      {t.settings.stock.empty}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {filtered.length > 0 && <TablePagination state={pagination} />}

      {/* Add/Edit dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? t.settings.stock.editProduct : t.settings.stock.addProduct}</DialogTitle>
          </DialogHeader>
          {/* แถบรูปสินค้า — แยกเป็นส่วนของตัวเองแบบเดียวกับแถบปุ่มบันทึกด้านล่าง
              (เก็บเป็น data URL เหมือนรูปสัตว์เลี้ยง แล้วไปโชว์บนการ์ดหน้าร้านอาหาร) */}
          <div className="-mx-4 space-y-2 border-y bg-muted/50 px-4 py-4">
            <Label>{t.settings.stock.imageLabel}</Label>
            <div>
              {form.imageUrl ? (
                <div className="relative w-fit">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={form.imageUrl}
                    alt=""
                    className="h-24 w-24 rounded-lg border bg-background object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, imageUrl: "" })}
                    aria-label={t.common.delete}
                    className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm hover:text-destructive"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed bg-background text-xs text-muted-foreground transition-colors hover:bg-accent/50">
                  {uploading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <>
                      <ImagePlus className="h-5 w-5" />
                      {t.settings.stock.uploadImage}
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => handleImage(e.target.files?.[0])}
                  />
                </label>
              )}
            </div>
            {/* ขึ้นเฉพาะตอนไฟล์ใหญ่เกิน/อ่านไม่ได้ ไม่ต้องมีคำอธิบายค้างไว้ตลอด */}
            {imageError && <p className="text-xs text-destructive">{imageError}</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t.settings.stock.productNameLabel}</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>{t.settings.stock.productNameEnLabel}</Label>
              <Input
                value={form.nameEn}
                onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t.settings.stock.targetLabel}</Label>
              <Select
                value={form.target}
                onValueChange={(v) => changeTarget(v as ProductTarget)}
                items={{ PET: t.settings.stock.targetPet, HUMAN: t.settings.stock.targetHuman }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PET">{t.settings.stock.targetPet}</SelectItem>
                  <SelectItem value="HUMAN">{t.settings.stock.targetHuman}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t.common.category}</Label>
              {isHuman ? (
                <Select
                  value={form.category}
                  onValueChange={(v) => setForm({ ...form, category: v ?? "" })}
                  items={Object.fromEntries(HUMAN_CATEGORIES.map((c) => [c, catalogLabel(c, locale)]))}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {HUMAN_CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {catalogLabel(c, locale)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                />
              )}
            </div>
            <div className="space-y-2">
              <Label>{t.settings.stock.priceSellLabel}</Label>
              <Input
                type="number"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t.settings.stock.costLabel}</Label>
              <Input
                type="number"
                value={form.cost}
                onChange={(e) => setForm({ ...form, cost: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t.settings.stock.unitLabel}</Label>
              {isHuman ? (
                <Select
                  value={form.unit}
                  onValueChange={(v) => setForm({ ...form, unit: v ?? "" })}
                  items={Object.fromEntries(HUMAN_UNITS.map((u) => [u, catalogLabel(u, locale)]))}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {HUMAN_UNITS.map((u) => (
                      <SelectItem key={u} value={u}>
                        {catalogLabel(u, locale)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
              )}
            </div>
            <div className="space-y-2">
              <Label>{t.settings.stock.stockQtyLabel}</Label>
              <Input
                type="number"
                value={form.stockQty}
                onChange={(e) => setForm({ ...form, stockQty: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={save} disabled={isPending || !form.name}>
              {isPending ? <Loader2 className="animate-spin" /> : <Save />}
              {t.common.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Adjust stock dialog */}
      <Dialog open={!!adjustFor} onOpenChange={(o) => !o && setAdjustFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.settings.stock.adjustTitle(adjustFor?.name ?? "")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t.settings.stock.targetLabel}</Label>
              <Select
                value={adjustType}
                onValueChange={(v) => setAdjustType(v as "IN" | "OUT" | "ADJUST")}
                items={{
                  IN: t.settings.stock.adjustTypeInFull,
                  OUT: t.settings.stock.adjustTypeOutFull,
                  ADJUST: t.settings.stock.adjustTypeSet,
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="IN">{t.settings.stock.adjustTypeInFull}</SelectItem>
                  <SelectItem value="OUT">{t.settings.stock.adjustTypeOutFull}</SelectItem>
                  <SelectItem value="ADJUST">{t.settings.stock.adjustTypeSet}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t.settings.stock.quantityLabel}</Label>
              <Input
                type="number"
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={doAdjust} disabled={isPending || !adjustQty}>
              {isPending ? <Loader2 className="animate-spin" /> : <Save />}
              {t.common.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
