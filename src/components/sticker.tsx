import { cn } from "@/lib/utils";

/** ไอคอนสติกเกอร์จากชุด WebsiteIcon ของร้าน — ไฟล์อยู่ที่ public/images/stickers (<ชื่อ>.webp / <ชื่อ>-dark.webp) */
export type StickerName =
  | "check-in"
  | "check-out"
  | "hotel"
  | "grooming"
  | "pet-taxi"
  | "pet-shop"
  | "cafe"
  | "shopping-list"
  | "dog-and-cat";

/**
 * มีสองสี: ธีมสว่างขอบขาว ธีมมืดขอบชมพู ขนาดภาพเท่ากัน สลับธีมแล้วไม่ขยับ
 * สลับด้วย CSS dark: เหมือน BrandLogo — ตัวเลือก "ตามระบบ" จึงถูกต้อง และไม่กระพริบตอนโหลด
 * className กำหนดกรอบ (ต้องมีทั้งกว้างและสูง) ภาพจะย่อให้พอดีกรอบเอง
 */
export function Sticker({ name, className }: { name: StickerName; className?: string }) {
  return (
    <span aria-hidden className={cn("pointer-events-none block shrink-0 select-none", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/images/stickers/${name}.webp`} alt="" className="h-full w-full object-contain dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/images/stickers/${name}-dark.webp`}
        alt=""
        className="hidden h-full w-full object-contain dark:block"
      />
    </span>
  );
}
