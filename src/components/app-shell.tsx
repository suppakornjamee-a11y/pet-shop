"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
// ปิดตัวเลือกธีมไว้ก่อน — เปิดกลับพร้อมเมนูธีมใน TopbarProfile
// import { useTheme } from "next-themes";
import {
  BedDouble,
  Bug,
  CalendarDays,
  CalendarOff,
  ChartColumn,
  ChevronDown,
  ClipboardList,
  Coffee,
  Hotel,
  House,
  Landmark,
  LogOut,
  Menu,
  Package,
  PawPrint,
  Scissors,
  Settings,
  Store,
  UserCog,
  UserPen,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/generated/prisma/enums";
import type { Dictionary } from "@/i18n/dictionaries/th";
import type { Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
import { BrandLogo } from "@/components/brand-logo";
import { NotificationBell } from "@/components/notification-bell";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ProfileDialog } from "@/components/profile-dialog";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  hiddenForGroomer?: boolean;
};

function getNavGroups(t: Dictionary): NavItem[][] {
  return [
    [
      { href: "/", label: t.nav.dashboard, icon: House, hiddenForGroomer: true },
      { href: "/register", label: t.nav.register, icon: PawPrint, hiddenForGroomer: true },
      { href: "/boarding", label: t.nav.boardingCalendar, icon: BedDouble, hiddenForGroomer: true },
      { href: "/orders/boarding", label: t.nav.ordersBoarding, icon: ClipboardList, hiddenForGroomer: true },
      { href: "/calendar", label: t.nav.queueCalendar, icon: Scissors },
      { href: "/orders/bath", label: t.nav.ordersBath, icon: ClipboardList },
      { href: "/calendar-other", label: t.nav.otherServiceCalendar, icon: CalendarDays },
      { href: "/orders/other", label: t.nav.ordersOther, icon: ClipboardList },
      { href: "/shop", label: t.nav.shopCafe, icon: Coffee, hiddenForGroomer: true },
      { href: "/customers", label: t.nav.customers, icon: Users, hiddenForGroomer: true },
      { href: "/reports", label: t.nav.reports, icon: ChartColumn, adminOnly: true },
    ],
    [
      { href: "/settings/services", label: t.nav.services, icon: Settings, hiddenForGroomer: true },
      { href: "/settings/rooms", label: t.nav.rooms, icon: Hotel, hiddenForGroomer: true },
      { href: "/settings/stock", label: t.nav.stock, icon: Package, hiddenForGroomer: true },
      { href: "/settings/bank-accounts", label: t.nav.bankAccounts, icon: Landmark, adminOnly: true },
      { href: "/settings/users", label: t.nav.users, icon: UserCog, adminOnly: true },
      { href: "/settings/holidays", label: t.nav.holidays, icon: CalendarOff, adminOnly: true },
      { href: "/settings/flea-tick", label: t.nav.fleaTick, icon: Bug, hiddenForGroomer: true },
      { href: "/settings/shop-info", label: t.nav.shopInfo, icon: Store, adminOnly: true },
    ],
  ];
}

type User = {
  name: string;
  username: string;
  role: Role;
  email: string;
  avatarUrl: string | null;
};

function roleLabel(t: Dictionary, role: Role) {
  return role === "ADMIN" ? t.nav.admin : role === "GROOMER" ? t.nav.groomer : t.nav.staff;
}

const FLAGS: { value: Locale; name: string; src: string }[] = [
  { value: "th", name: "ไทย", src: "/images/flags/th.png" },
  { value: "en", name: "English", src: "/images/flags/en.png" },
];

