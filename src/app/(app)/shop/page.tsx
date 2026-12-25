import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { ShopMenu } from "@/components/shop-menu";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { requireStaffUser } from "@/lib/auth-helpers";
import { getBranchScope } from "@/lib/branch";
import { getBranchStockMap } from "@/lib/branch-stock";

export default async function ShopPage(props: PageProps<"/shop">) {
  await requireStaffUser();
  const { tab } = await props.searchParams;
  const scope = await getBranchScope();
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
