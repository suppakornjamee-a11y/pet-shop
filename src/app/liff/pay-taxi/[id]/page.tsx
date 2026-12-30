import { LiffPetTaxiPaymentView } from "@/components/liff-pet-taxi-payment-view";

export default async function Page(props: PageProps<"/liff/pay-taxi/[id]">) {
  const { id } = await props.params;
  return <LiffPetTaxiPaymentView reminderId={id} />;
}
