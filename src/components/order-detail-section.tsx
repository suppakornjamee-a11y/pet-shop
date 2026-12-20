import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** กล่องย่อยในการ์ดรายละเอียดออเดอร์ — หัวข้อเล็กพร้อมไอคอนเหมือนกันทุกส่วน เนื้อหาอยู่ในกรอบเดียวกัน ให้หน้าดูเป็นสัดส่วน */
export function DetailSection({
  title,
  icon: Icon,
  className,
  children,
}: {
  title: string;
  icon: LucideIcon;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("rounded-2xl border border-pink-100 bg-[#FFFBFD] p-4 dark:border-pink-900/40 dark:bg-muted/20", className)}>
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-pink-100/80 text-[#E93E8A] dark:bg-pink-950/40">
          <Icon className="h-4 w-4" />
        </span>
        <h3 className="text-sm font-semibold">{title}</h3>
      </div>
      {children}
    </section>
  );
}
