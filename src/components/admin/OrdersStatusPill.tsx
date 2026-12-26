import type { OrderStatus } from "@/types";
import { getOrderStageMetadata } from "@/lib/order-workflow";
import { mapFrontendStatusToBackend } from "@/services/backend-mappers";

export function OrdersStatusPill({ status }: { status: OrderStatus }) {
  const meta = getOrderStageMetadata(mapFrontendStatusToBackend(status));
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap px-gutter-md py-gutter-xs rounded-full ${meta.pillClass} font-label text-label-sm`}
    >
      {meta.shortLabel}
    </span>
  );
}
