import { cn } from "@/lib/utils";

/**
 * โลโก้ PAWSOME SPACE จากไฟล์กราฟิกต้นฉบับ (พื้นหลังโปร่งใส)
 * ธีมสว่าง (ชมพู) = logo-light.png จาก PAWSOME GRAPHIC-01
 * ธีมมืด (เขียว) = logo-dark.png จาก PAWSOME GRAPHIC-09 (สีขาว)
 * สลับด้วย CSS dark: ไม่ใช้ JS — ตัวเลือก "ตามระบบ" จึงตามคลาส .dark ถูกต้อง และไม่กระพริบตอนโหลด
 */
export function BrandLogo({ tagline, className }: { tagline?: string; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center text-center", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/logo-light.png"
        alt="Pawsome Space"
        width={1000}
        height={323}
        className="block h-auto w-[86%] select-none dark:hidden"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/logo-dark.png"
        alt=""
        aria-hidden
        width={1000}
        height={324}
        className="hidden h-auto w-[86%] select-none dark:block"
      />
      {tagline && (
        <p className="mt-2 text-[0.75rem] leading-tight whitespace-pre-line text-[#5e2346] dark:text-sidebar-foreground/80">
          {tagline}
        </p>
      )}
    </div>
  );
}
