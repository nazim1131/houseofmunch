import type { OrderLifecycleStatus, OrderPaymentStatus } from "@/types/api";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const inrWholeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/**
 * Formats a rupee amount (not paise) using Indian numbering (`en-IN`).
 * Backend dashboard/order views already expose rupee-denominated fields (`paidRevenue`, `total`, `revenue`).
 */
export function formatInr(amountRupees: number | null | undefined, options?: { whole?: boolean }): string {
  const safe = typeof amountRupees === "number" && Number.isFinite(amountRupees) ? amountRupees : 0;
  return options?.whole ? inrWholeFormatter.format(Math.round(safe)) : inrFormatter.format(safe);
}

export function formatLocalDate(dateInput?: string | Date | null): string {
  if (!dateInput) return "—";
  const parsed = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatLocalTime(dateInput?: string | Date | null): string {
  if (!dateInput) return "—";
  const parsed = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatShortSeriesDate(dateKey: string): string {
  if (!dateKey || dateKey === "unknown") return "—";
  const parsed = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateKey;
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

/**
 * Returns today's local day boundaries as ISO-8601 UTC timestamps so backend `parseDateRange`
 * filters orders created during the Owner's local calendar day.
 */
export function getTodayLocalRange(now: Date = new Date()): { from: string; to: string } {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  return {
    from: start.toISOString(),
    to: end.toISOString(),
  };
}

/**
 * Returns the last N local calendar days (inclusive of today) as ISO-8601 UTC boundaries.
 */
export function getLastNDaysLocalRange(days: number, now: Date = new Date()): { from: string; to: string } {
  const safeDays = Math.max(1, Math.floor(days));
  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - (safeDays - 1),
    0,
    0,
    0,
    0,
  );
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  return {
    from: start.toISOString(),
    to: end.toISOString(),
  };
}

export type StatusTone = "warning" | "info" | "success" | "error" | "neutral";

export function getOrderStatusBadge(
  status: OrderLifecycleStatus,
  displayStatus?: string,
): { label: string; tone: StatusTone } {
  switch (status) {
    case "PENDING_ACCEPTANCE":
      return { label: displayStatus || "Awaiting Acceptance", tone: "warning" };
    case "CONFIRMED":
      return { label: displayStatus || "Confirmed", tone: "info" };
    case "PREPARING":
      return { label: displayStatus || "Preparing", tone: "warning" };
    case "READY":
      return { label: displayStatus || "Ready for Pickup", tone: "success" };
    case "COMPLETED":
      return { label: displayStatus || "Completed", tone: "success" };
    case "CANCELLED":
      return { label: displayStatus || "Cancelled", tone: "error" };
    case "REJECTED":
      return { label: displayStatus || "Rejected", tone: "error" };
    case "PENDING_PAYMENT":
    default:
      return { label: displayStatus || "Pending Payment", tone: "neutral" };
  }
}

export function getPaymentStatusBadge(
  paymentStatus: OrderPaymentStatus,
): { label: string; tone: StatusTone } {
  switch (paymentStatus) {
    case "PAID":
      return { label: "Paid", tone: "success" };
    case "REFUND_PENDING":
      return { label: "Refund Pending", tone: "warning" };
    case "REFUNDED":
      return { label: "Refunded", tone: "neutral" };
    case "FAILED":
      return { label: "Failed", tone: "error" };
    case "PENDING":
    default:
      return { label: "Pending", tone: "warning" };
  }
}