/** รูป+ชื่อผู้ใช้มุมขวาบน — เมนูรวมแก้ไขโปรไฟล์ เปลี่ยนภาษา เปลี่ยนธีม และออกจากระบบ */
function TopbarProfile({ user }: { user: User }) {
  const { t, locale, setLocale } = useI18n();
  // const { theme, setTheme } = useTheme();
  const [profileOpen, setProfileOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <button
              type="button"
              className="flex items-center gap-3 rounded-full py-1 pr-2 pl-1 transition-colors hover:bg-accent/50"
            />
          }
        >
          <Avatar className="h-11 w-11 ring-2 ring-card">
            {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" />}
            <AvatarFallback className="bg-primary/10 text-base font-semibold text-primary">
              {user.name.slice(0, 1).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="hidden max-w-40 truncate text-[15px] font-semibold sm:block">{user.name}</span>
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-60">
          <div className="px-2 py-1.5">
            <div className="truncate text-sm font-semibold">{user.name}</div>
            <div className="truncate text-xs text-muted-foreground">{roleLabel(t, user.role)}</div>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setProfileOpen(true)}>
            <UserPen />
            {t.profile.title}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>{t.language.toggleSr}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={locale} onValueChange={(v) => setLocale(v as Locale)}>
              {FLAGS.map((f) => (
                <DropdownMenuRadioItem key={f.value} value={f.value}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.src} alt="" className="h-3.5 w-[21px] rounded-[2px] object-cover ring-1 ring-black/10" />
                  {f.name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          {/* ตัวเลือกธีม (สว่าง/มืด/ตามระบบ) — ยังไม่เปิดให้เลือก
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>{t.theme.toggleSr}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={(v) => setTheme(v as string)}>
              <DropdownMenuRadioItem value="light">{t.theme.light}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark">{t.theme.dark}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="system">{t.theme.system}</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          */}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => signOut({ callbackUrl: "/login" })}>
            <LogOut />
            {t.nav.logout}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ProfileDialog
        open={profileOpen}
        onOpenChange={setProfileOpen}
        profile={{ name: user.name, email: user.email, avatarUrl: user.avatarUrl }}
      />
    </>
  );
}

/** ชื่อร้านมุมซ้ายบน — ร้านมีสาขาเดียว จึงเป็นแค่ป้ายชื่อ แอดมินกดเข้าไปแก้ข้อมูลร้านได้ */
function ShopPill({ name, canEdit }: { name: string; canEdit: boolean }) {
  const { t } = useI18n();
  const body = (
    <>
      <Store className="h-5 w-5 text-primary" />
      <span className="max-w-56 truncate text-[15px] font-semibold">{name}</span>
    </>
  );
  const pillClass =
    "hidden items-center gap-3 rounded-2xl border bg-card px-4 py-2.5 shadow-sm sm:flex";

  if (!canEdit) return <div className={pillClass}>{body}</div>;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<button type="button" className={cn(pillClass, "hover:bg-accent/30")} />}>
        {body}
        <ChevronDown className="h-4 w-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuItem render={<Link href="/settings/shop-info" />}>
          <Store />
          {t.nav.shopInfo}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SidebarContent({
  user,
  pathname,
  onNavigate,
}: {
  user: User;
  pathname: string;
  onNavigate?: () => void;
}) {
  const { t } = useI18n();
  const groups = getNavGroups(t)
    .map((items) =>
      items.filter(
        (it) =>
          (!it.adminOnly || user.role === "ADMIN") &&
          (!it.hiddenForGroomer || user.role !== "GROOMER")
      )
    )
    .filter((items) => items.length > 0);

  // เมนูยาวกว่าจอ — เลื่อนให้เห็นหน้าที่เปิดอยู่เสมอ (หน้าตั้งค่าอยู่ท้ายเมนู โดนรูปบีเกิ้ลบัง)
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [pathname]);

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="px-5 pt-4 pb-3">
        <BrandLogo tagline={t.nav.brandSubtitle} />
      </div>

      {/* ขอบล่างจางลง เมนูที่เลื่อนต่อได้จะไม่โดนรูปบีเกิ้ลตัดเป็นเส้นแข็ง */}
      <nav
        ref={navRef}
        className="flex-1 overflow-y-auto px-3.5 pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-2.5rem),transparent)]"
      >
        {groups.map((items, gi) => (
          <Fragment key={gi}>
            {gi > 0 && <div className="mx-3 my-4 h-px bg-sidebar-border" />}
            <ul className="space-y-1">
              {items.map((item) => {
                const active =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3.5 rounded-xl px-4 py-2.5 text-[15px] transition-colors",
                        active
                          ? "bg-sidebar-primary font-semibold text-sidebar-primary-foreground shadow-[0_8px_18px_-8px] shadow-sidebar-primary"
                          : "font-medium text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                      )}
                    >
                      <Icon className="h-5 w-5 shrink-0" strokeWidth={1.8} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Fragment>
        ))}
      </nav>

      {/* มาสคอตบีเกิ้ลบนเนินชมพูมุมล่าง — ตัดมาจากมอคตรงตัว พื้นสีแถบเมนูถูกทำให้โปร่งใส
          จอเตี้ยกว่า 820px ซ่อนไว้ ไม่งั้นเหลือที่ให้เมนูนิดเดียว */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/sidebar-corner.webp"
        alt=""
        aria-hidden
        className="pointer-events-none block w-full shrink-0 select-none [@media(max-height:820px)]:hidden"
      />
    </div>
  );
}

export function AppShell({
  user,
  shopName,
  children,
}: {
  user: User;
  shopName: string;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-dvh bg-background">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 lg:block xl:w-64">
        <div className="sticky top-0 h-dvh">
          <SidebarContent user={user} pathname={pathname} />
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-20 items-center gap-3 bg-background/85 px-4 backdrop-blur lg:px-8">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              render={<Button variant="ghost" size="icon" className="lg:hidden" />}
            >
              <Menu />
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-0">
              <SheetTitle className="sr-only">{t.nav.brand}</SheetTitle>
              <SidebarContent
                user={user}
                pathname={pathname}
                onNavigate={() => setMobileOpen(false)}
              />
            </SheetContent>
          </Sheet>

          <ShopPill name={shopName} canEdit={user.role === "ADMIN"} />

          <div className="flex-1" />

          {user.role !== "GROOMER" && <NotificationBell />}
          <TopbarProfile user={user} />
        </header>

        <main className="flex-1 px-4 pt-2 pb-6 lg:px-8 lg:pb-8">{children}</main>
      </div>
    </div>
  );
}
