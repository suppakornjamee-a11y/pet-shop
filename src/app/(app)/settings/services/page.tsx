import { prisma } from "@/lib/prisma";
import { ServiceManager } from "@/components/settings/service-manager";
import { requireStaffUser } from "@/lib/auth-helpers";

export default async function ServicesSettingsPage() {
  await requireStaffUser();
  const services = await prisma.service.findMany({
    orderBy: [{ category: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
  });

  return (
    <div className="mx-auto max-w-[1800px]">
      <ServiceManager services={services} />
    </div>
  );
}
