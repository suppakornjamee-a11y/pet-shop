"use client";

import {
  Fragment,
  useEffect,
  useRef,
  useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useTheme } from "next-themes";
import {
  BedDouble,
  Bug,
  CalendarOff,
  ChartColumn,
  ChevronDown,
  Box,
  Brush,
  CarFront,
  Hotel,
  House,
  Landmark,
  MapPin,
  LogOut,
  Menu,
  Package,
  PawPrint,
  Scissors,
  Settings,
  Star,
  Store,
  Utensils,
  UserCog,
  UserPen,
  Users,
  type LucideIcon,
  Building2,
  ContactRound,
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
import { BranchSwitcher } from "@/components/branch-switcher";
import { MULTI_BRANCH_ENABLED } from "@/lib/branch-flag";
import { isAdminLikeRole, isManagerRole } from "@/lib/roles";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  managerOnly?: boolean;
  /** แสดงเฉพาะเมื่อเปิดระบบหลายสาขา (MULTI_BRANCH_ENABLED) */
  multiBranchOnly?: boolean;
  hiddenForGroomer?: boolean;
  /** เส้นทางอื่นที่ถือว่าอยู่ในเมนูนี้ด้วย (ใช้ไฮไลต์ + กางกลุ่มอัตโนมัติ) */
  match?: string[];
};

type NavEntry =
  | { type: "link"; item: NavItem }
  | { type: "group"; id: string; label: string; icon: LucideIcon; items: NavItem[] };

function getNavEntries(t: Dictionary): NavEntry[][] {
  return [
    [
      {
        type: "link",
        item: { href: "/", label: t.nav.dashboard, icon: House, hiddenForGroomer: true },
      },
      {
        type: "group",
        id: "customers",
        label: t.nav.groupCustomers,
        icon: Users,
        items: [
          { href: "/register", label: t.nav.register, icon: PawPrint, hiddenForGroomer: true },
          { href: "/customers", label: t.nav.customers, icon: ContactRound, hiddenForGroomer: true },
        ],
      },
      {
        type: "group",
        id: "hotel",
        label: t.nav.groupHotel,
        icon: BedDouble,
        items: [
          {
            href: "/boarding",
            label: t.nav.boardingCalendar,
            icon: BedDouble,
            hiddenForGroomer: true,
            // The "Booking Status" tab lives inside the hotel page, so keep this item active there
            match: ["/orders/boarding"],
          },
        ],
      },
      {
        type: "group",
        id: "grooming",
        label: t.nav.groupGrooming,
        icon: Scissors,
        items: [
          {
            href: "/calendar",
            label: t.nav.queueCalendar,
            icon: Brush,
            match: ["/orders/bath"],
          },
        ],
      },
      {
        type: "group",
        id: "other",
        label: t.nav.groupOther,
        icon: Star,
        items: [
          {
            href: "/calendar-other",
            label: t.nav.otherServiceCalendar,
            icon: Box,
            match: ["/orders/other"],
          },
        ],
      },
      {
        type: "group",
        id: "pet-taxi",
        label: t.nav.groupPetTaxi,
        icon: CarFront,
        items: [
          {
            href: "/calendar-pet-taxi",
            label: t.nav.petTaxiCalendar,
            icon: MapPin,
            match: ["/orders/pet-taxi"],
          },
        ],
      },
      {
        type: "link",
        item: { href: "/shop", label: t.nav.shopCafe, icon: Utensils, hiddenForGroomer: true },
      },
      {
        type: "link",
        item: { href: "/reports", label: t.nav.reports, icon: ChartColumn, adminOnly: true },
      },
    ],
    [
      {
        type: "group",
        id: "settings",
        label: t.nav.groupSettings,
        icon: Settings,
        items: [
          { href: "/settings/rooms", label: t.nav.rooms, icon: Hotel, hiddenForGroomer: true },
          { href: "/settings/services", label: t.nav.services, icon: Settings, hiddenForGroomer: true },
          { href: "/settings/stock", label: t.nav.stock, icon: Package, hiddenForGroomer: true },
          { href: "/settings/flea-tick", label: t.nav.fleaTick, icon: Bug, hiddenForGroomer: true },
          { href: "/settings/bank-accounts", label: t.nav.bankAccounts, icon: Landmark, adminOnly: true },
          { href: "/settings/users", label: t.nav.users, icon: UserCog, adminOnly: true },
          { href: "/settings/shop-info", label: t.nav.shopInfo, icon: Store, adminOnly: true },
          { href: "/settings/holidays", label: t.nav.holidays, icon: CalendarOff, adminOnly: true },
          { href: "/settings/branches", label: t.nav.branches, icon: Building2, managerOnly: true, multiBranchOnly: true },
        ],
      },
    ],
  ];
}

