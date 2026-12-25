import { requireManager } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { BranchManager } from "@/components/settings/branch-manager";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";

export default async function BranchesSettingsPage() {
  await requireManager();
  const branches = await prisma.branch.findMany({ orderBy: { code: "asc" } });
  const t = getDictionary(await getLocale());

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t.branch.manageTitle} description={t.branch.manageSubtitle} />
      <BranchManager
        branches={branches.map((b) => ({
          id: b.id,
          code: b.code,
          name: b.name,
          nameEn: b.nameEn,
          address: b.address,
          phone: b.phone,
          isActive: b.isActive,
        }))}
      />
    </div>
  );
}
