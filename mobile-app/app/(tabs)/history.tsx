import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { OrderCard } from "@/components/orders";
import { EmptyState, ErrorState, LoadingState, ScreenHeader } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useOrderMutations } from "@/hooks/useOrderMutations";
import { ApiError } from "@/services/api-client";
import { ordersApi, ordersKeys } from "@/services/orders-api";
import { colors, radii, spacing, typography } from "@/theme";

type HistoryStatusFilter = "COMPLETED" | "REJECTED" | "CANCELLED" | "ARCHIVED";

const STATUS_TABS: { key: HistoryStatusFilter; label: string }[] = [
  { key: "COMPLETED", label: "Completed" },
  { key: "REJECTED", label: "Rejected" },
  { key: "CANCELLED", label: "Cancelled" },
  { key: "ARCHIVED", label: "Archived" },
];

const PAGE_LIMIT = 20;

export default function OrderHistoryScreen() {
  const router = useRouter();
  const { status: authStatus } = useAuth();
  const { restoreOrder, isRestoring, activeOrderId } = useOrderMutations();
  const [statusFilter, setStatusFilter] = useState<HistoryStatusFilter>("COMPLETED");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);

  const queryParams = useMemo(
    () => ({
      ...(statusFilter === "ARCHIVED"
        ? { archived: true }
        : { status: statusFilter, archived: false }),
      ...(appliedSearch.trim() ? { search: appliedSearch.trim() } : {}),
      page,
      limit: PAGE_LIMIT,
    }),
    [statusFilter, appliedSearch, page],
  );

  const historyQuery = useQuery({
    queryKey: ordersKeys.list(queryParams),
    queryFn: () => ordersApi.listOrders(queryParams),
    enabled: authStatus === "authenticated",
    staleTime: 20_000,
  });

  function handleSelectStatus(next: HistoryStatusFilter) {
    setStatusFilter(next);
    setPage(1);
  }

  function handleApplySearch() {
    setAppliedSearch(searchInput.trim());
    setPage(1);
  }

  function handleClearSearch() {
    setSearchInput("");
    setAppliedSearch("");
    setPage(1);
  }

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await historyQuery.refetch();
    } finally {
      setRefreshing(false);
    }
  }

  if (historyQuery.isLoading && !historyQuery.data) {
    return <LoadingState message="Loading order history..." />;
  }

  if (historyQuery.error && !historyQuery.data) {
    const isForbidden =
      historyQuery.error instanceof ApiError && historyQuery.error.isForbidden;
    return (
      <ErrorState
        title={isForbidden ? "Authorization Required" : "Unable to Load History"}
        message={
          isForbidden
            ? "Your session is preserved, but this account lacks permission to view order history."
            : historyQuery.error.message || "Could not load historical orders."
        }
        onRetry={() => {
          void historyQuery.refetch();
        }}
      />
    );
  }

  const data = historyQuery.data;
  const items = data?.items ?? [];
  const totalPages = Math.max(1, data?.totalPages ?? 1);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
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
        <ScreenHeader
          title="Order History"
          subtitle="Completed, rejected, cancelled, and archived orders"
          badge={`${data?.total ?? 0} Total`}
        />

        <View style={styles.tabsRow}>
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <Pressable
                key={tab.key}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => handleSelectStatus(tab.key)}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={searchInput}
              onChangeText={setSearchInput}
              placeholder="Search order # or customer..."
              placeholderTextColor={colors.textMuted}
              returnKeyType="search"
              onSubmitEditing={handleApplySearch}
              autoCapitalize="characters"
            />
            {searchInput.length > 0 ? (
              <Pressable onPress={handleClearSearch} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
          <Pressable style={styles.searchBtn} onPress={handleApplySearch}>
            <Text style={styles.searchBtnText}>Find</Text>
          </Pressable>
        </View>

        {items.length === 0 ? (
          <EmptyState
            icon="time-outline"
            title={`No ${statusFilter.toLowerCase()} orders`}
            description={
              appliedSearch
                ? `No orders matched "${appliedSearch}".`
                : "Historical orders for this status will appear here."
            }
          />
        ) : (
          <View style={styles.list}>
            {items.map((order) => {
              const restoringThis = isRestoring && activeOrderId === order.orderNumber;
              return (
                <OrderCard
                  key={order.id || order.orderNumber}
                  order={order}
                  showDate
                  onPress={() => router.push(`/orders/${order.orderNumber}`)}
                  actions={
                    statusFilter === "ARCHIVED" ? (
                      <Pressable
                        style={[styles.restoreBtn, isRestoring && styles.restoreBtnDisabled]}
                        disabled={isRestoring}
                        onPress={() => {
                          Alert.alert(
                            "Restore Order?",
                            `Restore archived order #${order.orderNumber} back to active order views?`,
                            [
                              { text: "Cancel", style: "cancel" },
                              {
                                text: "Restore Order",
                                onPress: () => {
                                  void restoreOrder({
                                    orderMongoId: order._id || order.id,
                                    orderNumber: order.orderNumber,
                                  });
                                },
                              },
                            ],
                          );
                        }}
                      >
                        {restoringThis ? (
                          <ActivityIndicator size="small" color={colors.textOnYellow} />
                        ) : (
                          <>
                            <Ionicons
                              name="arrow-undo-outline"
                              size={16}
                              color={colors.textOnYellow}
                            />
                            <Text style={styles.restoreBtnText}>Restore Order</Text>
                          </>
                        )}
                      </Pressable>
                    ) : undefined
                  }
                />
              );
            })}
          </View>
        )}

        {(data?.total ?? 0) > 0 ? (
          <View style={styles.paginationRow}>
            <Pressable
              style={[styles.pageBtn, page <= 1 && styles.pageBtnDisabled]}
              disabled={page <= 1}
              onPress={() => setPage((p) => Math.max(1, p - 1))}
            >
              <Ionicons name="chevron-back" size={16} color={colors.textPrimary} />
              <Text style={styles.pageBtnText}>Prev</Text>
            </Pressable>

            <Text style={styles.pageLabel}>
              Page {page} of {totalPages}
            </Text>

            <Pressable
              style={[styles.pageBtn, page >= totalPages && styles.pageBtnDisabled]}
              disabled={page >= totalPages}
              onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <Text style={styles.pageBtnText}>Next</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textPrimary} />
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
  },
  tabsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  filterPill: {
    flexGrow: 1,
    minWidth: "22%",
    paddingHorizontal: spacing.sm,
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
  searchRow: {
    flexDirection: "row",
    gap: spacing.sm,
    alignItems: "center",
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    height: 44,
  },
  searchInput: {
    flex: 1,
    ...typography.bodySm,
    color: colors.textPrimary,
  },
  searchBtn: {
    backgroundColor: colors.brandYellow,
    paddingHorizontal: spacing.lg,
    height: 44,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  searchBtnText: {
    ...typography.label,
    color: colors.textOnYellow,
  },
  restoreBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.brandYellowSoft,
    borderWidth: 1,
    borderColor: colors.brandYellow,
  },
  restoreBtnText: {
    ...typography.label,
    color: colors.textOnYellow,
  },
  restoreBtnDisabled: {
    opacity: 0.6,
  },
  list: {
    gap: spacing.md,
  },
  paginationRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: spacing.sm,
  },
  pageBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
  },
  pageBtnDisabled: {
    opacity: 0.4,
  },
  pageBtnText: {
    ...typography.label,
    color: colors.textPrimary,
  },
  pageLabel: {
    ...typography.bodySm,
    fontWeight: "600",
    color: colors.textSecondary,
  },
});
