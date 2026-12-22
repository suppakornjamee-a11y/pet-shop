import { ServiceHistoryList } from "@/components/service-history-list";

export default async function PetTaxiOrdersPage(props: PageProps<"/orders/pet-taxi">) {
  const searchParams = await props.searchParams;
  const status = typeof searchParams.status === "string" ? searchParams.status : "all";
  const date = typeof searchParams.date === "string" ? searchParams.date : undefined;

  return <ServiceHistoryList queueType="PET_TAXI" basePath="/orders/pet-taxi" status={status} date={date} />;
}
