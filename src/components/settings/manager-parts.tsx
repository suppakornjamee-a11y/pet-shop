"use client";

import { useRef, type ReactNode } from "react";
import { Loader2, Pencil, Plus, Save, Search, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { tableBarClass, tableCardClass } from "@/components/table-styles";
import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export { cellClass, headClass, rowClass, stickyHeaderClass } from "@/components/table-styles";

/** ชิ้นส่วนที่หน้าตั้งค่า (บริการ / ที่พัก / ร้านอาหาร / ผู้ใช้งาน / สาขา) ใช้ร่วมกัน ให้ทุกหน้าหน้าตาและพฤติกรรมเหมือนกัน */

export const fieldClass = "h-11 rounded-xl border-pink-200/80 bg-white dark:border-border dark:bg-background";
export const headerSelectClass =
  "h-10! w-[136px] rounded-full border-pink-200/80 bg-white px-4 dark:border-border dark:bg-background";

/** ปุ่มกรองแบบเม็ดยาเหนือตาราง พร้อมจำนวน */
export function FilterPills<T extends string>({
  items,
  value,
  onChange,
}: {
  items: { key: T; label: string; count: number }[];
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <div className="mb-6 flex flex-wrap gap-2">
      {items.map((x) => (
        <button
          key={x.key}
          type="button"
          aria-pressed={value === x.key}
          onClick={() => onChange(x.key)}
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors",
            value === x.key
              ? "border-transparent bg-gradient-to-r from-[#f05294] to-[#e1307c] font-semibold text-white shadow-sm"
              : "border-pink-100/90 bg-white font-medium text-foreground/75 hover:bg-pink-50 hover:text-[#e1307c] dark:border-border dark:bg-card dark:hover:bg-pink-500/15 dark:hover:text-pink-300"
          )}
        >
          {x.label}
          <span className="text-xs tabular-nums">{x.count}</span>
        </button>
      ))}
    </div>
  );
}

/** การ์ดตาราง: หัวชมพู (ชื่อ + เครื่องมือ) แล้วตามด้วยตารางกับท้ายตาราง */
export function ManagerCard({
  title,
  tools,
  footer,
  children,
}: {
  title: string;
  tools: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={tableCardClass}>
      <div className={cn(tableBarClass, "flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between")}>
        <h1 className="shrink-0 text-xl font-bold text-foreground">{title}</h1>
        <div className="flex w-full flex-wrap items-center gap-2.5 lg:w-auto lg:flex-nowrap">{tools}</div>
      </div>
      <div className="@container px-3 pt-4 sm:px-4">{children}</div>
      {footer}
    </div>
  );
}

export function SearchBox({
  value,
  label,
  onChange,
}: {
  value: string;
  label: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative min-w-[180px] flex-1 lg:w-[250px] xl:w-[340px]">
      <Search className="absolute top-1/2 left-4 h-4.5 w-4.5 -translate-y-1/2 text-muted-foreground/70" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className="h-10 rounded-full border-pink-200/80 bg-white pr-4 pl-11 shadow-none dark:border-border dark:bg-background"
      />
    </div>
  );
}

export type StatusFilter = "all" | "active" | "inactive";

