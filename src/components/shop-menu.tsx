"use client";

import { useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ChefHat,
  ChevronRight,
  CirclePlus,
  Coffee,
  CreditCard,
  CupSoda,
  Croissant,
  GlassWater,
  ImageIcon,
  LayoutGrid,
  List,
  Loader2,
  Minus,
  Plus,
  PawPrint,
  Popcorn,
  Search,
  ShoppingCart,
  Soup,
  Tag,
  Trash2,
  TreePine,
  User,
  X,
  type LucideIcon,
} from "lucide-react";
import { createShopOrder } from "@/app/actions/shop";
import type { Dictionary } from "@/i18n/dictionaries/th";
import { formatBaht } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
import { catalogLabel } from "@/lib/catalog-label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type ShopProduct = {
  id: string;
  name: string;
  nameEn: string | null;
  category: string | null;
  price: number;
  unit: string;
  stockQty: number;
  imageUrl: string | null;
};

function ProductCard({
  product: p,
  qty,
  showStock,
  onStep,
  t,
  locale,
}: {
  product: ShopProduct;
  qty: number;
  locale: string;
  /** คาเฟ่คนทำสดตามออเดอร์ ไม่ต้องนับสต็อก — ซ่อนป้ายคงเหลือและไม่จำกัดจำนวนที่กดได้ */
  showStock: boolean;
  onStep: (product: ShopProduct, delta: number) => void;
  t: Dictionary;
}) {
  const soldOut = showStock && p.stockQty <= 0;
  return (
    <Card className="gap-0 rounded-2xl p-2.5">
      {/* รูปสินค้า — ยังไม่แนบรูปก็เว้นเป็นช่องว่างไว้ (อัปโหลดได้ที่หน้ารายการสินค้า) */}
      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-primary/8">
        {p.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.imageUrl} alt={productName(p, locale)} className="h-full w-full object-cover" />
        ) : (
          <ImageIcon className="h-8 w-8 text-primary/30" />
        )}
        {showStock && (
          <span className="absolute top-2 left-2 flex h-7 w-7 items-center justify-center rounded-full bg-card text-primary shadow-sm">
            <PawPrint className="h-4 w-4" />
          </span>
        )}
      </div>

      <CardContent className="space-y-2 px-1 pt-3 pb-0">
        <div>
          <div className="line-clamp-2 min-h-[2.5rem] text-sm leading-tight font-semibold">
            {productName(p, locale)}
          </div>
          {showStock && (
            <Badge
              variant="outline"
              className={cn(
                "mt-1 text-[10px]",
                soldOut && "border-red-300 text-red-600 dark:border-red-900 dark:text-red-400"
              )}
            >
              {soldOut ? t.shop.soldOut : `${t.shop.stockLabel} ${p.stockQty} ${p.unit}`}
            </Badge>
          )}
        </div>

        <div className="text-lg leading-none font-bold text-primary tabular-nums">
          {formatBaht(p.price)}
        </div>

        <Stepper
          qty={qty}
          onMinus={() => onStep(p, -1)}
          onPlus={() => onStep(p, 1)}
          minusDisabled={qty === 0}
          plusDisabled={soldOut || (showStock && qty >= p.stockQty)}
          t={t}
          className="w-full justify-between"
        />
      </CardContent>
    </Card>
  );
}

