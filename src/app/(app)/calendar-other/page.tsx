import { requireUser } from "@/lib/auth-helpers";
import { ServiceSlotCalendar } from "@/components/service-slot-calendar";

/** จองบริการอื่นๆ — ตารางคิวรายช่วงเวลา × วันที่ แบบหน้าจองที่พัก (พูลคิวบริการอื่นๆ แยกจากอาบน้ำ) */
export default async function CalendarOtherPage(props: PageProps<"/calendar-other">) {
  await requireUser();
  return <ServiceSlotCalendar queueType="OTHER" searchParams={await props.searchParams} />;
}
