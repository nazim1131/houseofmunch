import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/services/api-client";
import { notificationsApi, notificationsKeys } from "@/services/notifications-api";
import { colors, radii, spacing, typography } from "@/theme";
import type { InAppNotificationView } from "@/types/api";
import { formatLocalDate, formatLocalTime } from "@/utils/formatters";

type NotificationFilter = "all" | "unread" | "Orders";

export default function NotificationsScreen() {
  const router = useRouter();
  const { status: authStatus } = useAuth();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [refreshing, setRefreshing] = useState(false);

  const listParams = useMemo(
    () => ({
      ...(filter !== "all" ? { filter } : {}),
      page: 1,
      limit: 30,
    }),
    [filter],
  );

  const listQuery = useQuery({
    queryKey: notificationsKeys.list(listParams),
    queryFn: () => notificationsApi.listNotifications(listParams),
    enabled: authStatus === "authenticated",
    staleTime: 15_000,
  });

  const unreadQuery = useQuery({
    queryKey: notificationsKeys.unreadCount(),
    queryFn: () => notificationsApi.getUnreadCount(),
    enabled: authStatus === "authenticated",
    staleTime: 15_000,
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: notificationsKeys.all });
  };

  const markReadMutation = useMutation({
    mutationFn: ({ id, read }: { id: string; read: boolean }) =>
      notificationsApi.markRead(id, read),
    onSuccess: invalidateAll,
  });

  const markAllMutation = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: invalidateAll,
  });

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([listQuery.refetch(), unreadQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  }

  function handlePressNotification(item: InAppNotificationView) {
    if (!item.read && !markReadMutation.isPending) {
      markReadMutation.mutate({ id: item.id, read: true });
    }
    const target = item.orderNumber || item.orderId;
    if (target) {
      router.push(`/orders/${encodeURIComponent(target)}`);
    }
  }

  if (listQuery.isLoading && !listQuery.data) {
    return <LoadingState message="Loading notifications..." />;
  }

  if (listQuery.error && !listQuery.data) {
    const isForbidden =
      listQuery.error instanceof ApiError && listQuery.error.isForbidden;
    return (
      <ErrorState
        title={isForbidden ? "Authorization Required" : "Unable to Load Notifications"}
        message={
          isForbidden
            ? "Your session is active, but this account lacks permission to view notifications."
            : listQuery.error.message || "Could not load notifications."
        }
        onRetry={() => {
          void handleRefresh();
        }}
      />
    );
  }

  const items = listQuery.data?.items ?? [];
  const unreadCount = unreadQuery.data?.unreadCount ?? listQuery.data?.unreadCount ?? 0;

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void handleRefresh();
          }}
          tintColor={colors.brandRed}
          colors={[colors.brandRed, colors.brandYellow]}
        />
      }
    >
      <View style={styles.topBar}>
        <View style={styles.unreadBadge}>
          <Ionicons name="notifications-outline" size={15} color={colors.textOnYellow} />
          <Text style={styles.unreadBadgeText}>{unreadCount} Unread</Text>
        </View>

        {unreadCount > 0 ? (
          <Pressable
            style={[styles.markAllBtn, markAllMutation.isPending && styles.disabled]}
            disabled={markAllMutation.isPending}
            onPress={() => markAllMutation.mutate()}
          >
            {markAllMutation.isPending ? (
              <ActivityIndicator size="small" color={colors.brandRed} />
            ) : (
              <Text style={styles.markAllText}>Mark All Read</Text>
            )}
          </Pressable>
        ) : null}
      </View>

      <View style={styles.filtersRow}>
        {(
          [
            { key: "all", label: "All" },
            { key: "unread", label: "Unread" },
            { key: "Orders", label: "Orders" },
          ] as const
        ).map((tab) => {
          const active = filter === tab.key;
          return (
            <Pressable
              key={tab.key}
              style={[styles.filterPill, active && styles.filterPillActive]}
              onPress={() => setFilter(tab.key)}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {items.length === 0 ? (
        <EmptyState
          icon="notifications-off-outline"
          title="No Notifications"
          description={
            filter === "unread"
              ? "All caught up! No unread notifications."
              : "Order alerts and kitchen updates will appear here."
          }
        />
      ) : (
        <View style={styles.list}>
          {items.map((item) => (
            <Pressable
              key={item.id}
              style={[styles.card, !item.read && styles.unreadCard]}
              onPress={() => handlePressNotification(item)}
            >
              <View style={styles.cardHeader}>
                <View style={styles.titleRow}>
                  {!item.read ? <View style={styles.unreadDot} /> : null}
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                </View>
                <View style={styles.categoryPill}>
                  <Text style={styles.categoryText}>{item.category}</Text>
                </View>
              </View>

              <Text style={styles.cardDescription}>{item.description}</Text>

              <View style={styles.cardFooter}>
                <Text style={styles.timeText}>
                  {formatLocalDate(item.createdAt)} · {formatLocalTime(item.createdAt)}
                </Text>

                <View style={styles.footerActions}>
                  <Pressable
                    hitSlop={8}
                    onPress={() =>
                      markReadMutation.mutate({ id: item.id, read: !item.read })
                    }
                  >
                    <Text style={styles.toggleReadText}>
                      {item.read ? "Mark Unread" : "Mark Read"}
                    </Text>
                  </Pressable>
                  {item.orderNumber || item.orderId ? (
                    <Ionicons name="chevron-forward" size={16} color={colors.brandRed} />
                  ) : null}
                </View>
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  unreadBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.brandYellowSoft,
    borderWidth: 1,
    borderColor: colors.brandYellow,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  unreadBadgeText: {
    ...typography.label,
    color: colors.textOnYellow,
  },
  markAllBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.brandRedSoft,
  },
  markAllText: {
    ...typography.label,
    color: colors.brandRed,
  },
  filtersRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  filterPill: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
  },
  filterPillActive: {
    backgroundColor: colors.brandRed,
    borderColor: colors.brandRed,
  },
  filterText: {
    ...typography.label,
    color: colors.textSecondary,
  },
  filterTextActive: {
    color: colors.textOnBrand,
  },
  list: {
    gap: spacing.sm,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  unreadCard: {
    backgroundColor: "#FFFDF7",
    borderColor: colors.brandYellow,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    flex: 1,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.brandRed,
  },
  cardTitle: {
    ...typography.titleSm,
    color: colors.textPrimary,
    flex: 1,
  },
  categoryPill: {
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  categoryText: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  cardDescription: {
    ...typography.bodySm,
    color: colors.textSecondary,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.xs,
  },
  timeText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  footerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  toggleReadText: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.brandRed,
  },
  disabled: {
    opacity: 0.6,
  },
});
