import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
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
import { SafeAreaView } from "react-native-safe-area-context";
import { OrderCard, RejectOrderModal } from "@/components/orders";
import { EmptyState, ErrorState, LoadingState, ScreenHeader } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useOrderMutations } from "@/hooks/useOrderMutations";
import { ApiError } from "@/services/api-client";
import { ordersApi, ordersKeys } from "@/services/orders-api";
import { colors, radii, spacing, typography } from "@/theme";
import type { OrderView } from "@/types/api";

export default function NewOrdersScreen() {
  const router = useRouter();
  const { status: authStatus } = useAuth();
  const { transitionOrder, isTransitioning, activeOrderId } = useOrderMutations();
  const [rejectTarget, setRejectTarget] = useState<OrderView | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const queryParams = useMemo(
    () => ({
      status: "PENDING_ACCEPTANCE" as const,
      archived: false,
      page: 1,
      limit: 50,
    }),
    [],
  );

  const ordersQuery = useQuery({
    queryKey: ordersKeys.list(queryParams),
    queryFn: () => ordersApi.listOrders(queryParams),
    enabled: authStatus === "authenticated",
    staleTime: 15_000,
  });

  const actionableOrders = useMemo(
    () =>
      (ordersQuery.data?.items ?? []).filter(
        (order) =>
          order.status === "PENDING_ACCEPTANCE" && order.paymentStatus === "PAID",
      ),
    [ordersQuery.data?.items],
  );

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await ordersQuery.refetch();
    } finally {
      setRefreshing(false);
    }
  }

  async function handleAccept(order: OrderView) {
    if (isTransitioning) return;
    await transitionOrder({
      idOrNumber: order.orderNumber,
      status: "CONFIRMED",
    });
  }

  async function handleConfirmReject(reason?: string) {
    if (!rejectTarget || isTransitioning) return;
    try {
      await transitionOrder({
        idOrNumber: rejectTarget.orderNumber,
        status: "REJECTED",
        reason,
      });
      setRejectTarget(null);
    } catch {
      // Alert already shown by useOrderMutations
    }
  }

  if (ordersQuery.isLoading && !ordersQuery.data) {
    return <LoadingState message="Loading incoming orders..." />;
  }

  if (ordersQuery.error && !ordersQuery.data) {
    const isForbidden =
      ordersQuery.error instanceof ApiError && ordersQuery.error.isForbidden;
    return (
      <ErrorState
        title={isForbidden ? "Authorization Required" : "Unable to Load New Orders"}
        message={
          isForbidden
            ? "Your session is preserved, but this account lacks permission to view orders."
            : ordersQuery.error.message || "Could not load incoming orders."
        }
        onRetry={() => {
          void ordersQuery.refetch();
        }}
      />
    );
  }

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
          title="New Orders"
          subtitle="Paid orders awaiting owner acceptance"
          badge={`${actionableOrders.length} Pending`}
        />

        {actionableOrders.length === 0 ? (
          <EmptyState
            icon="flash-outline"
            title="No New Orders Waiting"
            description="Paid customer orders awaiting acceptance will appear here automatically."
          />
        ) : (
          <View style={styles.list}>
            {actionableOrders.map((order) => {
              const busy = isTransitioning && activeOrderId === order.orderNumber;
              return (
                <OrderCard
                  key={order.id || order.orderNumber}
                  order={order}
                  onPress={() => router.push(`/orders/${order.orderNumber}`)}
                  actions={
                    <>
                      <Pressable
                        style={[styles.actionBtn, styles.rejectBtn, busy && styles.disabled]}
                        disabled={isTransitioning}
                        onPress={() => setRejectTarget(order)}
                        accessibilityRole="button"
                        accessibilityLabel={`Reject order ${order.orderNumber}`}
                      >
                        <Ionicons name="close-circle-outline" size={17} color={colors.error} />
                        <Text style={styles.rejectText}>Reject</Text>
                      </Pressable>

                      <Pressable
                        style={[styles.actionBtn, styles.acceptBtn, busy && styles.disabled]}
                        disabled={isTransitioning}
                        onPress={() => {
                          void handleAccept(order);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Accept order ${order.orderNumber}`}
                      >
                        {busy ? (
                          <ActivityIndicator size="small" color={colors.textOnBrand} />
                        ) : (
                          <>
                            <Ionicons
                              name="checkmark-circle-outline"
                              size={17}
                              color={colors.textOnBrand}
                            />
                            <Text style={styles.acceptText}>Accept Order</Text>
                          </>
                        )}
                      </Pressable>
                    </>
                  }
                />
              );
            })}
          </View>
        )}
      </ScrollView>

      <RejectOrderModal
        visible={Boolean(rejectTarget)}
        orderNumber={rejectTarget?.orderNumber ?? null}
        submitting={isTransitioning && activeOrderId === rejectTarget?.orderNumber}
        onCancel={() => setRejectTarget(null)}
        onConfirm={handleConfirmReject}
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
  list: {
    gap: spacing.md,
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderRadius: radii.pill,
  },
  rejectBtn: {
    backgroundColor: colors.errorSoft,
    borderWidth: 1,
    borderColor: colors.error,
  },
  rejectText: {
    ...typography.label,
    color: colors.error,
  },
  acceptBtn: {
    backgroundColor: colors.brandRed,
  },
  acceptText: {
    ...typography.label,
    color: colors.textOnBrand,
  },
  disabled: {
    opacity: 0.6,
  },
});
