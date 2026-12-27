import { requireAdmin } from "@/lib/auth-helpers";
import { getShopInfo } from "@/lib/settings";
import { getBranchScope } from "@/lib/branch";
import { BranchPageFilter } from "@/components/branch-page-filter";
import { PageHeader } from "@/components/page-header";
import { ShopInfoForm } from "@/components/settings/shop-info-form";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";

export default async function ShopInfoSettingsPage() {
  await requireAdmin();
  const scope = await getBranchScope();
  const shopInfo = await getShopInfo(scope.writeBranchId ?? scope.filterBranchId);
  const t = getDictionary(await getLocale());

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={t.settings.shopInfo.title} />
      <BranchPageFilter scope={scope} />
      <ShopInfoForm shopInfo={shopInfo} />
    </div>
  );
}
