"use client";

import * as React from "react";
import { Popover } from "@base-ui/react/popover";
import { CalendarDays } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import {
  CalendarMonthNav,
  type CalendarView,
  EN_WEEKDAYS,
  THAI_WEEKDAYS,
  daysInMonth,
  firstWeekday,
  formatDisplay,
  parseIso,
  toIso,
} from "@/components/thai-date-picker";
import { addDaysThai, todayThaiStr } from "@/lib/slots";
import { cn } from "@/lib/utils";

export interface DateRangeValue {
  /** ISO YYYY-MM-DD */
  from: string;
  /** ISO YYYY-MM-DD (วันเดียว = เท่ากับ from) */
  to: string;
}

/** รอให้หยุดกดเลื่อนเดือนก่อนค่อยค้นหา — กดรัวหลายเดือนจะค้นหาครั้งเดียวที่เดือนสุดท้าย */
const MONTH_APPLY_DELAY_MS = 350;

const wholeMonth = ({ y, m }: CalendarView): DateRangeValue => ({
  from: toIso(y, m, 1),
  to: toIso(y, m, daysInMonth(y, m)),
});

/** เลือกช่วงวันที่ในปฏิทินเดียว (พ.ศ.): กดวันเริ่มต้นแล้วกดวันสิ้นสุด — ครบสองวันแล้วส่งค่าและปิดให้เลย
 * กดวันสิ้นสุดก่อนวันเริ่มต้นได้ ระบบสลับให้ · ดูวันเดียวใช้ปุ่มด้านล่างหรือกดวันเดิมซ้ำ
 * เปลี่ยนเดือน/ปี = ใช้ช่วงทั้งเดือนนั้นทันที (ปฏิทินเปิดค้างไว้ให้เลือกวันต่อได้)
 * ยกเว้นตอนเลือกวันเริ่มต้นไว้แล้ว เปลี่ยนเดือนเพื่อไปเลือกวันสิ้นสุดของเดือนอื่น */
