"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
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

export function BranchFilter({
  branches,
  value,
}: {
  branches: BranchOption[];
  value: string;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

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
        const v = String(next ?? "all");
        await setBranchFilter(v);
        const params = new URLSearchParams(searchParams.toString());
        if (v === "all") params.delete("branch");
        else params.set("branch", v);
        const qs = params.toString();
        router.push(qs ? `${pathname}?${qs}` : pathname);
        router.refresh();
      }}
      items={items}
    >
      <SelectTrigger className="h-9 min-w-[160px] bg-card">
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
