import { ServiceHistoryList } from "@/components/service-history-list";
import { resolveHistoryRange } from "@/lib/history-range";

export default async function BathOrdersPage(props: PageProps<"/orders/bath">) {
  const searchParams = await props.searchParams;
  const status = typeof searchParams.status === "string" ? searchParams.status : "all";

  return (
    <ServiceHistoryList
      queueType="BATH"
      basePath="/orders/bath"
      status={status}
      range={resolveHistoryRange(searchParams)}
    />
  );
}
