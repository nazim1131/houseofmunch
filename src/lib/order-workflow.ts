import { mapFrontendStatusToBackend } from "@/services/backend-mappers";
import type { BackendOrderStatus, Order, OrderStatus } from "@/types";

export type OrderWorkflowRole = "admin" | "manager";

export type OrderWorkflowActionKey =
  "accept" | "reject" | "extend" | "start_prep" | "mark_ready" | "complete";

export interface OrderStageMetadata {
  backendStatus: BackendOrderStatus;
  badgeLabel: string;
  shortLabel: string;
  stageSubtitle: string;
  pillClass: string;
  isTerminal: boolean;
}

export function resolveOrderBackendStatus(
  order: Pick<Order, "status" | "backendStatus">,
): BackendOrderStatus {
  return order.backendStatus ?? mapFrontendStatusToBackend(order.status);
}

export function getOrderStageMetadata(
  statusOrOrder: BackendOrderStatus | Pick<Order, "status" | "backendStatus">,
): OrderStageMetadata {
  const backendStatus =
    typeof statusOrOrder === "string" ? statusOrOrder : resolveOrderBackendStatus(statusOrOrder);

  switch (backendStatus) {
    case "PENDING_PAYMENT":
      return {
        backendStatus,
        badgeLabel: "PENDING PAYMENT",
        shortLabel: "Pending Payment",
        stageSubtitle: "Awaiting customer Razorpay payment confirmation",
        pillClass: "bg-warning text-on-warning",
        isTerminal: false,
      };
    case "PENDING_ACCEPTANCE":
      return {
        backendStatus,
        badgeLabel: "NEW / AWAITING ACCEPTANCE",
        shortLabel: "New / Awaiting Acceptance",
        stageSubtitle: "Paid order waiting for kitchen acceptance",
        pillClass: "bg-primary-red text-light-on-primary",
        isTerminal: false,
      };
    case "CONFIRMED":
      return {
        backendStatus,
        badgeLabel: "ACCEPTED — WAITING FOR PREPARATION",
        shortLabel: "Accepted",
        stageSubtitle: "Accepted by staff — ready to start kitchen preparation",
        pillClass: "bg-light-secondary-container text-light-on-secondary-container",
        isTerminal: false,
      };
    case "PREPARING":
      return {
        backendStatus,
        badgeLabel: "PREPARING",
        shortLabel: "Preparing",
        stageSubtitle: "Cooking in kitchen with active deadline countdown",
        pillClass: "bg-primary-yellow text-light-on-secondary",
        isTerminal: false,
      };
    case "READY":
      return {
        backendStatus,
        badgeLabel: "READY FOR PICKUP",
        shortLabel: "Ready for Pickup",
        stageSubtitle: "Packed and waiting for delivery handoff",
        pillClass: "bg-success text-on-success",
        isTerminal: false,
      };
    case "COMPLETED":
      return {
        backendStatus,
        badgeLabel: "COMPLETED",
        shortLabel: "Completed",
        stageSubtitle: "Order fulfilled — read-only",
        pillClass: "bg-light-surface-container-high text-light-on-surface-variant",
        isTerminal: true,
      };
    case "REJECTED":
      return {
        backendStatus,
        badgeLabel: "REJECTED",
        shortLabel: "Rejected",
        stageSubtitle: "Order rejected — terminal state",
        pillClass: "bg-error text-on-error",
        isTerminal: true,
      };
    case "CANCELLED":
      return {
        backendStatus,
        badgeLabel: "CANCELLED",
        shortLabel: "Cancelled",
        stageSubtitle: "Order cancelled — terminal state",
        pillClass: "bg-error text-on-error",
        isTerminal: true,
      };
  }
}

export function getOrderStageLabelByFrontendStatus(status: OrderStatus): string {
  return getOrderStageMetadata(mapFrontendStatusToBackend(status)).shortLabel;
}

/**
 * Returns ONLY the operational actions permitted for an order's backend status and role.
 * Preserves existing Manager RBAC (Managers cannot reject or cancel orders).
 */
export function getAllowedStageActions(
  order: Pick<Order, "status" | "backendStatus">,
  role: OrderWorkflowRole,
): readonly OrderWorkflowActionKey[] {
  const stage = resolveOrderBackendStatus(order);

  switch (stage) {
    case "PENDING_ACCEPTANCE":
      return role === "admin" ? ["accept", "reject", "extend"] : ["accept", "extend"];
    case "CONFIRMED":
      return ["start_prep"];
    case "PREPARING":
      return ["mark_ready"];
    case "READY":
      return ["complete"];
    case "PENDING_PAYMENT":
    case "COMPLETED":
    case "REJECTED":
    case "CANCELLED":
      return [];
  }
}

export function formatOrderTimestamp(iso?: string): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}