export function ThaiDateRangePicker({
  from: fromProp,
  to: toProp,
  onChange,
  className,
  align = "start",
  "aria-label": ariaLabel,
}: DateRangeValue & {
  onChange: (value: DateRangeValue) => void;
  className?: string;
  align?: "start" | "center" | "end";
  "aria-label"?: string;
}) {
  const { locale } = useI18n();
  const th = locale === "th";
  const today = todayThaiStr();

  // แสดงช่วงที่เพิ่งเลือกทันทีโดยไม่ต้องรอหน้าโหลดเสร็จ แล้วยึดค่าจริงเมื่อ props เปลี่ยน
  const [props, setProps] = React.useState({ from: fromProp, to: toProp });
  const [current, setCurrent] = React.useState<DateRangeValue>(props);
  if (props.from !== fromProp || props.to !== toProp) {
    setProps({ from: fromProp, to: toProp });
    setCurrent({ from: fromProp, to: toProp });
  }
  const { from, to } = current;

  const monthTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  React.useEffect(() => () => clearTimeout(monthTimer.current), []);

  const [open, setOpen] = React.useState(false);
  const [view, setView] = React.useState<CalendarView>(() => parseIso(to) ?? parseIso(today)!);
  /** วันแรกที่กดไว้ระหว่างรอเลือกวันที่สอง */
  const [draft, setDraft] = React.useState<string | null>(null);
  const [hover, setHover] = React.useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    if (next) {
      const target = parseIso(to) ?? parseIso(today)!;
      setView({ y: target.y, m: target.m });
    }
    setDraft(null);
    setHover(null);
    setOpen(next);
  }

  function commit(a: string, b: string) {
    clearTimeout(monthTimer.current);
    const next = a <= b ? { from: a, to: b } : { from: b, to: a };
    setCurrent(next);
    onChange(next);
    handleOpenChange(false);
  }

  function changeMonth(next: CalendarView) {
    setView(next);
    setHover(null);
    if (draft) return;
    const range = wholeMonth(next);
    setCurrent(range);
    clearTimeout(monthTimer.current);
    monthTimer.current = setTimeout(() => onChange(range), MONTH_APPLY_DELAY_MS);
  }

  function pick(iso: string) {
    if (draft) commit(draft, iso);
    else {
      setDraft(iso);
      setHover(null);
    }
  }

  // ช่วงที่ระบายสี: ระหว่างเลือก = จากวันแรกถึงวันที่ชี้อยู่ · ปกติ = ช่วงที่ใช้อยู่
  const other = draft ? (hover ?? draft) : to;
  const anchor = draft ?? from;
  const [lo, hi] = anchor <= other ? [anchor, other] : [other, anchor];

  const blanks = firstWeekday(view.y, view.m);
  const totalDays = daysInMonth(view.y, view.m);
  const display = from === to ? formatDisplay(from, th) : `${formatDisplay(from, th)} – ${formatDisplay(to, th)}`;

  const shortcuts = [
    { label: th ? "วันนี้" : "Today", from: today, to: today },
    { label: th ? "7 วันล่าสุด" : "Last 7 days", from: addDaysThai(today, -6), to: today },
    { label: th ? "30 วันล่าสุด" : "Last 30 days", from: addDaysThai(today, -29), to: today },
    { label: th ? "เดือนนี้" : "This month", ...wholeMonth(parseIso(today)!) },
  ];

  return (
    <div className="relative inline-flex min-w-0">
      <Popover.Root open={open} onOpenChange={handleOpenChange}>
        <Popover.Trigger
          type="button"
          aria-label={`${ariaLabel ?? (th ? "ช่วงวันที่" : "Date range")}: ${display}`}
          className={cn(
            "flex h-8 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-transparent px-2.5 py-1 text-left text-base whitespace-nowrap transition-colors outline-none hover:bg-accent/30 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30",
            className
          )}
        >
          <span className="truncate tabular-nums">{display}</span>
          <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Positioner side="bottom" align={align} sideOffset={6} className="isolate z-50 outline-none">
            <Popover.Popup className="z-50 w-[320px] max-w-[calc(100vw-16px)] rounded-2xl border border-pink-100 bg-popover p-3 text-popover-foreground shadow-lg ring-1 ring-foreground/5 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 dark:border-border">
              <CalendarMonthNav view={view} onViewChange={changeMonth} th={th} />

              <p aria-live="polite" className="mb-1.5 text-center text-xs text-muted-foreground">
                {draft
                  ? th
                    ? `เริ่ม ${formatDisplay(draft, th)} · เลือกวันสิ้นสุด`
                    : `From ${formatDisplay(draft, th)} · pick the end date`
                  : th
                    ? "เลือกวันเริ่มต้น แล้วเลือกวันสิ้นสุด"
                    : "Pick the start date, then the end date"}
              </p>

              <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-medium text-muted-foreground">
                {(th ? THAI_WEEKDAYS : EN_WEEKDAYS).map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-y-0.5" onPointerLeave={() => setHover(null)}>
                {Array.from({ length: blanks }, (_, i) => (
                  <div key={`b-${i}`} />
                ))}
                {Array.from({ length: totalDays }, (_, i) => i + 1).map((day) => {
                  const iso = toIso(view.y, view.m, day);
                  const inRange = iso >= lo && iso <= hi;
                  const isEnd = iso === lo || iso === hi;
                  const col = (blanks + day - 1) % 7;

                  return (
                    <div
                      key={day}
                      className={cn(
                        inRange && lo !== hi && "bg-primary/12",
                        (iso === lo || col === 0 || day === 1) && "rounded-l-lg",
                        (iso === hi || col === 6 || day === totalDays) && "rounded-r-lg"
                      )}
                    >
                      <button
                        type="button"
                        aria-pressed={inRange}
                        aria-label={formatDisplay(iso, th)}
                        onClick={() => pick(iso)}
                        // แสดงตัวอย่างช่วงตอนเลื่อนเมาส์เท่านั้น จอสัมผัสไม่มีจังหวะ "ชี้"
                        onPointerEnter={(e) => draft && e.pointerType === "mouse" && setHover(iso)}
                        className={cn(
                          "flex h-9 w-full items-center justify-center rounded-lg text-sm tabular-nums transition-colors",
                          !isEnd && "hover:bg-accent hover:text-accent-foreground",
                          iso === today && !isEnd && "font-semibold text-primary ring-1 ring-primary/35 ring-inset",
                          isEnd && "bg-primary font-semibold text-primary-foreground shadow-xs"
                        )}
                      >
                        {day}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="mt-2.5 flex min-h-9 items-center justify-between gap-1 border-t border-border/60 pt-2">
                {draft ? (
                  <button
                    type="button"
                    onClick={() => commit(draft, draft)}
                    className="mx-auto rounded-md px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
                  >
                    {th ? `ดูแค่วันที่ ${formatDisplay(draft, th)}` : `Only ${formatDisplay(draft, th)}`}
                  </button>
                ) : (
                  shortcuts.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => commit(s.from, s.to)}
                      className={cn(
                        "rounded-md px-1.5 py-1 text-xs font-medium whitespace-nowrap text-primary transition-colors hover:bg-primary/10",
                        s.from === from && s.to === to && "bg-primary/10"
                      )}
                    >
                      {s.label}
                    </button>
                  ))
                )}
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
