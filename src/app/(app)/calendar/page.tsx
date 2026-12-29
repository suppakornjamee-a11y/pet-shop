import { requireUser } from "@/lib/auth-helpers";
import { ServiceSlotCalendar } from "@/components/service-slot-calendar";

/** จองอาบน้ำ — ตารางคิวรายช่วงเวลา × วันที่ แบบหน้าจองที่พัก (พูลคิวอาบน้ำ) */
export default async function CalendarPage(props: PageProps<"/calendar">) {
  await requireUser();
  return <ServiceSlotCalendar queueType="BATH" searchParams={await props.searchParams} />;
}
