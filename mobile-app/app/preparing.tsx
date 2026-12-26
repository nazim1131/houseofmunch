import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ExtendPrepModal, OrderCard } from "@/components/orders";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useOrderMutations } from "@/hooks/useOrderMutations";
import { ordersApi, ordersKeys } from "@/services/orders-api";
import { colors, radii, spacing, typography } from "@/theme";
import type { OrderView } from "@/types/api";

export default function PreparingOrdersScreen() {
  const router = useRouter();
  const { status: authStatus } = useAuth();
  const { transitionOrder, extendPrepTime, isTransitioning, isExtendingPrep, activeOrderId } =
    useOrderMutations();
  const [extendTarget, setExtendTarget] = useState<OrderView | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const query = useQuery({
    queryKey: ordersKeys.list({ status: "PREPARING", archived: false, page: 1, limit: 50 }),
    queryFn: () => ordersApi.listOrders({ status: "PREPARING", archived: false, page: 1, limit: 50 }),
    enabled: authStatus === "authenticated",
  });

  if (query.isLoading && !query.data) return <LoadingState message="Loading preparing orders..." />;
  if (query.error && !query.data) {
    return (
      <ErrorState
        message={query.error.message || "Unable to load preparing orders."}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }

  const items = query.data?.items ?? [];
  const mutating = isTransitioning || isExtendingPrep;

  return (
    <>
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
            icon="flame-outline"
            title="No Orders Preparing"
            description="Orders currently being prepared will appear here with live countdowns."
          />
        ) : (
          <View style={styles.list}>
            {items.map((order) => {
              const busy = mutating && activeOrderId === order.orderNumber;
              return (
                <OrderCard
                  key={order.id || order.orderNumber}
                  order={order}
                  showCountdown
                  onPress={() => router.push(`/orders/${order.orderNumber}`)}
                  actions={
                    <>
                      <Pressable
                        style={[styles.btn, styles.secondaryBtn, busy && styles.disabled]}
                        disabled={mutating || order.prepExtensionMinutes >= 10}
                        onPress={() => setExtendTarget(order)}
                      >
                        <Ionicons name="time-outline" size={17} color={colors.textOnYellow} />
                        <Text style={styles.secondaryText}>Extend Prep</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.btn, styles.successBtn, busy && styles.disabled]}
                        disabled={mutating}
                        onPress={() => {
                          void transitionOrder({ idOrNumber: order.orderNumber, status: "READY" });
                        }}
                      >
                        {busy ? (
                          <ActivityIndicator size="small" color={colors.textOnBrand} />
                        ) : (
                          <Text style={styles.primaryText}>Mark Ready</Text>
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

      <ExtendPrepModal
        visible={Boolean(extendTarget)}
        orderNumber={extendTarget?.orderNumber ?? null}
        currentExtensionMinutes={extendTarget?.prepExtensionMinutes ?? 0}
        submitting={isExtendingPrep && activeOrderId === extendTarget?.orderNumber}
        onCancel={() => setExtendTarget(null)}
        onConfirm={async (addMinutes) => {
          if (!extendTarget) return;
          await extendPrepTime({ idOrNumber: extendTarget.orderNumber, addMinutes });
          setExtendTarget(null);
        }}
      />
    </>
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
  },
  secondaryBtn: {
    backgroundColor: colors.brandYellowSoft,
    borderWidth: 1,
    borderColor: colors.brandYellow,
  },
  successBtn: { backgroundColor: colors.success },
  secondaryText: { ...typography.label, color: colors.textOnYellow },
  primaryText: { ...typography.label, color: colors.textOnBrand },
  disabled: { opacity: 0.6 },
});
