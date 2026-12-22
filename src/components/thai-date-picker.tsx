"use client";

import * as React from "react";
import { Popover } from "@base-ui/react/popover";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import type { Locale } from "@/i18n/config";
import { useI18n } from "@/components/i18n-provider";
import { todayThaiStr } from "@/lib/slots";
import { cn } from "@/lib/utils";

const THAI_MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

const EN_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const THAI_WEEKDAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const EN_WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const pad2 = (n: number) => String(n).padStart(2, "0");

function parseIso(str?: string): { y: number; m: number; d: number } | null {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const [y, m, d] = str.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

function toIso(y: number, m: number, d: number): string {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function firstWeekday(y: number, m: number): number {
  return new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
}

function formatDisplay(str: string | undefined, th: boolean): string {
  const p = parseIso(str);
  if (!p) return "";
  const year = th ? p.y + 543 : p.y;
  return `${pad2(p.d)}/${pad2(p.m)}/${year}`;
}

export interface ThaiDatePickerProps {
  /** ISO YYYY-MM-DD or empty string */
  value?: string;
  /** Uncontrolled initial ISO YYYY-MM-DD */
  defaultValue?: string;
  /** Emits ISO YYYY-MM-DD (or "" when cleared) */
  onChange?: (value: string) => void;
  /** Optional form field name (renders hidden input) */
  name?: string;
  id?: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  required?: boolean;
  clearable?: boolean;
  placeholder?: string;
  className?: string;
  locale?: Locale;
  align?: "start" | "center" | "end";
  /** Custom trigger body (replaces default date text + icon) */
  triggerContent?: React.ReactNode;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
}

export function ThaiDatePicker({
  value,
  defaultValue = "",
  onChange,
  name,
  id,
  min,
  max,
  disabled,
  required,
  clearable,
  placeholder,
  className,
  locale: localeProp,
  align = "start",
  triggerContent,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
}: ThaiDatePickerProps) {
  const i18n = useI18n();
  const locale = localeProp ?? i18n.locale;
  const th = locale === "th";

  const isControlled = value !== undefined;
  const [internal, setInternal] = React.useState(defaultValue);
  const currentValue = isControlled ? value : internal;

  const todayStr = todayThaiStr();
  const todayParts = parseIso(todayStr)!;
  const selectedParts = parseIso(currentValue);

  const [open, setOpen] = React.useState(false);
  const [view, setView] = React.useState<{ y: number; m: number }>(() =>
    selectedParts ? { y: selectedParts.y, m: selectedParts.m } : { y: todayParts.y, m: todayParts.m }
  );

  function handleOpenChange(nextOpen: boolean) {
    if (disabled && nextOpen) return;
    if (nextOpen) {
      const target = parseIso(currentValue) ?? parseIso(todayThaiStr())!;
      setView({ y: target.y, m: target.m });
    }
    setOpen(nextOpen);
  }

  function commit(next: string) {
    if (!isControlled) setInternal(next);
    onChange?.(next);
    setOpen(false);
  }

  function shiftMonth(delta: number) {
    setView((prev) => {
      const d = new Date(Date.UTC(prev.y, prev.m - 1 + delta, 1));
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 };
    });
  }

  const totalDays = daysInMonth(view.y, view.m);
  const blanks = firstWeekday(view.y, view.m);
  const months = th ? THAI_MONTHS : EN_MONTHS;
  const weekdays = th ? THAI_WEEKDAYS : EN_WEEKDAYS;

  const minParts = parseIso(min);
  const maxParts = parseIso(max);
  const minYear = Math.min(minParts ? minParts.y : todayParts.y - 30, view.y, todayParts.y - 30);
  const maxYear = Math.max(maxParts ? maxParts.y : todayParts.y + 5, view.y, todayParts.y + 5);
  const years: number[] = [];
  for (let y = maxYear; y >= minYear; y--) years.push(y);

  const canSelectToday = (!min || todayStr >= min) && (!max || todayStr <= max);
  const showClear = (clearable ?? !required) && Boolean(currentValue);
  const display = formatDisplay(currentValue, th);
  const fallbackPlaceholder = placeholder ?? (th ? "วว/ดด/ปปปป" : "DD/MM/YYYY");

  return (
    <div className={cn("relative inline-flex min-w-0", !triggerContent && "w-full", className && /\bw-/.test(className) && "w-auto")}>
      {name && <input type="hidden" name={name} value={currentValue} />}
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={currentValue}
          onChange={() => {}}
          className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
        />
      )}
      <Popover.Root open={open} onOpenChange={handleOpenChange}>
        <Popover.Trigger
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          className={cn(
            triggerContent
              ? "inline-flex items-center outline-none disabled:pointer-events-none disabled:opacity-50"
              : "flex h-8 w-full min-w-0 items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent px-2.5 py-1 text-left text-base whitespace-nowrap transition-colors outline-none hover:bg-accent/30 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80",
            className
          )}
        >
          {triggerContent ?? (
            <>
              <span className={cn("truncate tabular-nums", !display && "text-muted-foreground")}>
                {display || fallbackPlaceholder}
              </span>
              <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
            </>
          )}
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Positioner side="bottom" align={align} sideOffset={6} className="isolate z-50 outline-none">
            <Popover.Popup className="z-50 w-[308px] rounded-2xl border border-pink-100 bg-popover p-3 text-popover-foreground shadow-lg ring-1 ring-foreground/5 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 dark:border-border">
              {/* Header: Prev / Month + Buddhist Year selects / Next */}
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label={th ? "เดือนก่อนหน้า" : "Previous month"}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <div className="flex min-w-0 items-center gap-1.5">
                  <select
                    aria-label={th ? "เลือกเดือน" : "Select month"}
                    value={view.m}
                    onChange={(e) => setView((v) => ({ ...v, m: Number(e.target.value) }))}
                    className="h-7 max-w-[120px] cursor-pointer rounded-md bg-transparent px-1.5 text-sm font-semibold text-foreground outline-none hover:bg-accent focus:bg-accent"
                  >
                    {months.map((label, idx) => (
                      <option key={label} value={idx + 1} className="bg-popover text-popover-foreground">
                        {label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={th ? "เลือกปี พ.ศ." : "Select year"}
                    value={view.y}
                    onChange={(e) => setView((v) => ({ ...v, y: Number(e.target.value) }))}
                    className="h-7 cursor-pointer rounded-md bg-transparent px-1.5 text-sm font-semibold tabular-nums text-foreground outline-none hover:bg-accent focus:bg-accent"
                  >
                    {years.map((y) => (
                      <option key={y} value={y} className="bg-popover text-popover-foreground">
                        {th ? y + 543 : y}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label={th ? "เดือนถัดไป" : "Next month"}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {/* Weekday labels */}
              <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-medium text-muted-foreground">
                {weekdays.map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>

              {/* Days grid */}
              <div className="grid grid-cols-7 gap-0.5">
                {Array.from({ length: blanks }, (_, i) => (
                  <div key={`b-${i}`} />
                ))}
                {Array.from({ length: totalDays }, (_, i) => i + 1).map((day) => {
                  const iso = toIso(view.y, view.m, day);
                  const isDisabled = Boolean((min && iso < min) || (max && iso > max));
                  const isSelected = iso === currentValue;
                  const isToday = iso === todayStr;

                  return (
                    <button
                      key={day}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => commit(iso)}
                      className={cn(
                        "relative flex h-8 w-full items-center justify-center rounded-lg text-sm tabular-nums transition-colors",
                        isDisabled && "cursor-not-allowed text-muted-foreground/35",
                        !isDisabled && !isSelected && "hover:bg-accent hover:text-accent-foreground",
                        isToday && !isSelected && "font-semibold text-primary ring-1 ring-primary/35",
                        isSelected && "bg-primary font-semibold text-primary-foreground shadow-xs"
                      )}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              {/* Footer */}
              {(canSelectToday || showClear) && (
                <div className="mt-2.5 flex items-center justify-between border-t border-border/60 pt-2">
                  {canSelectToday ? (
                    <button
                      type="button"
                      onClick={() => commit(todayStr)}
                      className="rounded-md px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
                    >
                      {th ? "วันนี้" : "Today"}
                    </button>
                  ) : (
                    <span />
                  )}
                  {showClear && (
                    <button
                      type="button"
                      onClick={() => commit("")}
                      className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      {th ? "ล้าง" : "Clear"}
                    </button>
                  )}
                </div>
              )}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
