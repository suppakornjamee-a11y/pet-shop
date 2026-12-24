"use client";

import { useRouter } from "next/navigation";
import { ThaiDatePicker } from "@/components/thai-date-picker";

/**
 * ตัวเลือกวันที่ทรงแคปซูลบนแถบด้านบนของหน้าปฏิทินจองอาบน้ำ / บริการอื่นๆ / Pet Taxi
 * ใช้ ThaiDatePicker ตัวเดียวกับหน้าประวัติจองอาบน้ำ (สไตล์แคปซูลเดียวกัน)
 * เลือกวันแล้วไปที่วันนั้น (และเดือนของวันนั้น) โดยคงพารามิเตอร์อื่นไว้
 */
export function CalendarDateJumpPicker({
  value,
  basePath,
  customerId,
  view,
}: {
  value: string;
  basePath: "/calendar" | "/calendar-other" | "/calendar-pet-taxi";
  customerId?: string;
  view?: "month" | "week";
}) {
  const router = useRouter();

  function onChange(next: string) {
    if (!next) return;
    const params = new URLSearchParams();
    params.set("month", next.slice(0, 7));
    params.set("date", next);
    if (customerId) params.set("customerId", customerId);
    if (view) params.set("view", view);
    router.push(`${basePath}?${params.toString()}`);
  }

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 [&_button.rounded-lg]:h-10 [&_button.rounded-lg]:min-w-[210px] [&_button.rounded-lg]:rounded-full [&_button.rounded-lg]:border-pink-100 [&_button.rounded-lg]:bg-white [&_button.rounded-lg]:px-5 [&_button.rounded-lg]:shadow-[0_2px_10px_rgba(236,72,153,0.06)] dark:[&_button.rounded-lg]:border-border dark:[&_button.rounded-lg]:bg-card">
      <ThaiDatePicker
        value={value}
        onChange={onChange}
        clearable={false}
        align="end"
        className="w-auto min-w-[165px]"
      />
    </div>
  );
}