/** ตรงกับหน้านี้ไหม — เทียบทั้ง path พอดีหรือเป็นหน้าลูก (กัน /calendar ไปติด /calendar-other) */
function isActivePath(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

function isItemActive(pathname: string, item: NavItem) {
  return (
    isActivePath(pathname, item.href) || (item.match ?? []).some((m) => isActivePath(pathname, m))
  );
}

function canSee(item: NavItem, role: Role) {
  return (
    (!item.adminOnly || isAdminLikeRole(role)) &&
    (!item.managerOnly || isManagerRole(role)) &&
    (!item.multiBranchOnly || MULTI_BRANCH_ENABLED) &&
    (!item.hiddenForGroomer || role !== "GROOMER")
  );
}

type User = {
  name: string;
  username: string;
  role: Role;
  email: string;
  avatarUrl: string | null;
};

function roleLabel(t: Dictionary, role: Role) {
  if (role === "MANAGER") return t.nav.manager;
  if (role === "ADMIN") return t.nav.admin;
  if (role === "GROOMER") return t.nav.groomer;
  return t.nav.staff;
}

const FLAGS: { value: Locale; name: string; src: string }[] = [
  { value: "th", name: "ไทย", src: "/images/flags/th.png" },
  { value: "en", name: "English", src: "/images/flags/en.png" },
];

/** รูป+ชื่อผู้ใช้มุมขวาบน — เมนูรวมแก้ไขโปรไฟล์ เปลี่ยนภาษา เปลี่ยนธีม และออกจากระบบ */
function TopbarProfile({ user }: { user: User }) {
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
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
          {/* ตัวเลือกธีม (สว่าง/มืด/ตามระบบ) */}
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>{t.theme.toggleSr}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={(v) => setTheme(v as string)}>
              <DropdownMenuRadioItem value="light">{t.theme.light}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark">{t.theme.dark}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="system">{t.theme.system}</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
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
      <span className="max-w-56 truncate text-[15px] font-semibold md:max-w-64">{name}</span>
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

const NAV_LINK_BASE =
  "flex items-center gap-3 rounded-xl px-3 py-1.5 text-[15px] transition-colors lg:max-xl:gap-2";
const NAV_LINK_ACTIVE =
  "bg-gradient-to-r from-[#F06292] to-[#E84D91] font-semibold text-white shadow-[0_8px_18px_-8px] shadow-[#E84D91]";

/** ไอคอนเมนูชุดเส้นมน (lucide) ขนาด 20px เท่ากันทุกเมนู อยู่ในวงกลมพื้นชมพูอ่อน — เมนู Active วงกลมขาวโปร่ง + ไอคอนขาว */
function NavIcon({ icon: Icon, active }: { icon: LucideIcon; active: boolean }) {
  return (
    <span
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors",
        active
          ? "bg-white/25 text-white"
          : "bg-[#FCE4EF] text-[#E84D91] dark:bg-pink-500/15 dark:text-[#F472B6]"
      )}
    >
      <Icon className="h-5 w-5" strokeWidth={1.85} strokeLinecap="round" strokeLinejoin="round" />
    </span>
  );
}
const NAV_LINK_IDLE =
  "font-medium text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";

function NavLink({
  item,
  active,
  onNavigate,
  nested,
}: {
  item: NavItem;
  active: boolean;
  onNavigate?: () => void;
  nested?: boolean;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        NAV_LINK_BASE,
        nested && "gap-2.5 py-1 pl-2 text-[14px]",
        active ? NAV_LINK_ACTIVE : NAV_LINK_IDLE
      )}
    >
      <NavIcon icon={Icon} active={active} />
      {item.label}
    </Link>
  );
}