/** ปุ่ม − จำนวน + แบบแคปซูล ใช้ทั้งในการ์ดสินค้าและรายการสั่งซื้อ */
function Stepper({
  qty,
  onMinus,
  onPlus,
  minusDisabled,
  plusDisabled,
  t,
  className,
}: {
  qty: number;
  onMinus: () => void;
  onPlus: () => void;
  minusDisabled?: boolean;
  plusDisabled?: boolean;
  t: Dictionary;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-1 rounded-full bg-primary/8 p-1", className)}>
      <button
        type="button"
        aria-label={t.shop.decrease}
        disabled={minusDisabled}
        onClick={onMinus}
        className="flex h-7 w-7 items-center justify-center rounded-full bg-card text-primary/60 transition-colors hover:bg-card/70 disabled:opacity-40"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="min-w-6 text-center text-sm font-medium tabular-nums">{qty}</span>
      <button
        type="button"
        aria-label={t.shop.increase}
        disabled={plusDisabled}
        onClick={onPlus}
        className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-primary transition-colors hover:bg-primary/25 disabled:opacity-40"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/** แถวสินค้าแบบรายการ (มุมมองลิสต์) */
function ProductRow({
  product: p,
  qty,
  showStock,
  onStep,
  t,
  locale,
}: {
  product: ShopProduct;
  qty: number;
  locale: string;
  showStock: boolean;
  onStep: (product: ShopProduct, delta: number) => void;
  t: Dictionary;
}) {
  const soldOut = showStock && p.stockQty <= 0;
  return (
    <Card className="flex-row items-center gap-3 rounded-2xl p-2.5">
      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary/8">
        {p.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.imageUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <ImageIcon className="h-6 w-6 text-primary/30" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="line-clamp-2 text-sm leading-tight font-semibold">{productName(p, locale)}</div>
        <div className="mt-1 flex items-center gap-2">
          <span className="font-bold text-primary tabular-nums">{formatBaht(p.price)}</span>
          {showStock && (
            <span className={cn("text-[11px] text-muted-foreground", soldOut && "text-red-600")}>
              {soldOut ? t.shop.soldOut : `${t.shop.stockLabel} ${p.stockQty} ${p.unit}`}
            </span>
          )}
        </div>
      </div>
      <Stepper
        qty={qty}
        onMinus={() => onStep(p, -1)}
        onPlus={() => onStep(p, 1)}
        minusDisabled={qty === 0}
        plusDisabled={soldOut || (showStock && qty >= p.stockQty)}
        t={t}
      />
    </Card>
  );
}

function ProductGrid({
  view,
  products,
  qty,
  showStock,
  onStep,
  t,
  locale,
}: {
  view: "grid" | "list";
  products: ShopProduct[];
  qty: Record<string, number>;
  showStock: boolean;
  onStep: (product: ShopProduct, delta: number) => void;
  t: Dictionary;
  locale: string;
}) {
  if (products.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">{t.shop.empty}</p>;
  }
  if (view === "list") {
    return (
      <div className="grid gap-2.5 2xl:grid-cols-2">
        {products.map((p) => (
          <ProductRow
            key={p.id}
            product={p}
            qty={qty[p.id] ?? 0}
            showStock={showStock}
            onStep={onStep}
            t={t}
            locale={locale}
          />
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-3 2xl:grid-cols-4">
      {products.map((p) => (
        <ProductCard
          key={p.id}
          product={p}
          qty={qty[p.id] ?? 0}
          showStock={showStock}
          onStep={onStep}
          t={t}
          locale={locale}
        />
      ))}
    </div>
  );
}

/** ค่าที่ใช้แทน "หมวดอื่นๆ" ภายในคอมโพเนนต์ — สินค้าที่ไม่ได้ระบุหมวดจะถูกจัดไว้ตรงนี้
 *  ไม่งั้นจะหาไม่เจอเลยเมื่อเลือกหมวดใดหมวดหนึ่ง */
const UNCATEGORIZED = "__none__";

/** จำนวนการ์ดสูงสุดที่วาดพร้อมกัน — กันหน้าหน่วงตอนสินค้ามีหลักพันรายการ */
const VISIBLE_LIMIT = 60;

/** แท็บหมวดใหญ่แบบแคปซูล — ตัวที่เลือกเป็นชมพูเข้มตัวหนังสือขาว */
const SEGMENT_TAB =
  "h-12 gap-2.5 rounded-full border-0 text-base font-semibold text-foreground/70 " +
  "hover:bg-primary/5 hover:text-foreground " +
  "data-active:bg-primary data-active:text-primary-foreground data-active:shadow-[0_6px_16px_-6px_rgb(236_72_153/0.6)] " +
  "dark:data-active:bg-primary dark:data-active:text-primary-foreground";

/** ลำดับหมวดที่ร้านอยากให้เรียง (เรียงตามการใช้งานจริง ไม่ใช่ตามตัวอักษร)
 *  หมวดที่ไม่อยู่ในลิสต์นี้ต่อท้ายเรียงตามตัวอักษรไทย และ "อื่นๆ" อยู่ท้ายสุดเสมอ */
const CATEGORY_ORDER = [
  "อาหารมื้อหลัก",
  "เบเกอรี่",
  "อาหารทานเล่น",
  "เครื่องดื่มเย็น",
  "เครื่องดื่มปั่น",
  "เครื่องดื่มร้อน",
  "เมนูคริสต์มาส",
];

/** ชื่อสินค้าตามภาษาที่ผู้ใช้เลือก — ยังไม่ได้ตั้งชื่ออังกฤษก็ใช้ชื่อไทยไปก่อน */
function productName(p: ShopProduct, locale: string) {
  return locale === "en" && p.nameEn ? p.nameEn : p.name;
}

/** ไอคอนประจำหมวดอาหาร — หมวดที่ไม่รู้จัก (เช่นหมวดสินค้าสัตว์เลี้ยง) ใช้ป้ายราคาแทน */
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  อาหารมื้อหลัก: Soup,
  เบเกอรี่: Croissant,
  อาหารทานเล่น: Popcorn,
  เครื่องดื่มเย็น: CupSoda,
  เครื่องดื่มปั่น: GlassWater,
  เครื่องดื่มร้อน: Coffee,
  เมนูคริสต์มาส: TreePine,
};

function CategoryChips({
  categories,
  active,
  onChange,
  t,
}: {
  categories: string[];
  active: string | null;
  onChange: (value: string | null) => void;
  t: Dictionary;
}) {
  const { locale } = useI18n();
  const chip = (isActive: boolean) =>
    cn(
      "relative flex shrink-0 items-center gap-2.5 rounded-full py-2 pr-5 pl-2.5 text-sm font-medium transition-colors",
      isActive
        ? "bg-primary text-primary-foreground shadow-[0_6px_16px_-6px_rgb(236_72_153/0.6)]"
        : "bg-card text-foreground shadow-[0_4px_14px_-8px_rgb(236_72_153/0.35)] hover:bg-primary/5"
    );
  const iconBubble = (isActive: boolean) =>
    cn(
      "flex h-8 w-8 items-center justify-center rounded-full",
      isActive ? "bg-white/25 text-white" : "bg-primary/10 text-primary"
    );
  const underline = (isActive: boolean) =>
    isActive && (
      <span className="absolute -bottom-2 left-1/2 h-1 w-7 -translate-x-1/2 rounded-full bg-primary/70" />
    );

  return (
    <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pt-1 pb-3">
      <button type="button" className={chip(active === null)} onClick={() => onChange(null)}>
        <span className={iconBubble(active === null)}>
          <ChefHat className="h-4.5 w-4.5" />
        </span>
        {t.shop.allCategories}
        {underline(active === null)}
      </button>
      {categories.map((c) => {
        const Icon = CATEGORY_ICONS[c] ?? Tag;
        return (
          <button key={c} type="button" className={chip(active === c)} onClick={() => onChange(c)}>
            <span className={iconBubble(active === c)}>
              <Icon className="h-4.5 w-4.5" />
            </span>
            {c === UNCATEGORIZED ? t.shop.otherCategory : catalogLabel(c, locale)}
            {underline(active === c)}
          </button>
        );
      })}
    </div>
  );
}

/** เมนูหนึ่งหมวดใหญ่ (คาเฟ่คน หรือ คาเฟ่สัตว์) — เลือกหมวดย่อยด้านบน แล้วโชว์เฉพาะของในหมวดนั้น
 *  เก็บหมวดที่เลือกไว้แยกกันของใครของมัน สลับแท็บไปมาแล้วไม่รีเซ็ตของอีกฝั่ง */
function MenuSection({
  products,
  qty,
  showStock,
  onStep,
  t,
  locale,
}: {
  products: ShopProduct[];
  qty: Record<string, number>;
  showStock: boolean;
  onStep: (product: ShopProduct, delta: number) => void;
  t: Dictionary;
  locale: string;
}) {
  const [active, setActive] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");

  const categories = useMemo(() => {
    const seen = new Set<string>();
    for (const p of products) seen.add(p.category?.trim() || UNCATEGORIZED);
    const rank = (c: string) => {
      const i = CATEGORY_ORDER.indexOf(c);
      return i === -1 ? CATEGORY_ORDER.length : i;
    };
    return [...seen].sort((a, b) => {
      if (a === UNCATEGORIZED) return 1;
      if (b === UNCATEGORIZED) return -1;
      return rank(a) - rank(b) || a.localeCompare(b, "th");
    });
  }, [products]);

  const matched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (active !== null && (p.category?.trim() || UNCATEGORIZED) !== active) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || (p.nameEn ?? "").toLowerCase().includes(q);
    });
  }, [products, active, query]);

  // ร้านมีสินค้าหลักพันรายการ วาดการ์ดทั้งหมดพร้อมกันจะหน่วงและเลื่อนหาไม่เจออยู่ดี
  // จึงตัดให้เหลือชุดแรกแล้วบอกยอดจริงไว้ ให้พนักงานค้นหา/เลือกหมวดแทนการไล่ดู
  const shown = matched.slice(0, VISIBLE_LIMIT);

  return (
    <>
      <div className="relative mb-4">
        <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.shop.searchPlaceholder}
          className="h-11 rounded-full bg-card pl-11"
        />
      </div>

      {/* มีหมวดเดียวก็ไม่ต้องโชว์แถบให้เลือก ไม่มีอะไรให้กรอง */}
      {categories.length > 1 && (
        <CategoryChips categories={categories} active={active} onChange={setActive} t={t} />
      )}
      {/* ตัวสลับมุมมองอยู่แถวของตัวเอง ชิดขวา ใต้แถบหมวด */}
      <div className="mb-3 flex justify-end">
        <div className="flex gap-1 rounded-full bg-card p-1 shadow-[0_4px_14px_-8px_rgb(236_72_153/0.35)]">
          {(["grid", "list"] as const).map((v) => {
            const Icon = v === "grid" ? LayoutGrid : List;
            return (
              <button
                key={v}
                type="button"
                aria-label={v === "grid" ? t.shop.viewGrid : t.shop.viewList}
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={cn(
                  "flex h-9 w-11 items-center justify-center rounded-full transition-colors",
                  view === v ? "bg-primary text-primary-foreground" : "text-foreground/70 hover:bg-primary/10"
                )}
              >
                <Icon className="h-4.5 w-4.5" />
              </button>
            );
          })}
        </div>
      </div>
      <ProductGrid
        view={view}
        products={shown}
        qty={qty}
        showStock={showStock}
        onStep={onStep}
        t={t}
        locale={locale}
      />
      {matched.length > shown.length && (
        <p className="mt-4 text-center text-sm text-muted-foreground">
          {t.shop.showingCount(shown.length, matched.length)}
        </p>
      )}
    </>
  );
}

function OrderPanel({
  mode,
  lines,
  total,
  locale,
  t,
  stockTracked,
  onStep,
  onRemove,
  onClear,
  onCheckout,
  onAddMore,
}: {
  /** แท็บที่เลือกอยู่ — กำหนดภาพประกอบตอนยังไม่มีรายการ */
  mode: "human" | "pet";
  lines: { product: ShopProduct; quantity: number }[];
  total: number;
  locale: string;
  t: Dictionary;
  stockTracked: Set<string>;
  onStep: (product: ShopProduct, delta: number) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onCheckout: () => void;
  onAddMore: () => void;
}) {
  const empty = lines.length === 0;
  return (
    <aside className="flex flex-col self-start overflow-hidden rounded-3xl border border-border/70 bg-card shadow-[0_6px_24px_-12px_rgb(236_72_153/0.28)] md:sticky md:top-20 md:min-h-[calc(100vh-9rem)] xl:top-4">
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <div className="flex items-center gap-2.5 text-lg font-bold">
          <ShoppingCart className="h-6 w-6 text-primary" />
          {t.shop.orderList}
        </div>
        <button
          type="button"
          aria-label={t.shop.clearSelection}
          disabled={empty}
          onClick={onClear}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary transition-colors hover:bg-primary/20 disabled:opacity-40"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      <div className="min-h-64 flex-1 px-4">
        {empty ? (
          <div className="flex flex-col items-center px-2 py-6 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={mode === "human" ? "/images/food-human.webp" : "/images/food-pets.webp"}
              alt=""
              className="h-40 w-auto"
            />
            <div className="mt-3 font-bold">{t.shop.orderEmptyTitle}</div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {t.shop.orderEmptyHint}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {lines.map((l) => (
              <div key={l.product.id} className="flex gap-3 py-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary/8">
                  {l.product.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={l.product.imageUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-primary/30" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-sm leading-tight font-semibold">
                    {productName(l.product, locale)}
                  </div>
                  <div className="text-xs font-semibold text-primary tabular-nums">
                    {formatBaht(l.product.price)}
                  </div>
                  <Stepper
                    qty={l.quantity}
                    onMinus={() => onStep(l.product, -1)}
                    onPlus={() => onStep(l.product, 1)}
                    plusDisabled={stockTracked.has(l.product.id) && l.quantity >= l.product.stockQty}
                    t={t}
                    className="w-fit"
                  />
                </div>
                <div className="flex shrink-0 flex-col items-end justify-between">
                  <button
                    type="button"
                    aria-label={t.shop.removeItem}
                    onClick={() => onRemove(l.product.id)}
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-muted-foreground transition-colors hover:text-destructive"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-semibold tabular-nums">
                    {formatBaht(l.product.price * l.quantity)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-2 space-y-3 bg-primary/5 px-5 py-4">
        <div className="flex items-baseline justify-between">
          <span className="text-sm font-medium text-primary/80">{t.shop.orderTotal}</span>
          <span className="text-3xl font-bold text-primary tabular-nums">{formatBaht(total)}</span>
        </div>
        <Button
          size="lg"
          disabled={empty}
          onClick={onCheckout}
          className="h-12 w-full justify-between rounded-full px-5 text-base font-bold"
        >
          <span className="flex items-center gap-2.5">
            <CreditCard className="h-5 w-5" /> {t.shop.payNow}
          </span>
          <ChevronRight className="h-5 w-5" />
        </Button>
        {!empty && (
          <Button
            variant="outline"
            onClick={onAddMore}
            className="h-11 w-full rounded-full border-primary/30 text-primary"
          >
            <CirclePlus className="h-4.5 w-4.5" /> {t.shop.addMore}
          </Button>
        )}
      </div>
    </aside>
  );
}

/** เมนูสั่งของหน้าร้าน — การ์ดสินค้าพร้อมปุ่มเพิ่ม/ลดจำนวน
 *  จำนวนที่เลือกเก็บไว้ที่ระดับนี้ (ไม่ใช่ในแต่ละแท็บ) จะได้สลับหมวดแล้วของที่เลือกไว้ไม่หาย */
export function ShopMenu({
  defaultTab = "human",
  header,
  humanProducts,
  petProducts,
}: {
  defaultTab?: "human" | "pet";
  /** หัวหน้า — วางไว้ในคอลัมน์ซ้ายเพื่อให้แผงรายการสั่งซื้อฝั่งขวาเริ่มบนสุดของหน้าเหมือนมอค */
  header?: ReactNode;
  humanProducts: ShopProduct[];
  petProducts: ShopProduct[];
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [billOpen, setBillOpen] = useState(false);
  const [tab, setTab] = useState<"human" | "pet">(defaultTab);
  const menuTop = useRef<HTMLDivElement>(null);
  const [isPending, startTransition] = useTransition();

  const summary = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const p of [...humanProducts, ...petProducts]) {
      const n = qty[p.id] ?? 0;
      count += n;
      total += n * p.price;
    }
    return { count, total };
  }, [humanProducts, petProducts, qty]);

  // ของคนไม่นับสต็อก จึงกดเพิ่มได้ไม่จำกัด ส่วนของสัตว์กดได้ไม่เกินจำนวนคงเหลือ
  const stockTracked = useMemo(() => new Set(petProducts.map((p) => p.id)), [petProducts]);

  /** เอาออกจากรายการที่เลือกทั้งตัว — เร็วกว่ากดลบทีละชิ้นตอนสั่งไว้หลายชิ้น */
  function removeLine(id: string) {
    setQty((prev) => ({ ...prev, [id]: 0 }));
  }

  function step(p: ShopProduct, delta: number) {
    setQty((prev) => {
      const raw = Math.max((prev[p.id] ?? 0) + delta, 0);
      const next = stockTracked.has(p.id) ? Math.min(raw, Math.max(p.stockQty, 0)) : raw;
      return { ...prev, [p.id]: next };
    });
  }

  const selectedLines = [...humanProducts, ...petProducts]
    .map((p) => ({ product: p, quantity: qty[p.id] ?? 0 }))
    .filter((l) => l.quantity > 0);

  function openBill(paymentMethod: "CASH" | "PROMPTPAY") {
    startTransition(async () => {
      const res = await createShopOrder({
        items: selectedLines.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
        paymentMethod,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message);
      setQty({});
      setBillOpen(false);
      // เงินสด = ปิดบิลแล้ว พาไปหน้าใบเสร็จให้ปริ้นต่อได้เลย
      // พร้อมเพย์ = ต้องรอสแกนจ่าย พาไปหน้าออเดอร์เพื่อดู QR และยืนยันสลิป
      router.push(paymentMethod === "CASH" ? `/print/orders/${res.orderId}` : `/orders/${res.orderId}`);
    });
  }

  return (
    <>
      {/* ซ้าย = เมนูอาหาร, ขวา = รายการสั่งซื้อ (จอเล็กวางต่อท้าย) */}
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_17rem] lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div ref={menuTop} className="min-w-0 scroll-mt-4">
          {header}
          <Tabs value={tab} onValueChange={(v) => setTab(v === "pet" ? "pet" : "human")}>
            {/* เลือกหมวดใหญ่ (คน/สัตว์เลี้ยง) เป็นแคปซูลกว้าง กดง่ายบนแท็บเล็ต */}
            <div className="relative mb-5 max-w-[52rem]">
              <TabsList className="relative grid h-auto w-full grid-cols-2 gap-1 rounded-full bg-card p-1.5 shadow-[0_6px_24px_-12px_rgb(236_72_153/0.35)] group-data-horizontal/tabs:h-auto">
                <TabsTrigger value="human" className={SEGMENT_TAB}>
                  <User className="size-5" />
                  {t.shop.forHuman}
                </TabsTrigger>
                <TabsTrigger value="pet" className={SEGMENT_TAB}>
                  <PawPrint className="size-5" />
                  {t.shop.forPet}
                </TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="human" className="mt-4">
              <MenuSection
                products={humanProducts}
                qty={qty}
                showStock={false}
                onStep={step}
                t={t}
                locale={locale}
              />
            </TabsContent>
            <TabsContent value="pet" className="mt-4">
              <MenuSection
                products={petProducts}
                qty={qty}
                showStock
                onStep={step}
                t={t}
                locale={locale}
              />
            </TabsContent>
          </Tabs>
        </div>

        <OrderPanel
          mode={tab}
          lines={selectedLines}
          total={summary.total}
          locale={locale}
          t={t}
          stockTracked={stockTracked}
          onStep={step}
          onRemove={removeLine}
          onClear={() => setQty({})}
          onCheckout={() => setBillOpen(true)}
          onAddMore={() => menuTop.current?.scrollIntoView({ behavior: "smooth" })}
        />
      </div>

      {/* เปิดบิล — สรุปรายการแล้วเลือกวิธีรับเงิน */}
      <Dialog open={billOpen} onOpenChange={setBillOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.shop.billTitle}</DialogTitle>
          </DialogHeader>

          <div className="max-h-64 space-y-1.5 overflow-y-auto text-sm">
            {selectedLines.map((l) => (
              <div key={l.product.id} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate">
                  {productName(l.product, locale)}
                  <span className="text-muted-foreground">
                    {" "}
                    x{l.quantity} {l.product.unit}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums">
                  {formatBaht(l.product.price * l.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-baseline justify-between border-t pt-3">
            <span className="font-medium">{t.shop.billTotal}</span>
            <span className="text-xl font-semibold tabular-nums">{formatBaht(summary.total)}</span>
          </div>

          <DialogFooter>
            <Button variant="outline" disabled={isPending} onClick={() => openBill("PROMPTPAY")}>
              {isPending && <Loader2 className="animate-spin" />}
              {t.shop.payPromptpay}
            </Button>
            <Button disabled={isPending} onClick={() => openBill("CASH")}>
              {isPending && <Loader2 className="animate-spin" />}
              {t.shop.payCash}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
