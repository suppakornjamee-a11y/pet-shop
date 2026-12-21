"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BedDouble, ClipboardList } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";

/** แท็บสลับระหว่าง "จองห้องพัก" (/boarding) กับ "สถานะการจอง" (/orders/boarding) */
export function HotelTabs({
  active,
  className,
  variant = "default",
}: {
  /** Which tab is active; omitted = decide from the current path */
  active?: "booking" | "status";
  className?: string;
  /** "pastel" = สไตล์ชมพูพาสเทลของหน้าจองโรงแรม (/boarding) เท่านั้น */
  variant?: "default" | "pastel";
}) {
  const pastel = variant === "pastel";
  const pathname = usePathname();
  const { t } = useI18n();
  const onStatus = active
    ? active === "status"
    : pathname === "/orders/boarding" || pathname.startsWith("/orders/boarding/");
  const tabs = [
    { href: "/boarding", label: t.boarding.title, icon: BedDouble, active: !onStatus },
    { href: "/orders/boarding", label: t.boarding.statusTab, icon: ClipboardList, active: onStatus },
  ];

  return (
    <nav
      aria-label={t.nav.groupHotel}
      className={cn(
        pastel
          ? "inline-flex items-center gap-1 rounded-full border border-pink-100/90 bg-white p-1.5 shadow-[0_4px_16px_rgba(236,72,153,0.08)] dark:border-border dark:bg-card"
          : "inline-flex items-center gap-1 rounded-full border border-primary/15 bg-card p-1 shadow-sm",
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
              "flex items-center gap-2 rounded-full border px-5 py-2 text-base transition-colors sm:px-6 sm:text-lg",
              pastel
                ? tab.active
                  ? "border-transparent bg-gradient-to-r from-[#f05294] to-[#e1307c] font-semibold text-white shadow-[0_4px_12px_rgba(225,48,124,0.3)]"
                  : "border-transparent font-medium text-foreground/75 hover:bg-pink-50 hover:text-[#e1307c] dark:hover:bg-pink-500/15 dark:hover:text-pink-300"
                : tab.active
                  ? "border-primary/50 bg-primary/15 font-bold text-primary shadow-sm"
                  : "border-transparent font-medium text-muted-foreground hover:bg-primary/5 hover:text-primary"
            )}
          >
            <Icon className="h-5 w-5" aria-hidden />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
