import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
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
import { ManualDeliveryModal, OrderCard } from "@/components/orders";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useOrderMutations } from "@/hooks/useOrderMutations";
import { ordersApi, ordersKeys } from "@/services/orders-api";
import { colors, radii, spacing, typography } from "@/theme";
import type { OrderView } from "@/types/api";

export default function ReadyOrdersScreen() {
  const router = useRouter();
  const { status: authStatus } = useAuth();
  const {
    transitionOrder,
    updateManualDelivery,
    isTransitioning,
    isUpdatingDelivery,
    activeOrderId,
  } = useOrderMutations();
  const [refreshing, setRefreshing] = useState(false);
  const [dispatchTarget, setDispatchTarget] = useState<OrderView | null>(null);

  const query = useQuery({
    queryKey: ordersKeys.list({ status: "READY", archived: false, page: 1, limit: 50 }),
    queryFn: () => ordersApi.listOrders({ status: "READY", archived: false, page: 1, limit: 50 }),
    enabled: authStatus === "authenticated",
  });

  if (query.isLoading && !query.data) return <LoadingState message="Loading ready orders..." />;
  if (query.error && !query.data) {
    return (
      <ErrorState
        message={query.error.message || "Unable to load ready orders."}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }

  const items = query.data?.items ?? [];

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            try {
              await query.refetch();
            } finally {
              setRefreshing(false);
            }
          }}
          tintColor={colors.brandRed}
        />
      }
    >
      {items.length === 0 ? (
        <EmptyState
          icon="bag-check-outline"
          title="No Ready Orders"
          description="Orders marked Ready for Pickup will appear here."
        />
      ) : (
        <View style={styles.list}>
          {items.map((order) => {
            const busy =
              (isTransitioning || isUpdatingDelivery) && activeOrderId === order.orderNumber;
            return (
              <OrderCard
                key={order.id || order.orderNumber}
                order={order}
                onPress={() => router.push(`/orders/${order.orderNumber}`)}
                actions={
                  <>
                    <Pressable
                      style={[styles.secondaryBtn, busy && styles.disabled]}
                      disabled={isTransitioning || isUpdatingDelivery}
                      onPress={() => setDispatchTarget(order)}
                    >
                      <Ionicons name="bicycle-outline" size={17} color={colors.textOnYellow} />
                      <Text style={styles.secondaryBtnText}>
                        {order.manualDispatch?.booked ? "Edit Dispatch" : "Dispatch"}
                      </Text>
                    </Pressable>

                    <Pressable
                      style={[styles.btn, busy && styles.disabled]}
                      disabled={isTransitioning || isUpdatingDelivery}
                      onPress={() => {
                        Alert.alert(
                          "Complete Order?",
                          `Mark order #${order.orderNumber} as completed?`,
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
                      }}
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color={colors.textOnBrand} />
                      ) : (
                        <>
                          <Ionicons name="bag-check-outline" size={17} color={colors.textOnBrand} />
                          <Text style={styles.btnText}>Complete</Text>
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl },
  list: { gap: spacing.md },
  btn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.success,
  },
  btnText: { ...typography.label, color: colors.textOnBrand },
  secondaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.brandYellowSoft,
    borderWidth: 1,
    borderColor: colors.brandYellow,
  },
  secondaryBtnText: { ...typography.label, color: colors.textOnYellow },
  disabled: { opacity: 0.6 },
});