export function StatusSelect({
  value,
  onChange,
}: {
  value: StatusFilter;
  onChange: (value: StatusFilter) => void;
}) {
  const { t } = useI18n();
  const labels: Record<StatusFilter, string> = {
    all: t.settings.shared.statusAll,
    active: t.settings.shared.active,
    inactive: t.common.inactive,
  };
  return (
    <Select value={value} onValueChange={(v) => onChange((v as StatusFilter) ?? "all")} items={labels}>
      <SelectTrigger aria-label={t.common.status} className={headerSelectClass}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {(Object.keys(labels) as StatusFilter[]).map((k) => (
          <SelectItem key={k} value={k}>
            {labels[k]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#f05294] to-[#e1307c] px-5 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(225,48,124,0.25)] transition-opacity hover:opacity-90"
    >
      <Plus className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );
}

export function StatusPill({ active }: { active: boolean }) {
  const { t } = useI18n();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap",
        active
          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
      )}
    >
      <span aria-hidden className={cn("h-2 w-2 rounded-full", active ? "bg-emerald-500" : "bg-slate-400")} />
      {active ? t.settings.shared.active : t.common.inactive}
    </span>
  );
}

/** ปุ่มแก้ไขท้ายแถว — ตารางแคบเหลือแค่ไอคอน */
export function RowEditButton({ name, onClick }: { name: string; onClick: () => void }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${t.common.edit} ${name}`}
      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-pink-200 bg-pink-50/60 px-3.5 text-xs font-medium whitespace-nowrap text-[#e1307c] transition-colors hover:bg-pink-100 dark:border-pink-500/30 dark:bg-pink-500/10 dark:text-pink-300 dark:hover:bg-pink-500/20"
    >
      <Pencil className="h-3.5 w-3.5 @max-[56rem]:h-4 @max-[56rem]:w-4" aria-hidden />
      <span className="@max-[56rem]:sr-only">{t.common.edit}</span>
    </button>
  );
}

const choiceClass = (on: boolean) =>
  cn(
    "h-11 rounded-xl border px-1 text-sm font-medium transition-colors",
    on
      ? "border-primary bg-primary text-primary-foreground"
      : "border-pink-200/80 bg-white hover:bg-pink-50 dark:border-border dark:bg-background dark:hover:bg-muted"
  );

/** ปุ่มเลือกหนึ่งอย่างเรียงกัน — กดครั้งเดียวจบ ไม่ต้องเปิดรายการ */
export function ChoiceButtons<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{label}</p>
      <div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={choiceClass(value === o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** ปุ่มเปิด/ปิดหลายอย่างเรียงกัน — เลือกพร้อมกันได้หลายปุ่ม */
export function ToggleButtons({
  label,
  options,
}: {
  label: string;
  options: { label: string; on: boolean; onChange: (on: boolean) => void }[];
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{label}</p>
      <div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-2">
        {options.map((o) => (
          <button
            key={o.label}
            type="button"
            aria-pressed={o.on}
            onClick={() => o.onChange(!o.on)}
            className={choiceClass(o.on)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SwitchGroup({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-pink-100 rounded-2xl border border-pink-200/70 dark:divide-border dark:border-border">
      {children}
    </div>
  );
}

export function SwitchRow({
  title,
  hint,
  checked,
  onChange,
}: {
  title: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={title} />
    </label>
  );
}

/** แผงเพิ่ม/แก้ไขด้านขวา — ปุ่มบันทึกกับลบตรึงไว้ล่างสุด เห็นตลอดแม้ฟอร์มยาวเกินจอ */
export function EditPanel({
  open,
  onOpenChange,
  title,
  pending,
  canSave,
  onSave,
  deleteLabel,
  onDelete,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  pending: boolean;
  canSave: boolean;
  onSave: () => void;
  deleteLabel?: string;
  /** ไม่ส่งมา = กำลังเพิ่มรายการใหม่ ไม่มีปุ่มลบ */
  onDelete?: () => Promise<void>;
  children: ReactNode;
}) {
  const { t } = useI18n();
  /** กล่องยืนยันลบเปิดทับอยู่ — การกดในกล่องนั้นต้องไม่ไปปิดแผงแก้ไข */
  const confirming = useRef(false);

  async function handleDelete() {
    confirming.current = true;
    try {
      await onDelete?.();
    } finally {
      confirming.current = false;
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => (next || (!confirming.current && !pending)) && onOpenChange(next)}>
      <SheetContent className="gap-0 overflow-hidden data-[side=right]:w-full sm:rounded-l-3xl data-[side=right]:sm:w-[440px] data-[side=right]:sm:max-w-[440px]">
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 sm:p-6">
            <SheetTitle className="pr-10 text-xl font-bold">{title}</SheetTitle>
            {children}
          </div>
          <div className="flex items-center gap-2 border-t border-pink-100 px-5 py-3.5 sm:px-6 dark:border-border">
            {onDelete && (
              <Button
                type="button"
                variant="ghost"
                disabled={pending}
                onClick={handleDelete}
                className="h-11 rounded-full px-4 text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 />
                {deleteLabel}
              </Button>
            )}
            <Button type="submit" disabled={pending || !canSave} className="h-11 flex-1 rounded-full text-base">
              {pending ? <Loader2 className="animate-spin" /> : <Save />}
              {t.common.save}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
