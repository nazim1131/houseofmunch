import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { OrderCard } from "@/components/orders";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { ordersApi, ordersKeys } from "@/services/orders-api";
import { colors, spacing } from "@/theme";

export default function CompletedOrdersScreen() {
  const router = useRouter();
  const { status: authStatus } = useAuth();
  const [refreshing, setRefreshing] = useState(false);

  const query = useQuery({
    queryKey: ordersKeys.list({ status: "COMPLETED", archived: false, page: 1, limit: 20 }),
    queryFn: () => ordersApi.listOrders({ status: "COMPLETED", archived: false, page: 1, limit: 20 }),
    enabled: authStatus === "authenticated",
  });

  if (query.isLoading && !query.data) return <LoadingState message="Loading completed orders..." />;
  if (query.error && !query.data) {
    return (
      <ErrorState
        message={query.error.message || "Unable to load completed orders."}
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
          icon="checkmark-done-outline"
          title="No Completed Orders"
          description="Fulfilled orders will appear here."
        />
      ) : (
        <View style={styles.list}>
          {items.map((order) => (
            <OrderCard
              key={order.id || order.orderNumber}
              order={order}
              showDate
              onPress={() => router.push(`/orders/${order.orderNumber}`)}
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl },
  list: { gap: spacing.md },
});
