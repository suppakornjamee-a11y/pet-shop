import { Badge } from "@/components/ui/badge";
import { MULTI_BRANCH_ENABLED } from "@/lib/branch-flag";
import { cn } from "@/lib/utils";

export function BranchBadge({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  // ปิดระบบหลายสาขาอยู่ — ไม่แสดงป้ายสาขา
  if (!MULTI_BRANCH_ENABLED || !label) return null;
  return (
    <Badge
      variant="outline"
      className={cn(
        "border-sky-200 bg-sky-50 text-[10px] font-medium text-sky-700 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-300",
        className
      )}
    >
      {label}
    </Badge>
  );
}
