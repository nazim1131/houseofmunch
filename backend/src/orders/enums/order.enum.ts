export enum OrderLifecycleStatus {
  PENDING_PAYMENT = "PENDING_PAYMENT",
  PENDING_ACCEPTANCE = "PENDING_ACCEPTANCE",
  CONFIRMED = "CONFIRMED",
  PREPARING = "PREPARING",
  READY = "READY",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
  REJECTED = "REJECTED",
}

export enum OrderPaymentStatus {
  PENDING = "PENDING",
  PAID = "PAID",
  FAILED = "FAILED",
  REFUND_PENDING = "REFUND_PENDING",
  REFUNDED = "REFUNDED",
}

export function mapOrderDisplayStatus(status: OrderLifecycleStatus): string {
  switch (status) {
    case OrderLifecycleStatus.PENDING_PAYMENT:
      return "Pending Payment";
    case OrderLifecycleStatus.PENDING_ACCEPTANCE:
      return "New / Awaiting Acceptance";
    case OrderLifecycleStatus.CONFIRMED:
      return "Accepted";
    case OrderLifecycleStatus.PREPARING:
      return "Preparing";
    case OrderLifecycleStatus.READY:
      return "Ready for Pickup";
    case OrderLifecycleStatus.COMPLETED:
      return "Completed";
    case OrderLifecycleStatus.REJECTED:
      return "Rejected";
    case OrderLifecycleStatus.CANCELLED:
      return "Cancelled";
  }
}

export const ALLOWED_ORDER_TRANSITIONS: Record<
  OrderLifecycleStatus,
  readonly OrderLifecycleStatus[]
> = {
  // Payment verification transitions PENDING_PAYMENT -> PENDING_ACCEPTANCE internally.
  [OrderLifecycleStatus.PENDING_PAYMENT]: [
    OrderLifecycleStatus.CANCELLED,
    OrderLifecycleStatus.REJECTED,
  ],
  [OrderLifecycleStatus.PENDING_ACCEPTANCE]: [
    OrderLifecycleStatus.CONFIRMED,
    OrderLifecycleStatus.CANCELLED,
    OrderLifecycleStatus.REJECTED,
  ],
  [OrderLifecycleStatus.CONFIRMED]: [
    OrderLifecycleStatus.PREPARING,
    OrderLifecycleStatus.CANCELLED,
    OrderLifecycleStatus.REJECTED,
  ],
  [OrderLifecycleStatus.PREPARING]: [OrderLifecycleStatus.READY],
  [OrderLifecycleStatus.READY]: [OrderLifecycleStatus.COMPLETED],
  [OrderLifecycleStatus.COMPLETED]: [],
  [OrderLifecycleStatus.CANCELLED]: [],
  [OrderLifecycleStatus.REJECTED]: [],
};

export function canCustomerCancelOrder(status: OrderLifecycleStatus): boolean {
  return (
    status === OrderLifecycleStatus.PENDING_PAYMENT ||
    status === OrderLifecycleStatus.PENDING_ACCEPTANCE ||
    status === OrderLifecycleStatus.CONFIRMED
  );
}
