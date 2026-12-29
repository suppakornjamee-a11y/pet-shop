import { requireManager } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { BranchManager } from "@/components/settings/branch-manager";

export default async function BranchesSettingsPage() {
  await requireManager();
  const branches = await prisma.branch.findMany({ orderBy: { code: "asc" } });

  return (
    <div className="mx-auto max-w-[1800px]">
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
