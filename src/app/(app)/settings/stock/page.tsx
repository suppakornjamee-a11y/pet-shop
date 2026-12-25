import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { StockManager } from "@/components/settings/stock-manager";
import { ProductImportExport } from "@/components/product-import-export";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { requireStaffUser } from "@/lib/auth-helpers";
import { getBranchScope } from "@/lib/branch";
import { getBranchStockMap } from "@/lib/branch-stock";
import { BranchPageFilter } from "@/components/branch-page-filter";

export default async function StockSettingsPage() {
  await requireStaffUser();
  const scope = await getBranchScope();
  const [products, stockMap] = await Promise.all([
    prisma.product.findMany({ orderBy: { createdAt: "desc" } }),
    getBranchStockMap(scope.filterBranchId),
  ]);
  const t = getDictionary(await getLocale());
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title={t.settings.stock.title}
        action={<ProductImportExport />}
      />
      <BranchPageFilter scope={scope} />
      <StockManager
        products={products.map((p) => ({
          id: p.id,
          name: p.name,
          nameEn: p.nameEn,
          target: p.target,
          category: p.category,
          price: p.price,
          cost: p.cost,
          unit: p.unit,
          stockQty: stockMap.get(p.id) ?? 0,
          imageUrl: p.imageUrl,
          active: p.active,
        }))}
      />
    </div>
  );
}
