"use client";

import Link from "next/link";
import { CalendarDays, CarFront, ClipboardList, Scissors, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";

type TabKind = "BATH" | "OTHER" | "TAXI";

/** แท็บสลับระหว่างหน้าจองกับหน้าประวัติการจองของกรูมมิ่ง (/calendar ↔ /orders/bath)
 * บริการอื่นๆ (/calendar-other ↔ /orders/other) และ Pet Taxi (/calendar-pet-taxi ↔ /orders/pet-taxi)
 * — สไตล์เดียวกับ HotelTabs */
export function ServiceHistoryTabs({
  kind,
  active = "history",
  className,
}: {
  kind: TabKind;
  active?: "booking" | "history";
  className?: string;
}) {
  const { t } = useI18n();
  const config: Record<
    TabKind,
    { group: string; booking: { href: string; label: string; icon: LucideIcon }; history: { href: string; label: string } }
  > = {
    BATH: {
      group: t.nav.groupGrooming,
      booking: { href: "/calendar", label: t.nav.queueCalendar, icon: Scissors },
      history: { href: "/orders/bath", label: t.nav.ordersBath },
    },
    OTHER: {
      group: t.nav.groupOther,
      booking: { href: "/calendar-other", label: t.nav.otherServiceCalendar, icon: CalendarDays },
      history: { href: "/orders/other", label: t.nav.ordersOther },
    },
    TAXI: {
      group: t.nav.groupPetTaxi,
      booking: { href: "/calendar-pet-taxi", label: t.petTaxi.title, icon: CarFront },
      history: { href: "/orders/pet-taxi", label: t.nav.ordersPetTaxi },
    },
  };
  const { group, booking, history } = config[kind];
  const tabs = [
    { ...booking, active: active === "booking" },
    { ...history, icon: ClipboardList, active: active === "history" },
  ];

  return (
    <nav
      aria-label={group}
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
