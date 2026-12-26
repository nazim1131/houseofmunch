import type {
  RealtimeKitchenEventPayload,
  RealtimeNotificationEventPayload,
  RealtimeOrderEventPayload,
} from "@/types/api";

export type DashboardRealtimeEventName =
  | "order:confirmed"
  | "admin:order_incoming"
  | "order:updated"
  | "kitchen:order_updated"
  | "notification:new";

export interface RealtimeInvalidatorOptions {
  onInvalidate: () => void;
  dedupeWindowMs?: number;
  coalesceMs?: number;
  nowMs?: () => number;
}

/**
 * Deduplicates back-to-back Socket.IO events (such as `order:confirmed` + `admin:order_incoming`
 * + `kitchen:order_updated` emitted together by the backend) and coalesces rapid bursts into a single query invalidation.
 */
export function createRealtimeInvalidator(options: RealtimeInvalidatorOptions) {
  const dedupeWindowMs = options.dedupeWindowMs ?? 4_000;
  const coalesceMs = options.coalesceMs ?? 250;
  const nowMs = options.nowMs ?? (() => Date.now());

  const seenKeys = new Map<string, number>();
  let pendingTimer: ReturnType<typeof setTimeout> | null = null;
  let handledCount = 0;
  let deduplicatedCount = 0;

  function pruneExpired(now: number) {
    for (const [key, expiresAt] of seenKeys.entries()) {
      if (expiresAt <= now) {
        seenKeys.delete(key);
      }
    }
  }

  function buildEventKey(
    eventName: DashboardRealtimeEventName,
    payload?:
      | RealtimeOrderEventPayload
      | RealtimeKitchenEventPayload
      | RealtimeNotificationEventPayload,
  ): string | null {
    if (eventName === "notification:new") {
      const notif = (payload as RealtimeNotificationEventPayload | undefined)?.notification;
      const notifId = notif?.id ?? notif?._id;
      return notifId ? `notification:${notifId}` : null;
    }

    const order = (
      payload as RealtimeOrderEventPayload | RealtimeKitchenEventPayload | undefined
    )?.order;
    if (!order) return null;
    const orderKey = order.id || order._id || order.orderNumber;
    const stamp = order.updatedAt || order.createdAt || "";
    return `order:${orderKey}:${order.status}:${stamp}`;
  }

  function scheduleInvalidate() {
    if (coalesceMs <= 0) {
      options.onInvalidate();
      return;
    }
    if (pendingTimer) return;
    pendingTimer = setTimeout(() => {
      pendingTimer = null;
      options.onInvalidate();
    }, coalesceMs);
  }

  function handleEvent(
    eventName: DashboardRealtimeEventName,
    payload?:
      | RealtimeOrderEventPayload
      | RealtimeKitchenEventPayload
      | RealtimeNotificationEventPayload,
  ): boolean {
    const now = nowMs();
    pruneExpired(now);

    const key = buildEventKey(eventName, payload);
    if (key) {
      const expiresAt = seenKeys.get(key);
      if (expiresAt !== undefined && expiresAt > now) {
        deduplicatedCount += 1;
        return false;
      }
      seenKeys.set(key, now + dedupeWindowMs);
    }

    handledCount += 1;
    scheduleInvalidate();
    return true;
  }

  function handleReconnect() {
    handledCount += 1;
    scheduleInvalidate();
  }

  function dispose() {
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
    seenKeys.clear();
  }

  return {
    handleEvent,
    handleReconnect,
    dispose,
    getStats: () => ({ handledCount, deduplicatedCount }),
  };
}
