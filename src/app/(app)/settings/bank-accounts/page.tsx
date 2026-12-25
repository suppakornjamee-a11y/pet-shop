import { requireAdmin } from "@/lib/auth-helpers";
import { branchWhere, getBranchScope } from "@/lib/branch";
import { BranchPageFilter } from "@/components/branch-page-filter";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { BankManager } from "@/components/settings/bank-manager";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";

export default async function BankAccountsSettingsPage() {
  await requireAdmin(); // เฉพาะแอดมินเท่านั้น
  const scope = await getBranchScope();
  const accounts = await prisma.bankAccount.findMany({ where: branchWhere(scope), orderBy: { createdAt: "asc" } });
  const t = getDictionary(await getLocale());

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title={t.settings.bankAccounts.title}
      />
      <BranchPageFilter scope={scope} />
      <BankManager
        accounts={accounts.map((a) => ({
          id: a.id,
          bankName: a.bankName,
          accountName: a.accountName,
          accountNumber: a.accountNumber,
          promptpayId: a.promptpayId,
          type: a.type,
          isDefault: a.isDefault,
          active: a.active,
        }))}
      />
    </div>
  );
}
