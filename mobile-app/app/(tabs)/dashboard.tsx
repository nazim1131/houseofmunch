import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  AnalyticsSummarySection,
  BusinessOverviewSection,
  DashboardHeader,
  OrderStatusSummarySection,
  PopularProductsSection,
  RecentOrdersSection,
} from "@/components/dashboard";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useDashboardData } from "@/hooks/useDashboardData";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import { colors, radii, spacing, typography } from "@/theme";

export default function DashboardScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const {
    dashboard,
    analytics,
    unreadCount,
    isLoading,
    isRefreshing,
    isAnalyticsLoading,
    error,
    analyticsError,
    isForbiddenError,
    realtimeConnected,
    lastUpdatedAt,
    refresh,
  } = useDashboardData();
  const { isUpdating: isTogglingStore, setStoreOpen } = useStoreSettings();

  function handleQuickToggleStore(nextOpen: boolean) {
    if (isTogglingStore) return;
    Alert.alert(
      nextOpen ? "Open Kitchen?" : "Close Kitchen?",
      nextOpen
        ? "Customers will be able to place new orders if within scheduled hours."
        : "Customers will temporarily be unable to place new orders.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: nextOpen ? "Open Store" : "Close Store",
          onPress: () => {
            void setStoreOpen(nextOpen).catch((err) => {
              const msg =
                err instanceof Error && err.message
                  ? err.message
                  : "Unable to update store status.";
              Alert.alert("Store Status Update Failed", msg);
            });
          },
        },
      ],
    );
  }

  if (isLoading && !dashboard) {
    return <LoadingState message="Loading live kitchen dashboard..." />;
  }

  if (error && !dashboard) {
    return (
      <ErrorState
        title={isForbiddenError ? "Owner Authorization Required" : "Unable to Load Dashboard"}
        message={
          isForbiddenError
            ? "Your session is active, but this account does not have permission to view Owner Dashboard metrics."
            : error.message || "Could not reach the kitchen server. Your session is preserved."
        }
        onRetry={() => {
          void refresh();
        }}
        retryLabel="Retry Dashboard"
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              void refresh();
            }}
            tintColor={colors.brandRed}
            colors={[colors.brandRed, colors.brandYellow]}
          />
        }
      >
        <DashboardHeader
          session={session}
          store={dashboard?.store}
          realtimeConnected={realtimeConnected}
          unreadCount={unreadCount}
          isTogglingStore={isTogglingStore}
          onToggleStore={handleQuickToggleStore}
          onPressNotifications={() => router.push("/notifications")}
          onPressSettings={() => router.push("/(tabs)/settings")}
        />

        {!dashboard ? (
          <EmptyState
            icon="grid-outline"
            title="No Dashboard Data"
            description="Pull down to refresh and load live kitchen metrics."
          />
        ) : (
          <View style={styles.sections}>
            <BusinessOverviewSection
              ordersSummary={dashboard.ordersSummary}
              revenueSummary={dashboard.revenueSummary}
              lastUpdatedAt={lastUpdatedAt}
            />

            <OrderStatusSummarySection ordersSummary={dashboard.ordersSummary} />

            <RecentOrdersSection
              orders={dashboard.recentOrders}
              onPressOrder={(orderNumber) => router.push(`/orders/${orderNumber}`)}
            />

            <PopularProductsSection items={dashboard.popularItems} />

            <AnalyticsSummarySection
              analytics={analytics}
              isLoading={isAnalyticsLoading}
              error={analyticsError}
            />

            <Pressable
              style={styles.reportsButton}
              onPress={() => router.push("/reports")}
              accessibilityRole="button"
              accessibilityLabel="Open Full Business Reports"
            >
              <Ionicons name="bar-chart-outline" size={18} color={colors.textOnBrand} />
              <Text style={styles.reportsButtonText}>Open Full Business Reports &amp; Export</Text>
            </Pressable>

            <Pressable
              style={styles.insightsButton}
              onPress={() => router.push("/customer-insights")}
              accessibilityRole="button"
              accessibilityLabel="Open Customer Insights"
            >
              <Ionicons name="people-outline" size={18} color={colors.textOnYellow} />
              <Text style={styles.insightsButtonText}>Customer Analytics &amp; Growth Insights</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.xl,
  },
  sections: {
    gap: spacing.xl,
  },
  reportsButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.brandRed,
    paddingVertical: spacing.md,
    borderRadius: radii.pill,
  },
  reportsButtonText: {
    ...typography.label,
    color: colors.textOnBrand,
  },
  insightsButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.brandYellowSoft,
    borderWidth: 1,
    borderColor: colors.brandYellow,
    paddingVertical: spacing.md,
    borderRadius: radii.pill,
  },
  insightsButtonText: {
    ...typography.label,
    color: colors.textOnYellow,
  },
});
