import { prisma } from "@/lib/prisma";
import { RoomManager } from "@/components/settings/room-manager";
import { RoomCategoryManager } from "@/components/settings/room-category-manager";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { requireStaffUser } from "@/lib/auth-helpers";
import { branchWhere, getBranchScope } from "@/lib/branch";
import { BranchPageFilter } from "@/components/branch-page-filter";

// หน้าตาเดียวกับแท็บจอง/ประวัติ (ServiceHistoryTabs) แต่สลับในหน้าเดียวกัน ไม่ได้เปลี่ยนลิงก์
const tabClass =
  "h-auto flex-none rounded-full border-0 px-6 py-2.5 text-base font-medium text-neutral-600 hover:text-neutral-900 data-active:bg-gradient-to-b data-active:from-[#ff6ba8] data-active:to-[#f03e88] data-active:font-semibold data-active:text-white data-active:hover:text-white group-data-[variant=default]/tabs-list:data-active:shadow-[0_6px_16px_rgba(240,62,136,0.28)] sm:px-7 sm:py-3 sm:text-lg dark:text-neutral-300 dark:hover:text-white dark:data-active:text-white";

export default async function RoomsSettingsPage() {
  await requireStaffUser();
  const scope = await getBranchScope();
  const [categories, rooms] = await Promise.all([
    prisma.roomCategory.findMany({ where: branchWhere(scope), orderBy: { sortOrder: "asc" } }),
    prisma.room.findMany({
      where: branchWhere(scope),
      orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    }),
  ]);
  const t = getDictionary(await getLocale());

  return (
    <div className="mx-auto max-w-[1800px]">
      <BranchPageFilter scope={scope} />

      <Tabs defaultValue="rooms" className="gap-5">
        <TabsList className="gap-1 rounded-full bg-white p-1.5 shadow-[0_10px_30px_rgba(244,63,140,0.12),0_2px_8px_rgba(0,0,0,0.04)] group-data-horizontal/tabs:h-auto dark:bg-card dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
          <TabsTrigger value="rooms" className={tabClass}>
            {t.settings.rooms.tabRooms}
          </TabsTrigger>
          <TabsTrigger value="categories" className={tabClass}>
            {t.settings.rooms.tabCategories}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="rooms">
          <RoomManager
            categories={categories.map((c) => ({
              id: c.id,
              name: c.name,
              billingUnit: c.billingUnit,
              active: c.active,
            }))}
            rooms={rooms.map((r) => ({
              id: r.id,
              categoryId: r.categoryId,
              name: r.name,
              sortOrder: r.sortOrder,
              size: r.size,
              hasAir: r.hasAir,
              hasFan: r.hasFan,
              hasCctv: r.hasCctv,
              cctvModel: r.cctvModel,
              cctvSerial: r.cctvSerial,
              pricePerNight: r.pricePerNight,
              equipment: r.equipment,
              active: r.active,
            }))}
          />
        </TabsContent>

        <TabsContent value="categories">
          <RoomCategoryManager
            categories={categories.map((c) => {
              const own = rooms.filter((r) => r.categoryId === c.id);
              return {
                id: c.id,
                name: c.name,
                billingUnit: c.billingUnit,
                sortOrder: c.sortOrder,
                description: c.description,
                active: c.active,
                roomCount: own.length,
                activeRoomCount: own.filter((r) => r.active).length,
              };
            })}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
