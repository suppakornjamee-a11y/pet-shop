import { ServiceHistoryList } from "@/components/service-history-list";
import { resolveHistoryRange } from "@/lib/history-range";

export default async function OtherOrdersPage(props: PageProps<"/orders/other">) {
  const searchParams = await props.searchParams;
  const status = typeof searchParams.status === "string" ? searchParams.status : "all";

  return (
    <ServiceHistoryList
      queueType="OTHER"
      basePath="/orders/other"
      status={status}
      range={resolveHistoryRange(searchParams)}
    />
  );
}
