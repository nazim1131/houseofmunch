import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/services/api-client";
import { dashboardApi, dashboardKeys } from "@/services/dashboard-api";
import { notificationsApi, notificationsKeys } from "@/services/notifications-api";
import { getRealtimeSocket } from "@/services/socket-client";
import type {
  RealtimeNotificationEventPayload,
  RealtimeOrderEventPayload,
} from "@/types/api";
import { getLastNDaysLocalRange, getTodayLocalRange } from "@/utils/formatters";
import { createRealtimeInvalidator } from "@/utils/realtime-events";

export function useDashboardData() {
  const { status } = useAuth();
  const queryClient = useQueryClient();
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [realtimeConnected, setRealtimeConnected] = useState<boolean>(() =>
    Boolean(getRealtimeSocket()?.connected),
  );
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);

  const todayRange = useMemo(() => getTodayLocalRange(), []);
  const analyticsRange = useMemo(() => getLastNDaysLocalRange(7), []);

  const enabled = status === "authenticated";

  const dashboardQuery = useQuery({
    queryKey: dashboardKeys.overview(todayRange),
    queryFn: async () => {
      const data = await dashboardApi.getDashboard(todayRange);
      setLastUpdatedAt(new Date());
      return data;
    },
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
  });

  const analyticsQuery = useQuery({
    queryKey: dashboardKeys.analytics(analyticsRange),
    queryFn: () => dashboardApi.getAnalytics(analyticsRange),
    enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
  });

  const unreadQuery = useQuery({
    queryKey: notificationsKeys.unreadCount(),
    queryFn: () => notificationsApi.getUnreadCount(),
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
  });

  const invalidateDashboardQueries = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
  }, [queryClient]);

  useEffect(() => {
    if (!enabled) return;
    const socket = getRealtimeSocket();
    if (!socket) {
      return;
    }

    const invalidator = createRealtimeInvalidator({
      onInvalidate: invalidateDashboardQueries,
    });

    const onOrderConfirmed = (payload: RealtimeOrderEventPayload) => {
      invalidator.handleEvent("order:confirmed", payload);
    };
    const onAdminOrderIncoming = (payload: RealtimeOrderEventPayload) => {
      invalidator.handleEvent("admin:order_incoming", payload);
    };
    const onOrderUpdated = (payload: RealtimeOrderEventPayload) => {
      invalidator.handleEvent("order:updated", payload);
    };
    const onNotificationNew = (payload: RealtimeNotificationEventPayload) => {
      invalidator.handleEvent("notification:new", payload);
    };
    const onConnect = () => {
      setRealtimeConnected(true);
      invalidator.handleReconnect();
    };
    const onDisconnect = () => {
      setRealtimeConnected(false);
    };

    const initialSyncTimer = setTimeout(() => {
      setRealtimeConnected(socket.connected);
    }, 0);

    socket.on("order:confirmed", onOrderConfirmed);
    socket.on("admin:order_incoming", onAdminOrderIncoming);
    socket.on("order:updated", onOrderUpdated);
    socket.on("notification:new", onNotificationNew);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    return () => {
      clearTimeout(initialSyncTimer);
      socket.off("order:confirmed", onOrderConfirmed);
      socket.off("admin:order_incoming", onAdminOrderIncoming);
      socket.off("order:updated", onOrderUpdated);
      socket.off("notification:new", onNotificationNew);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      invalidator.dispose();
    };
  }, [enabled, invalidateDashboardQueries]);

  const refresh = useCallback(async () => {
    if (isManualRefreshing) return;
    setIsManualRefreshing(true);
    try {
      await Promise.all([
        dashboardQuery.refetch(),
        analyticsQuery.refetch(),
        unreadQuery.refetch(),
      ]);
    } finally {
      setIsManualRefreshing(false);
    }
  }, [isManualRefreshing, dashboardQuery, analyticsQuery, unreadQuery]);

  const primaryError = dashboardQuery.error;
  const isForbiddenError =
    primaryError instanceof ApiError && primaryError.isForbidden;

  return {
    dashboard: dashboardQuery.data,
    analytics: analyticsQuery.data,
    unreadCount: unreadQuery.data?.unreadCount ?? 0,
    isLoading: dashboardQuery.isLoading,
    isRefreshing: isManualRefreshing,
    isAnalyticsLoading: analyticsQuery.isLoading,
    error: primaryError,
    analyticsError: analyticsQuery.error,
    isForbiddenError,
    realtimeConnected,
    lastUpdatedAt,
    refresh,
  };
}
