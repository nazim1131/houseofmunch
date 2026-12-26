import type { Order } from "@/types";

export interface PrepCountdownDisplay {
  mode: "countdown" | "delayed" | "queued" | "ready" | "completed" | "hidden" | "static";
  label: string;
  text: string | null;
  remainingSeconds: number | null;
}

/**
 * Format positive remaining seconds without ever producing "0 mins left".
 */
export function formatRemainingPrepTime(totalSeconds: number): string {
  const clamped = Math.max(1, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;

  if (mins > 0 && secs === 0) {
    return `${mins} ${mins === 1 ? "min" : "mins"} left`;
  }
  if (mins > 0) {
    return `${mins} ${mins === 1 ? "min" : "mins"} ${secs} ${secs === 1 ? "sec" : "secs"} left`;
  }
  return `${secs} ${secs === 1 ? "sec" : "secs"} left`;
}

/**
 * Compute authoritative preparation countdown from persisted `estimatedReadyAt`
 * and captured `serverClockOffsetMs`, resilient to timer drift and device clock skew.
 */
export function getEstimatedPrepCountdown(
  order: Pick<
    Order,
    | "status"
    | "prepMinutes"
    | "prepExtension"
    | "preparingAt"
    | "estimatedReadyAt"
    | "serverClockOffsetMs"
  >,
  clientNowMs: number = Date.now(),
  staticFallbackMinutes?: number,
): PrepCountdownDisplay {
  if (order.status === "Cancelled" || order.status === "Rejected") {
    return {
      mode: "hidden",
      label: "Estimated Prep Time",
      text: null,
      remainingSeconds: null,
    };
  }

  if (order.status === "Ready for Pickup") {
    return {
      mode: "ready",
      label: "Order Status",
      text: "Ready for Pickup",
      remainingSeconds: null,
    };
  }

  if (order.status === "Completed") {
    return {
      mode: "completed",
      label: "Order Status",
      text: "Order Completed",
      remainingSeconds: null,
    };
  }

  const deadlineMs = order.estimatedReadyAt ? Date.parse(order.estimatedReadyAt) : Number.NaN;
  const hasValidDeadline = Number.isFinite(deadlineMs);

  if (order.status === "Preparing" && hasValidDeadline) {
    const authoritativeNowMs = clientNowMs + (order.serverClockOffsetMs ?? 0);
    const remainingMs = deadlineMs - authoritativeNowMs;

    if (remainingMs <= 0) {
      return {
        mode: "delayed",
        label: "Estimated Prep Time",
        text: "Preparation taking longer than expected",
        remainingSeconds: 0,
      };
    }

    const remainingSeconds = Math.ceil(remainingMs / 1000);
    return {
      mode: "countdown",
      label: "Estimated Prep Time",
      text: formatRemainingPrepTime(remainingSeconds),
      remainingSeconds,
    };
  }

  const totalEstimatedMins = Math.max(1, (order.prepMinutes ?? 15) + (order.prepExtension ?? 0));

  if (order.status === "Accepted" || order.status === "Pending" || order.status === "New") {
    return {
      mode: "queued",
      label: "Estimated Prep Time",
      text: `${totalEstimatedMins} ${totalEstimatedMins === 1 ? "min" : "mins"} (Starts soon)`,
      remainingSeconds: null,
    };
  }

  const fallbackMins = staticFallbackMinutes ?? totalEstimatedMins;
  if (fallbackMins <= 0) {
    return {
      mode: "delayed",
      label: "Estimated Prep Time",
      text: "Preparation taking longer than expected",
      remainingSeconds: 0,
    };
  }

  return {
    mode: "static",
    label: "Estimated Prep Time",
    text: `${fallbackMins} ${fallbackMins === 1 ? "min" : "mins"} left`,
    remainingSeconds: fallbackMins * 60,
  };
}