/** กลุ่มเมนูแบบกาง/พับได้ — กางเองอัตโนมัติเมื่อหน้าปัจจุบันอยู่ในกลุ่มนี้ */
function NavGroup({
  id,
  label,
  icon: Icon,
  items,
  pathname,
  onNavigate,
}: {
  id: string;
  label: string;
  icon: LucideIcon;
  items: NavItem[];
  pathname: string;
  onNavigate?: () => void;
}) {
  const hasActive = items.some((it) => isItemActive(pathname, it));
  const [open, setOpen] = useState(hasActive);

  // เปลี่ยนหน้าแล้วเข้ามาอยู่ในกลุ่มนี้ — กางให้เห็นเมนูที่เปิดอยู่ (ปรับ state ระหว่าง render ตามแพทเทิร์นของ React)
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    if (hasActive) setOpen(true);
  }

  const panelId = "sidebar-group-" + id;

  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(
          "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-1.5 text-[15px] font-medium transition-colors lg:max-xl:gap-2",
          hasActive && !open
            ? "bg-gradient-to-r from-[#F06292] to-[#E84D91] font-semibold text-white shadow-[0_8px_18px_-8px] shadow-[#E84D91]"
            : "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        )}
      >
        <NavIcon icon={Icon} active={hasActive && !open} />
        <span className="flex-1 text-left">{label}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 transition-transform duration-200",
            open && "rotate-180",
            hasActive && !open && "text-white"
          )}
        />
      </button>
      <div
        id={panelId}
        className={cn(
          "grid transition-[grid-template-rows] duration-200 ease-out",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <div className="overflow-hidden" inert={!open}>
          <ul className="mt-1 ml-5 space-y-0.5 border-l border-sidebar-border pl-2">
            {items.map((item) => (
              <li key={item.href}>
                <NavLink
                  item={item}
                  active={isItemActive(pathname, item)}
                  onNavigate={onNavigate}
                  nested
                />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </li>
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
  const sections = getNavEntries(t)
    .map((entries) =>
      entries
        .map((entry): NavEntry | null => {
          if (entry.type === "link") return canSee(entry.item, user.role) ? entry : null;
          const items = entry.items.filter((it) => canSee(it, user.role));
          return items.length > 0 ? { ...entry, items } : null;
        })
        .filter((entry): entry is NavEntry => entry !== null)
    )
    .filter((entries) => entries.length > 0);

  // เมนูยาวกว่าจอ — เลื่อนให้เห็นหน้าที่เปิดอยู่เสมอ
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [pathname]);

  // ช่างอาบน้ำเข้าหน้าแรกไม่ได้ (ถูกเด้งไป /calendar) — โลโก้พาไปหน้าแรกที่เขาใช้ได้แทน
  const homeHref = user.role === "GROOMER" ? "/calendar" : "/";

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="px-5 pt-4 pb-3">
        {/* โลโก้กดแล้วกลับหน้าแรกได้จากทุกหน้า */}
        <Link
          href={homeHref}
          onClick={onNavigate}
          aria-label={t.nav.dashboard}
          className="block cursor-pointer rounded-2xl transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-sidebar-primary/50 focus-visible:outline-none"
        >
          <BrandLogo tagline={t.nav.brandSubtitle} />
        </Link>
      </div>

      {/* ขอบล่างจางลง เมนูที่เลื่อนต่อได้จะไม่โดนรูปบีเกิ้ลตัดเป็นเส้นแข็ง */}
      <nav
        ref={navRef}
        className="flex-1 overflow-y-auto px-3.5 pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-2.5rem),transparent)]"
      >
        {sections.map((entries, si) => (
          <Fragment key={si}>
            {si > 0 && <div className="mx-3 my-4 h-px bg-sidebar-border" />}
            <ul className="space-y-1">
              {entries.map((entry) =>
                entry.type === "link" ? (
                  <li key={entry.item.href}>
                    <NavLink
                      item={entry.item}
                      active={isItemActive(pathname, entry.item)}
                      onNavigate={onNavigate}
                    />
                  </li>
                ) : (
                  <NavGroup
                    key={entry.id}
                    id={entry.id}
                    label={entry.label}
                    icon={entry.icon}
                    items={entry.items}
                    pathname={pathname}
                    onNavigate={onNavigate}
                  />
                )
              )}
            </ul>
          </Fragment>
        ))}
      </nav>

      {/* ลายอุ้งเท้า PAWSOME มุมล่าง — พื้นหลังโปร่งใส รูนิ้วเท้าโปร่งจึงเข้ากับพื้นแถบเมนูทุกธีม
          ธีมสว่าง = sidebar-corner.webp (PAWSOME GRAPHIC-02) ธีมมืด = sidebar-corner-dark.webp (PAWSOME GRAPHIC-10 สีขาว)
          สลับด้วย CSS dark: ตัวเลือก "ตามระบบ" จึงตามคลาส .dark ถูกต้อง
          จอเตี้ยกว่า 820px ซ่อนไว้ ไม่งั้นเหลือที่ให้เมนูนิดเดียว */}
      <div className="pointer-events-none flex shrink-0 justify-center px-6 pt-2 pb-7 [@media(max-height:820px)]:hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/sidebar-corner.webp"
          alt=""
          aria-hidden
          width={600}
          height={571}
          className="block h-auto w-[52%] select-none dark:hidden"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/sidebar-corner-dark.webp"
          alt=""
          aria-hidden
          width={600}
          height={571}
          className="hidden h-auto w-[52%] select-none dark:block"
        />
      </div>
    </div>
  );
}

export function AppShell({
  user,
  shopName,
  branchSwitcher,
  children,
}: {
  user: User;
  shopName: string;
  branchSwitcher: {
    isManager: boolean;
    branches: { id: string; code: string; name: string; nameEn: string }[];
    value: string;
    lockedLabel: string | null;
  };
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
        <header className="sticky top-0 z-30 flex h-20 items-center gap-3 bg-background/85 px-4 backdrop-blur lg:px-6 xl:px-8">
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

          <ShopPill name={shopName} canEdit={isAdminLikeRole(user.role)} />

          {MULTI_BRANCH_ENABLED && (
            <BranchSwitcher
              branches={branchSwitcher.branches}
              value={branchSwitcher.value}
              lockedLabel={branchSwitcher.isManager ? null : branchSwitcher.lockedLabel}
            />
          )}

          <div className="flex-1" />

          {user.role !== "GROOMER" && <NotificationBell />}
          <TopbarProfile user={user} />
        </header>

        <main className="flex-1 px-4 pt-2 pb-6 lg:px-6 lg:pb-8 xl:px-8">{children}</main>
      </div>
    </div>
  );
}
