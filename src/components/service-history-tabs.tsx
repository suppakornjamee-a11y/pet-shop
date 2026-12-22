"use client";

import Link from "next/link";
import { CalendarDays, CarTaxiFront, ClipboardList, Scissors } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";

/** แท็บสลับระหว่างหน้าจองกับหน้าประวัติการจองของกรูมมิ่ง (/calendar ↔ /orders/bath)
 * และบริการอื่นๆ (/calendar-other ↔ /orders/other) — สไตล์เดียวกับ HotelTabs */
export function ServiceHistoryTabs({
  kind,
  active = "history",
  className,
}: {
  kind: "BATH" | "OTHER" | "PET_TAXI";
  active?: "booking" | "history";
  className?: string;
}) {
  const { t } = useI18n();
  const tabs =
    kind === "BATH"
      ? [
          { href: "/calendar", label: t.nav.queueCalendar, icon: Scissors, active: active === "booking" },
          { href: "/orders/bath", label: t.nav.ordersBath, icon: ClipboardList, active: active === "history" },
        ]
      : kind === "PET_TAXI"
        ? [
            { href: "/calendar-pet-taxi", label: t.nav.petTaxiCalendar, icon: CarTaxiFront, active: active === "booking" },
            { href: "/orders/pet-taxi", label: t.nav.ordersPetTaxi, icon: ClipboardList, active: active === "history" },
          ]
        : [
          { href: "/calendar-other", label: t.nav.otherServiceCalendar, icon: CalendarDays, active: active === "booking" },
          { href: "/orders/other", label: t.nav.ordersOther, icon: ClipboardList, active: active === "history" },
        ];

  return (
    <nav
      aria-label={kind === "BATH" ? t.nav.groupGrooming : kind === "PET_TAXI" ? t.nav.groupPetTaxi : t.nav.groupOther}
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-white p-1.5 shadow-[0_10px_30px_rgba(244,63,140,0.12),0_2px_8px_rgba(0,0,0,0.04)] dark:bg-card dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]",
        className
      )}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-full px-6 py-2.5 text-base transition-all sm:px-7 sm:py-3 sm:text-lg",
              tab.active
                ? "bg-gradient-to-b from-[#ff6ba8] to-[#f03e88] font-semibold text-white shadow-[0_6px_16px_rgba(240,62,136,0.28)]"
                : "bg-transparent font-medium text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white"
            )}
          >
            <Icon
              className={cn(
                "h-5 w-5",
                tab.active ? "text-white" : "text-neutral-500 dark:text-neutral-400"
              )}
              aria-hidden
            />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
