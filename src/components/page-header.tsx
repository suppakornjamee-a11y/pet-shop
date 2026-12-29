import { PawPrint } from "@/components/dashboard-illustrations";

export function PageHeader({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  /** ไอคอนใหญ่สีชมพูหน้าหัวข้อ (ไม่ใส่ = ไม่แสดง) */
  icon?: React.ReactNode;
}) {
  return (
    // จอแท็บเล็ต (768–1279px): หัวข้อเล็กลงให้อยู่บรรทัดเดียวข้างปุ่ม และซ่อนลายอุ้งเท้าที่ไปทับหัวข้อ/ปุ่ม
    <div className="relative mb-7 flex md:max-xl:mb-5 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      {/* ลายอุ้งเท้าจางๆ ตกแต่งหัวหน้าทุกหน้า */}
      <PawPrint className="pointer-events-none absolute top-1 left-[38%] hidden h-14 w-14 rotate-12 text-primary/15 xl:block" />
      <PawPrint className="pointer-events-none absolute top-6 left-[58%] hidden h-20 w-20 -rotate-12 text-primary/15 xl:block" />
      <div className="flex items-start gap-4">
        {icon && (
          <div className="mt-1 h-12 w-12 shrink-0 text-primary">{icon}</div>
        )}
        <div>
          <h1 className="relative inline-block pr-7 text-[2rem] leading-tight font-extrabold tracking-tight text-balance sm:text-[2.6rem] md:max-xl:text-[1.65rem] lg:max-xl:text-[1.85rem]">
            {title}
            {/* ขีดประกายสีชมพูมุมขวาบนของหัวข้อ */}
            <svg
              viewBox="0 0 20 20"
              className="absolute top-1 right-0 h-6 w-6 text-primary"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M4 11 L8.5 3.5" />
              <path d="M9.5 15 L17 13.5" />
            </svg>
          </h1>
          {description && (
            <p className="mt-1 text-base text-foreground/80">{description}</p>
          )}
        </div>
      </div>
      {action && (
        <div className="flex shrink-0 flex-wrap gap-2 sm:pt-2">{action}</div>
      )}
    </div>
  );
}
