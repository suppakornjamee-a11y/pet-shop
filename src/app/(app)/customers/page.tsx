import { listCustomers } from "@/app/actions/customers";
import { PawPrint } from "@/components/dashboard-illustrations";
import { CustomerTable, type CustomerRow } from "@/components/customer-table";
import { getDictionary } from "@/i18n/get-dictionary";
import { getLocale } from "@/i18n/get-locale";
import { requireStaffUser } from "@/lib/auth-helpers";

export default async function CustomersPage() {
  await requireStaffUser();
  const initial = await listCustomers({});
  const t = getDictionary(await getLocale());

  return (
    <div className="relative mx-auto max-w-[1400px]">
      {/* ลายอุ้งเท้าชมพูจาง ๆ ด้านบน (ไม่รับคลิก) — แบบเดียวกับหน้าประวัติการจอง */}
      <div aria-hidden className="pointer-events-none absolute -top-3 right-48 hidden h-16 w-72 select-none lg:block">
        <PawPrint className="absolute top-0 right-10 h-8 w-8 rotate-12 text-primary/15" />
        <PawPrint className="absolute top-8 right-32 h-5 w-5 -rotate-12 text-primary/10" />
      </div>

      {/* การ์ดตารางประวัติลูกค้า */}
      <div className="relative">
        <div className="relative overflow-hidden rounded-3xl border border-pink-100/90 bg-white shadow-[0_4px_20px_rgba(236,72,153,0.06)] dark:border-border dark:bg-card">
          <CustomerTable
            initial={initial as CustomerRow[]}
            title={t.customers.title}
            subtitle={t.customers.subtitle}
          />
        </div>
      </div>
    </div>
  );
}
