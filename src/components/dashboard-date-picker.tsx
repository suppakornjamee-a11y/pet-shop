"use client";

import { useRouter } from "next/navigation";
import { CalendarDays, ChevronDown } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { ThaiDatePicker } from "@/components/thai-date-picker";
import { toThaiDateStr } from "@/lib/slots";

/**
 * ปุ่มวันที่ทรงแคปซูล — กดแล้วเปิดปฏิทิน พ.ศ.
 * label ต้องจัดรูปจากฝั่งเซิร์ฟเวอร์ — ICU ของ Node กับเบราว์เซอร์ย่อชื่อวันภาษาไทยไม่เหมือนกัน (จ. / จันทร์) ทำให้ hydrate ไม่ตรง
 */
export function DashboardDatePicker({ value, label }: { value: string; label: string }) {
  const { t } = useI18n();
  const router = useRouter();

  return (
    <div className="flex items-center gap-2">
      {value !== toThaiDateStr(new Date()) && (
        <Button variant="outline" size="sm" className="rounded-full" onClick={() => router.push("/")}>
          {t.calendar.todayLabel}
        </Button>
      )}
      <ThaiDatePicker
        value={value}
        onChange={(v) => v && router.push(`/?date=${v}`)}
        clearable={false}
        align="end"
        className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-2.5 text-[15px] font-medium shadow-sm transition-colors hover:bg-accent/30"
        triggerContent={
          <>
            <CalendarDays className="h-5 w-5 text-foreground/70" />
            {label}
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          </>
        }
      />
    </div>
  );
}
