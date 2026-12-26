/**
 * Pure, unit-testable push notification routing and deduplication helpers.
 */

export interface OrderNavigationTarget {
  orderKey: string;
  route: string;
}

export function extractOrderNavigationTarget(
  data?: Record<string, unknown> | null,
): OrderNavigationTarget | null {
  if (!data || typeof data !== "object") return null;

  const orderNumber =
    typeof data.orderNumber === "string" ? data.orderNumber.trim() : "";
  if (orderNumber && orderNumber !== "TEST-ALERT") {
    return {
      orderKey: orderNumber,
      route: `/orders/${encodeURIComponent(orderNumber)}`,
    };
  }

  const orderId = typeof data.orderId === "string" ? data.orderId.trim() : "";
  if (orderId && orderId !== "test-alert") {
    return {
      orderKey: orderId,
      route: `/orders/${encodeURIComponent(orderId)}`,
    };
  }

  return null;
}

export function extractOrderRouteTarget(
  data?: Record<string, unknown> | null,
): string | null {
  return extractOrderNavigationTarget(data)?.route ?? null;
}

/**
 * Prevents pushing a duplicate `/orders/[orderId]` entry onto the navigation stack
 * when the Owner is already viewing that exact order.
 */
export function shouldPushOrderRoute(
  currentPathname: string | null | undefined,
  targetRoute: string,
): boolean {
  if (!currentPathname) return true;
  try {
    return decodeURIComponent(currentPathname) !== decodeURIComponent(targetRoute);
  } catch {
    return currentPathname !== targetRoute;
  }
}

export function createAlertDeduplicator(
  windowMs: number = 30_000,
  nowMs: () => number = () => Date.now(),
) {
  const seen = new Map<string, number>();

  function prune(now: number) {
    for (const [k, exp] of seen.entries()) {
      if (exp <= now) seen.delete(k);
    }
  }

  /**
   * Returns true if this order has NOT been alerted recently (and records it),
   * or false if a recent Socket.IO or FCM alert already fired for it.
   */
  function claimAlert(orderKey?: string | null): boolean {
    const normalized = typeof orderKey === "string" ? orderKey.trim() : "";
    if (!normalized) return true;
    const now = nowMs();
    prune(now);

    const existing = seen.get(normalized);
    if (existing !== undefined && existing > now) {
      return false;
    }
    seen.set(normalized, now + windowMs);
    return true;
  }

  function clear() {
    seen.clear();
  }

  return { claimAlert, clear };
}

export function createNotificationTapDeduplicator(
  windowMs: number = 5_000,
  nowMs: () => number = () => Date.now(),
) {
  const handled = new Map<string, number>();

  function shouldNavigate(responseId?: string | null): boolean {
    const normalized = typeof responseId === "string" ? responseId.trim() : "";
    if (!normalized) return true;
    const now = nowMs();
    for (const [k, exp] of handled.entries()) {
      if (exp <= now) handled.delete(k);
    }
    const existing = handled.get(normalized);
    if (existing !== undefined && existing > now) {
      return false;
    }
    handled.set(normalized, now + windowMs);
    return true;
  }

  return { shouldNavigate };
}
