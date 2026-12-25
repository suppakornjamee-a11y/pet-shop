"use client";

import { Building2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/components/i18n-provider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { setBranchFilter } from "@/app/actions/branch-filter";

type BranchOption = { id: string; code: string; name: string; nameEn: string };

export function BranchSwitcher({
  branches,
  value,
  lockedLabel,
}: {
  branches: BranchOption[];
  value: string;
  lockedLabel?: string | null;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();

  if (lockedLabel) {
    return (
      <div className="hidden items-center gap-2 rounded-2xl border bg-card px-3 py-2 text-sm shadow-sm sm:flex">
        <Building2 className="h-4 w-4 text-primary" />
        <span className="max-w-36 truncate font-medium">{lockedLabel}</span>
      </div>
    );
  }

  const items: Record<string, string> = {
    all: t.branch.allBranches,
    ...Object.fromEntries(
      branches.map((b) => [b.code, locale === "en" ? b.nameEn : b.name])
    ),
  };

  return (
    <Select
      value={value}
      onValueChange={async (next) => {
        await setBranchFilter(String(next ?? "all"));
        router.refresh();
      }}
      items={items}
    >
      <SelectTrigger className="h-10 min-w-[150px] rounded-2xl bg-card shadow-sm">
        <Building2 className="h-4 w-4 text-primary" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{t.branch.allBranches}</SelectItem>
        {branches.map((b) => (
          <SelectItem key={b.id} value={b.code}>
            {locale === "en" ? b.nameEn : b.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
