import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { dashboardKeys } from "@/services/dashboard-api";
import { notificationsKeys } from "@/services/notifications-api";
import { ordersKeys } from "@/services/orders-api";
import { foregroundOrderAlertDeduplicator } from "@/services/push-service";
import { getRealtimeSocket } from "@/services/socket-client";
import type {
  RealtimeKitchenEventPayload,
  RealtimeNotificationEventPayload,
  RealtimeOrderEventPayload,
} from "@/types/api";
import { createRealtimeInvalidator } from "@/utils/realtime-events";

/**
 * Attaches to the single AuthContext-managed Socket.IO `/realtime` connection
 * and keeps Dashboard, New Orders, Kitchen, Ready, History, and Order Details
 * synchronized across concurrent sessions (web Admin + mobile Owner).
 */
export function useOrdersRealtimeSync() {
  const { status } = useAuth();
  const queryClient = useQueryClient();

  const invalidateAll = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ordersKeys.all });
    void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    void queryClient.invalidateQueries({ queryKey: notificationsKeys.all });
  }, [queryClient]);

  useEffect(() => {
    if (status !== "authenticated") return;
    const socket = getRealtimeSocket();
    if (!socket) return;

    const invalidator = createRealtimeInvalidator({
      onInvalidate: invalidateAll,
    });

    const onOrderConfirmed = (payload: RealtimeOrderEventPayload) => {
      if (payload?.order?.orderNumber) {
        foregroundOrderAlertDeduplicator.claimAlert(payload.order.orderNumber);
      }
      invalidator.handleEvent("order:confirmed", payload);
    };
    const onAdminOrderIncoming = (payload: RealtimeOrderEventPayload) => {
      if (payload?.order?.orderNumber) {
        foregroundOrderAlertDeduplicator.claimAlert(payload.order.orderNumber);
      }
      invalidator.handleEvent("admin:order_incoming", payload);
    };
    const onOrderUpdated = (payload: RealtimeOrderEventPayload) => {
      invalidator.handleEvent("order:updated", payload);
    };
    const onKitchenOrderUpdated = (payload: RealtimeKitchenEventPayload) => {
      invalidator.handleEvent("kitchen:order_updated", payload);
    };
    const onNotificationNew = (payload: RealtimeNotificationEventPayload) => {
      invalidator.handleEvent("notification:new", payload);
    };
    const onConnect = () => {
      invalidator.handleReconnect();
    };

    socket.on("order:confirmed", onOrderConfirmed);
    socket.on("admin:order_incoming", onAdminOrderIncoming);
    socket.on("order:updated", onOrderUpdated);
    socket.on("kitchen:order_updated", onKitchenOrderUpdated);
    socket.on("notification:new", onNotificationNew);
    socket.on("connect", onConnect);

    return () => {
      socket.off("order:confirmed", onOrderConfirmed);
      socket.off("admin:order_incoming", onAdminOrderIncoming);
      socket.off("order:updated", onOrderUpdated);
      socket.off("kitchen:order_updated", onKitchenOrderUpdated);
      socket.off("notification:new", onNotificationNew);
      socket.off("connect", onConnect);
      invalidator.dispose();
    };
  }, [status, invalidateAll]);
}
