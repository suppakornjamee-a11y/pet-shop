import { requireUser } from "@/lib/auth-helpers";
import { branchWhere, getBranchScope, requestedBranchParam } from "@/lib/branch";
import { HISTORY_MAX_ROWS, historyFileDate, historyQueryRange, resolveHistoryRange } from "@/lib/history-range";
import { loadPetTaxiCustomers, loadPetTaxiReminders } from "@/lib/pet-taxi-data";
import { todayThaiStr } from "@/lib/slots";
import { BranchPageFilter } from "@/components/branch-page-filter";
import { PawPrint } from "@/components/dashboard-illustrations";
import { DateRangeFilter } from "@/components/date-range-filter";
import { HistoryLimitNotice } from "@/components/history-limit-notice";
import { PetTaxiHistory } from "@/components/pet-taxi-history";
import { ServiceHistoryTabs } from "@/components/service-history-tabs";
import { getLocale } from "@/i18n/get-locale";

/** ประวัติการจอง Pet Taxi — โครงเดียวกับหน้าประวัติจองอาบน้ำ/บริการอื่นๆ
 * คิวแท็กซี่ไม่มีออเดอร์/การเงิน จึงมีแค่สถานะจองแล้วกับจัดส่งแล้ว · กรองตามวันที่นัด */
export default async function PetTaxiHistoryPage(props: PageProps<"/orders/pet-taxi">) {
  await requireUser();
  const searchParams = await props.searchParams;
  const scope = await getBranchScope(requestedBranchParam(searchParams));
  const locale = await getLocale();
  // ครั้งแรกที่เข้าหน้านี้คือวันนี้วันเดียว
  const range = resolveHistoryRange(searchParams);
  const { start, end } = historyQueryRange(range);

  const [reminders, customers] = await Promise.all([
    loadPetTaxiReminders({
      where: { ...branchWhere(scope), scheduledAt: { gte: start, lt: end } },
      // นัดล่าสุดอยู่บนสุด
      orderBy: [{ scheduledAt: "desc" }, { createdAt: "desc" }],
      take: HISTORY_MAX_ROWS,
    }),
    loadPetTaxiCustomers(),
  ]);

  return (
    <div className="relative mx-auto max-w-[1800px]">
      {/* ลายอุ้งเท้าชมพูจาง ๆ ด้านบน (ไม่รับคลิก) */}
      <div aria-hidden className="pointer-events-none absolute -top-3 right-48 hidden h-16 w-72 select-none lg:block">
        <PawPrint className="absolute top-0 right-10 h-8 w-8 rotate-12 text-primary/15" />
        <PawPrint className="absolute top-8 right-32 h-5 w-5 -rotate-12 text-primary/10" />
      </div>

      <BranchPageFilter scope={scope} />
      <div className="relative mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ServiceHistoryTabs kind="TAXI" active="history" />
        <div className="shrink-0">
          <DateRangeFilter from={range.from} to={range.to} basePath="/orders/pet-taxi" />
        </div>
      </div>

      <HistoryLimitNotice count={reminders.length} en={locale === "en"} />
      <PetTaxiHistory
        reminders={reminders}
        customers={customers}
        today={todayThaiStr()}
        fileDate={historyFileDate(range)}
      />
    </div>
  );
}
