import { useState } from "react";
import { toast } from "sonner";
import { shouldUseBackendApi } from "@/services/api";
import { orderService } from "@/services/order-service";
import { orderActions } from "@/stores/orders-store";
import { MAX_PREP_EXTENSION } from "@/lib/pricing";
import { getAllowedStageActions, getOrderStageMetadata } from "@/lib/order-workflow";
import type { Order, OrderStatus } from "@/types";

export function ManagerOrderActions({
  order,
  onOpenExtendPrep,
  hideTerminalLabel = false,
}: {
  order: Order;
  onOpenExtendPrep?: () => void;
  hideTerminalLabel?: boolean;
}) {
  const apiMode = shouldUseBackendApi();
  const [busy, setBusy] = useState(false);
  const allowedActions = getAllowedStageActions(order, "manager");
  const stageMeta = getOrderStageMetadata(order);

  async function advance(
    backendStatus: "CONFIRMED" | "PREPARING" | "READY" | "COMPLETED",
    demoStatus: OrderStatus,
  ) {
    if (busy) return;
    if (!apiMode) {
      orderActions.setStatus(order.id, demoStatus);
      toast.success(
        `Demo: #${order.id} moved to ${getOrderStageMetadata(backendStatus).shortLabel}.`,
      );
      return;
    }
    setBusy(true);
    try {
      const updated = await orderService.updateManagerStatus(order.id, backendStatus);
      toast.success(`#${updated.id} updated to ${getOrderStageMetadata(updated).shortLabel}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update order status.");
    } finally {
      setBusy(false);
    }
  }

  if (allowedActions.length === 0) {
    if (hideTerminalLabel) return null;
    return (
      <span className="font-label text-label-sm text-light-on-surface-variant">
        {stageMeta.shortLabel}
      </span>
    );
  }

  return (
    <>
      {allowedActions.includes("accept") ? (
        <button
          type="button"
          disabled={busy}
          className="px-gutter-md py-gutter-xs rounded-full bg-success text-on-success font-label text-label-sm disabled:opacity-60"
          onClick={() => void advance("CONFIRMED", "Accepted")}
        >
          Accept Order
        </button>
      ) : null}
      {allowedActions.includes("extend") && onOpenExtendPrep ? (
        <button
          type="button"
          disabled={busy || order.prepExtension >= MAX_PREP_EXTENSION}
          className="px-gutter-md py-gutter-xs rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm disabled:opacity-50"
          onClick={onOpenExtendPrep}
        >
          {order.prepExtension >= MAX_PREP_EXTENSION
            ? `Prep Extended (+${MAX_PREP_EXTENSION}m max)`
            : "Extend Prep Time"}
        </button>
      ) : null}
      {allowedActions.includes("start_prep") ? (
        <button
          type="button"
          disabled={busy}
          className="px-gutter-md py-gutter-xs rounded-full bg-warning text-on-warning font-label text-label-sm disabled:opacity-60"
          onClick={() => void advance("PREPARING", "Preparing")}
        >
          Start Preparation
        </button>
      ) : null}
      {allowedActions.includes("mark_ready") ? (
        <button
          type="button"
          disabled={busy}
          className="px-gutter-md py-gutter-xs rounded-full bg-success text-on-success font-label text-label-sm disabled:opacity-60"
          onClick={() => void advance("READY", "Ready for Pickup")}
        >
          Mark Ready for Pickup
        </button>
      ) : null}
      {allowedActions.includes("complete") ? (
        <button
          type="button"
          disabled={busy}
          className="px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm disabled:opacity-60"
          onClick={() => void advance("COMPLETED", "Completed")}
        >
          Complete Order
        </button>
      ) : null}
    </>
  );
}
