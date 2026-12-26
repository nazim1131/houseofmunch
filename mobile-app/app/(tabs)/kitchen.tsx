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
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  CancelOrderModal,
  ExtendPrepModal,
  ManualDeliveryModal,
  OrderCard,
} from "@/components/orders";
import { EmptyState, ErrorState, LoadingState, ScreenHeader } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useOrderMutations } from "@/hooks/useOrderMutations";
import { ApiError } from "@/services/api-client";
import { ordersApi, ordersKeys } from "@/services/orders-api";
import { colors, radii, spacing, typography } from "@/theme";
import type { OrderView } from "@/types/api";

type KitchenFilter = "ALL" | "CONFIRMED" | "PREPARING" | "READY";

export default function KitchenScreen() {
  const router = useRouter();
  const { status: authStatus } = useAuth();
  const {
    transitionOrder,
    extendPrepTime,
    cancelOrder,
    updateManualDelivery,
    isTransitioning,
    isExtendingPrep,
    isCancelling,
    isUpdatingDelivery,
    activeOrderId,
  } = useOrderMutations();

  const [filter, setFilter] = useState<KitchenFilter>("ALL");
  const [extendTarget, setExtendTarget] = useState<OrderView | null>(null);
  const [cancelTarget, setCancelTarget] = useState<OrderView | null>(null);
  const [dispatchTarget, setDispatchTarget] = useState<OrderView | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const confirmedQuery = useQuery({
    queryKey: ordersKeys.list({ status: "CONFIRMED", archived: false, page: 1, limit: 50 }),
    queryFn: () => ordersApi.listOrders({ status: "CONFIRMED", archived: false, page: 1, limit: 50 }),
    enabled: authStatus === "authenticated",
    staleTime: 15_000,
  });

  const preparingQuery = useQuery({
    queryKey: ordersKeys.list({ status: "PREPARING", archived: false, page: 1, limit: 50 }),
    queryFn: () => ordersApi.listOrders({ status: "PREPARING", archived: false, page: 1, limit: 50 }),
    enabled: authStatus === "authenticated",
    staleTime: 15_000,
  });

  const readyQuery = useQuery({
    queryKey: ordersKeys.list({ status: "READY", archived: false, page: 1, limit: 50 }),
    queryFn: () => ordersApi.listOrders({ status: "READY", archived: false, page: 1, limit: 50 }),
    enabled: authStatus === "authenticated",
    staleTime: 15_000,
  });

  const confirmedOrders = useMemo(
    () => confirmedQuery.data?.items ?? [],
    [confirmedQuery.data?.items],
  );
  const preparingOrders = useMemo(
    () => preparingQuery.data?.items ?? [],
    [preparingQuery.data?.items],
  );
  const readyOrders = useMemo(() => readyQuery.data?.items ?? [], [readyQuery.data?.items]);

  const visibleOrders = useMemo(() => {
    if (filter === "CONFIRMED") return confirmedOrders;
    if (filter === "PREPARING") return preparingOrders;
    if (filter === "READY") return readyOrders;
    return [...confirmedOrders, ...preparingOrders, ...readyOrders];
  }, [filter, confirmedOrders, preparingOrders, readyOrders]);

  const isLoading =
    (confirmedQuery.isLoading || preparingQuery.isLoading || readyQuery.isLoading) &&
    visibleOrders.length === 0 &&
    !confirmedQuery.data &&
    !preparingQuery.data &&
    !readyQuery.data;

  const firstError = confirmedQuery.error ?? preparingQuery.error ?? readyQuery.error;

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([
        confirmedQuery.refetch(),
        preparingQuery.refetch(),
        readyQuery.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }

  function confirmComplete(order: OrderView) {
    if (isTransitioning) return;
    Alert.alert(
      "Complete Order?",
      `Mark order #${order.orderNumber} as completed and handed off?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Complete Order",
          onPress: () => {
            void transitionOrder({
              idOrNumber: order.orderNumber,
              status: "COMPLETED",
            });
          },
        },
      ],
    );
  }

  async function handleExtendPrep(addMinutes: number) {
    if (!extendTarget || isExtendingPrep) return;
    try {
      await extendPrepTime({
        idOrNumber: extendTarget.orderNumber,
        addMinutes,
      });
      setExtendTarget(null);
    } catch {
      // Alert already shown by useOrderMutations
    }
  }

  if (isLoading) {
    return <LoadingState message="Loading kitchen queue..." />;
  }

  if (firstError && visibleOrders.length === 0) {
    const isForbidden = firstError instanceof ApiError && firstError.isForbidden;
    return (
      <ErrorState
        title={isForbidden ? "Authorization Required" : "Unable to Load Kitchen Queue"}
        message={
          isForbidden
            ? "Your session is preserved, but this account lacks permission to view kitchen orders."
            : firstError.message || "Could not load kitchen queue."
        }
        onRetry={() => {
          void handleRefresh();
        }}
      />
    );
  }

  const filterTabs: { key: KitchenFilter; label: string; count: number }[] = [
    {
      key: "ALL",
      label: "All",
      count: confirmedOrders.length + preparingOrders.length + readyOrders.length,
    },
    { key: "CONFIRMED", label: "Accepted", count: confirmedOrders.length },
    { key: "PREPARING", label: "Preparing", count: preparingOrders.length },
    { key: "READY", label: "Ready", count: readyOrders.length },
  ];

  const mutating = isTransitioning || isExtendingPrep || isCancelling || isUpdatingDelivery;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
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
        <ScreenHeader
          title="Kitchen & Ready"
          subtitle="Start prep, track server countdowns, and complete pickups"
          badge={`${confirmedOrders.length + preparingOrders.length + readyOrders.length} Active`}
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {filterTabs.map((tab) => {
            const active = filter === tab.key;
            return (
              <Pressable
                key={tab.key}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setFilter(tab.key)}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {tab.label} ({tab.count})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {visibleOrders.length === 0 ? (
          <EmptyState
            icon="flame-outline"
            title="Kitchen Queue Clear"
            description="Accepted, preparing, and ready-for-pickup orders will appear here."
          />
        ) : (
          <View style={styles.list}>
            {visibleOrders.map((order) => {
              const busy = mutating && activeOrderId === order.orderNumber;
              return (
                <OrderCard
                  key={order.id || order.orderNumber}
                  order={order}
                  showCountdown
                  onPress={() => router.push(`/orders/${order.orderNumber}`)}
                  actions={
                    order.status === "CONFIRMED" ? (
                      <>
                        <Pressable
                          style={[styles.btn, styles.cancelBtn, busy && styles.disabled]}
                          disabled={mutating}
                          onPress={() => setCancelTarget(order)}
                        >
                          <Ionicons name="close-circle-outline" size={17} color={colors.error} />
                          <Text style={styles.cancelBtnText}>Cancel</Text>
                        </Pressable>

                        <Pressable
                          style={[styles.btn, styles.primaryBtn, busy && styles.disabled]}
                          disabled={mutating}
                          onPress={() => {
                            void transitionOrder({
                              idOrNumber: order.orderNumber,
                              status: "PREPARING",
                            });
                          }}
                        >
                          {busy ? (
                            <ActivityIndicator size="small" color={colors.textOnBrand} />
                          ) : (
                            <>
                              <Ionicons name="flame-outline" size={17} color={colors.textOnBrand} />
                              <Text style={styles.primaryBtnText}>Start Prep</Text>
                            </>
                          )}
                        </Pressable>
                      </>
                    ) : order.status === "PREPARING" ? (
                      <>
                        <Pressable
                          style={[styles.btn, styles.secondaryBtn, busy && styles.disabled]}
                          disabled={mutating || order.prepExtensionMinutes >= 10}
                          onPress={() => setExtendTarget(order)}
                        >
                          <Ionicons name="time-outline" size={17} color={colors.textOnYellow} />
                          <Text style={styles.secondaryBtnText}>
                            {order.prepExtensionMinutes >= 10 ? "Max Extended" : "Extend Prep"}
                          </Text>
                        </Pressable>

                        <Pressable
                          style={[styles.btn, styles.successBtn, busy && styles.disabled]}
                          disabled={mutating}
                          onPress={() => {
                            void transitionOrder({
                              idOrNumber: order.orderNumber,
                              status: "READY",
                            });
                          }}
                        >
                          {busy ? (
                            <ActivityIndicator size="small" color={colors.textOnBrand} />
                          ) : (
                            <>
                              <Ionicons
                                name="checkmark-done-outline"
                                size={17}
                                color={colors.textOnBrand}
                              />
                              <Text style={styles.primaryBtnText}>Mark Ready</Text>
                            </>
                          )}
                        </Pressable>
                      </>
                    ) : order.status === "READY" ? (
                      <>
                        <Pressable
                          style={[styles.btn, styles.secondaryBtn, busy && styles.disabled]}
                          disabled={mutating}
                          onPress={() => setDispatchTarget(order)}
                        >
                          <Ionicons name="bicycle-outline" size={17} color={colors.textOnYellow} />
                          <Text style={styles.secondaryBtnText}>
                            {order.manualDispatch?.booked ? "Edit Dispatch" : "Dispatch"}
                          </Text>
                        </Pressable>

                        <Pressable
                          style={[styles.btn, styles.successBtn, busy && styles.disabled]}
                          disabled={mutating}
                          onPress={() => confirmComplete(order)}
                        >
                          {busy ? (
                            <ActivityIndicator size="small" color={colors.textOnBrand} />
                          ) : (
                            <>
                              <Ionicons
                                name="bag-check-outline"
                                size={17}
                                color={colors.textOnBrand}
                              />
                              <Text style={styles.primaryBtnText}>Complete</Text>
                            </>
                          )}
                        </Pressable>
                      </>
                    ) : null
                  }
                />
              );
            })}
          </View>
        )}
      </ScrollView>

      <ExtendPrepModal
        visible={Boolean(extendTarget)}
        orderNumber={extendTarget?.orderNumber ?? null}
        currentExtensionMinutes={extendTarget?.prepExtensionMinutes ?? 0}
        submitting={isExtendingPrep && activeOrderId === extendTarget?.orderNumber}
        onCancel={() => setExtendTarget(null)}
        onConfirm={handleExtendPrep}
      />

      <CancelOrderModal
        visible={Boolean(cancelTarget)}
        orderNumber={cancelTarget?.orderNumber ?? null}
        submitting={isCancelling && activeOrderId === cancelTarget?.orderNumber}
        onClose={() => setCancelTarget(null)}
        onConfirm={async (reason) => {
          if (!cancelTarget) return;
          try {
            await cancelOrder({
              idOrNumber: cancelTarget.orderNumber,
              reason,
            });
            setCancelTarget(null);
          } catch {
            // Alert already shown by useOrderMutations
          }
        }}
      />

      <ManualDeliveryModal
        visible={Boolean(dispatchTarget)}
        orderNumber={dispatchTarget?.orderNumber ?? null}
        initialDispatch={dispatchTarget?.manualDispatch}
        submitting={isUpdatingDelivery && activeOrderId === dispatchTarget?.orderNumber}
        onClose={() => setDispatchTarget(null)}
        onSubmit={async (payload) => {
          if (!dispatchTarget) return;
          try {
            await updateManualDelivery({
              idOrNumber: dispatchTarget.orderNumber,
              payload,
            });
            setDispatchTarget(null);
          } catch {
            // Alert already shown by useOrderMutations
          }
        }}
      />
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
    gap: spacing.sm,
    paddingBottom: spacing.xs,
  },
  filterPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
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
    gap: spacing.md,
  },
  btn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderRadius: radii.pill,
  },
  primaryBtn: {
    backgroundColor: colors.brandRed,
  },
  successBtn: {
    backgroundColor: colors.success,
  },
  secondaryBtn: {
    backgroundColor: colors.brandYellowSoft,
    borderWidth: 1,
    borderColor: colors.brandYellow,
  },
  cancelBtn: {
    backgroundColor: colors.errorSoft,
    borderWidth: 1,
    borderColor: colors.error,
  },
  cancelBtnText: {
    ...typography.label,
    color: colors.error,
  },
  primaryBtnText: {
    ...typography.label,
    color: colors.textOnBrand,
  },
  secondaryBtnText: {
    ...typography.label,
    color: colors.textOnYellow,
  },
  disabled: {
    opacity: 0.6,
  },
});
