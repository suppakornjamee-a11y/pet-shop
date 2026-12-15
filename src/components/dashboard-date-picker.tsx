"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronDown } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { toThaiDateStr } from "@/lib/slots";

/**
 * ปุ่มวันที่ทรงแคปซูล — กดแล้วเปิดตัวเลือกวันที่ของเบราว์เซอร์ (input date ซ่อนอยู่ข้างใต้)
 * label ต้องจัดรูปจากฝั่งเซิร์ฟเวอร์ — ICU ของ Node กับเบราว์เซอร์ย่อชื่อวันภาษาไทยไม่เหมือนกัน (จ. / จันทร์) ทำให้ hydrate ไม่ตรง
 */
export function DashboardDatePicker({ value, label }: { value: string; label: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex items-center gap-2">
      {value !== toThaiDateStr(new Date()) && (
        <Button variant="outline" size="sm" className="rounded-full" onClick={() => router.push("/")}>
          {t.calendar.todayLabel}
        </Button>
      )}
      <div className="relative">
        <button
          type="button"
          onClick={() => inputRef.current?.showPicker()}
          className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-2.5 text-[15px] font-medium shadow-sm transition-colors hover:bg-accent/30"
        >
          <CalendarDays className="h-5 w-5 text-foreground/70" />
          {label}
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        </button>
        <input
          ref={inputRef}
          type="date"
          value={value}
          onChange={(e) => e.target.value && router.push(`/?date=${e.target.value}`)}
          tabIndex={-1}
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-0"
        />
      </div>
    </div>
  );
}
