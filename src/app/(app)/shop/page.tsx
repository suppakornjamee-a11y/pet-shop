import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { ShopMenu } from "@/components/shop-menu";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { requireStaffUser } from "@/lib/auth-helpers";
import { getBranchScope } from "@/lib/branch";
import { getBranchStockMap } from "@/lib/branch-stock";
import { BranchPageFilter } from "@/components/branch-page-filter";

export default async function ShopPage(props: PageProps<"/shop">) {
  await requireStaffUser();
  const { tab, branch } = await props.searchParams;
  const scope = await getBranchScope(typeof branch === "string" ? branch : undefined);
  const [products, stockMap] = await Promise.all([
    prisma.product.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
    }),
    getBranchStockMap(scope.writeBranchId ?? scope.filterBranchId),
  ]);
  const t = getDictionary(await getLocale());

  const toMenuItem = (p: (typeof products)[number]) => ({
    id: p.id,
    name: p.name,
    nameEn: p.nameEn,
    category: p.category,
    price: p.price,
    unit: p.unit,
    stockQty: stockMap.get(p.id) ?? 0,
    imageUrl: p.imageUrl,
  });

  return (
    <div className="mx-auto max-w-7xl">
      <BranchPageFilter scope={scope} />
      {scope.isManager && !scope.writeBranchId && (
        <p className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          {t.branch.pickBranchToSave}
        </p>
      )}
      <ShopMenu
        header={
          <PageHeader
            title={t.shop.title}
            description={t.shop.subtitle}
          />
        }
        defaultTab={tab === "pet" ? "pet" : "human"}
        humanProducts={products.filter((p) => p.target === "HUMAN").map(toMenuItem)}
        petProducts={products.filter((p) => p.target === "PET").map(toMenuItem)}
      />
    </div>
  );
}
