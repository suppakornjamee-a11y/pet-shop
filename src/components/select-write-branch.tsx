"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Building2 } from "lucide-react";
import { setBranchFilter } from "@/app/actions/branch-filter";
import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";

type BranchOption = { id: string; code: string; name: string; nameEn: string };

/** ผู้จัดการที่ดูทุกสาขาต้องเลือกสาขาก่อนจอง — คงวัน/เวลา/ห้องใน URL ไว้แล้วโหลดฟอร์มต่อ */
export function SelectWriteBranch({
  branches,
  title,
}: {
  branches: BranchOption[];
  title: string;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, setPending] = useState<string | null>(null);

  async function pick(code: string) {
    setPending(code);
    await setBranchFilter(code);
    const params = new URLSearchParams(searchParams.toString());
    params.set("branch", code);
    router.push(`${pathname}?${params.toString()}`);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title={title} description={t.branch.pickBranchToBook} />
      <div className="rounded-3xl border border-pink-100 bg-card p-6 shadow-sm dark:border-border">
        <p className="mb-4 text-sm text-muted-foreground">{t.branch.selectBranch}</p>
        <div className="grid gap-3">
          {branches.map((b) => (
            <Button
              key={b.id}
              type="button"
              variant="outline"
              disabled={pending !== null}
              onClick={() => pick(b.code)}
              className="h-12 justify-start gap-3 rounded-2xl px-4 text-base"
            >
              <Building2 className="h-4 w-4 text-primary" />
              <span className="font-semibold">{locale === "en" ? b.nameEn : b.name}</span>
              <span className="text-muted-foreground">{b.code}</span>
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
