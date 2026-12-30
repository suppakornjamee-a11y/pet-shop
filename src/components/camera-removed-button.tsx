"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Loader2 } from "lucide-react";
import { markCameraRemoved } from "@/app/actions/orders";
import { notifyStaffAlertsChanged } from "@/lib/staff-alerts-signal";
import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";

/** ปุ่ม "ลบกล้องแล้ว" — กดแล้วรายการเตือนลบกล้องของออเดอร์นี้หายไปจากการ์ดแจ้งเตือนและกระดิ่งของทุกคน */
export function CameraRemovedButton({ orderId, className }: { orderId: string; className?: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function markRemoved() {
    startTransition(async () => {
      const res = await markCameraRemoved(orderId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message);
      router.refresh();
      notifyStaffAlertsChanged();
    });
  }

  return (
    <Button type="button" size="sm" variant="outline" className={className} disabled={isPending} onClick={markRemoved}>
      {isPending ? <Loader2 className="animate-spin" /> : <Check />}
      {t.notifications.cameraDone}
    </Button>
  );
}
