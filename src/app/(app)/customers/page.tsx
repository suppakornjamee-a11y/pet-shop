import { listCustomers } from "@/app/actions/customers";
import { PageHeader } from "@/components/page-header";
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
    <div className="mx-auto max-w-6xl">
      {/* หัวหน้า + น้องหมาแมว 3 ตัวโผล่พิงขอบบนของการ์ดรายชื่อ (เฉพาะจอ md ขึ้นไป) */}
      <div className="relative flow-root md:min-h-[9.5rem] md:pt-6">
        <PageHeader
          title={t.customers.title}
          description={t.customers.subtitle}
          icon={<PawPrint className="h-full w-full" />}
        />
        <PawPrint className="pointer-events-none absolute top-2 right-[27rem] hidden h-9 w-9 -rotate-12 text-primary/20 lg:block" />
        <PawPrint className="pointer-events-none absolute top-12 right-[1.5rem] hidden h-8 w-8 rotate-12 text-primary/20 lg:block" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/customers-peeking-pets.png"
          alt=""
          aria-hidden
          className="pointer-events-none absolute right-10 bottom-0 z-10 hidden w-[21rem] translate-y-[3px] select-none md:block lg:right-14 lg:w-[23rem]"
        />
      </div>
      <CustomerTable initial={initial as CustomerRow[]} />
    </div>
  );
}
