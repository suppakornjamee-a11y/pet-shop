import { requireAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { UserManager } from "@/components/settings/user-manager";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { getBranchScope } from "@/lib/branch";
import { isManagerRole } from "@/lib/roles";
import { BranchPageFilter } from "@/components/branch-page-filter";

export default async function UsersSettingsPage() {
  const me = await requireAdmin();
  const scope = await getBranchScope();
  const users = await prisma.user.findMany({
    where: isManagerRole(me.role)
      ? scope.filterBranchId
        ? { OR: [{ branchId: scope.filterBranchId }, { role: "MANAGER" }] }
        : {}
      : { branchId: me.branchId ?? undefined },
    include: { branch: { select: { id: true, code: true, name: true, nameEn: true } } },
    orderBy: { createdAt: "asc" },
  });
  const t = getDictionary(await getLocale());

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t.settings.users.title} />
      {isManagerRole(me.role) && <BranchPageFilter scope={scope} />}
      <UserManager
        currentUserId={me.id}
        isManager={isManagerRole(me.role)}
        branches={scope.branches.map((b) => ({
          id: b.id,
          code: b.code,
          name: b.name,
          nameEn: b.nameEn,
        }))}
        users={users.map((u) => ({
          id: u.id,
          username: u.username,
          name: u.name,
          email: u.email,
          role: u.role,
          active: u.active,
          groomerLevel: u.groomerLevel,
          branchId: u.branchId,
          branchName: u.branch?.name ?? null,
          branchNameEn: u.branch?.nameEn ?? null,
        }))}
      />
    </div>
  );
}
