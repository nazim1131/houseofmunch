import { StyleSheet, Text, View } from "react-native";
import type { OrdersStatusCountsSummary } from "@/types/api";
import { colors, radii, spacing, typography } from "@/theme";

interface OrderStatusSummarySectionProps {
  ordersSummary: OrdersStatusCountsSummary;
}

export function OrderStatusSummarySection({ ordersSummary }: OrderStatusSummarySectionProps) {
  const statusItems = [
    {
      key: "pending-acceptance",
      label: "Pending Acceptance",
      count: ordersSummary.pendingAcceptanceCount ?? 0,
      bg: colors.brandYellowSoft,
      text: colors.textOnYellow,
    },
    {
      key: "confirmed",
      label: "Confirmed",
      count: ordersSummary.confirmedCount,
      bg: colors.infoSoft,
      text: colors.info,
    },
    {
      key: "preparing",
      label: "Preparing",
      count: ordersSummary.preparingCount,
      bg: colors.warningSoft,
      text: colors.warning,
    },
    {
      key: "ready",
      label: "Ready",
      count: ordersSummary.readyCount,
      bg: colors.successSoft,
      text: colors.success,
    },
    {
      key: "completed",
      label: "Completed",
      count: ordersSummary.completedCount,
      bg: colors.surfaceMuted,
      text: colors.textPrimary,
    },
    {
      key: "cancelled",
      label: "Cancelled",
      count: ordersSummary.cancelledCount,
      bg: colors.errorSoft,
      text: colors.error,
    },
    {
      key: "rejected",
      label: "Rejected",
      count: ordersSummary.rejectedCount,
      bg: colors.brandRedSoft,
      text: colors.brandRed,
    },
  ];

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>Order Status Summary</Text>
        <View style={styles.activeBadge}>
          <Text style={styles.activeBadgeText}>
            {ordersSummary.activeKitchenCount} Active
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.grid}>
          {statusItems.map((item) => (
            <View key={item.key} style={styles.tile}>
              <View style={[styles.countPill, { backgroundColor: item.bg }]}>
                <Text style={[styles.countText, { color: item.text }]}>{item.count}</Text>
              </View>
              <Text style={styles.tileLabel} numberOfLines={2}>
                {item.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.titleMd,
    color: colors.textPrimary,
  },
  activeBadge: {
    backgroundColor: colors.brandRedSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  activeBadgeText: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.brandRed,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  tile: {
    width: "31%",
    minWidth: 96,
    flexGrow: 1,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    alignItems: "flex-start",
    gap: spacing.xs,
  },
  countPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  countText: {
    ...typography.titleSm,
    fontWeight: "800",
  },
  tileLabel: {
    ...typography.caption,
    fontWeight: "600",
    color: colors.textSecondary,
  },
});
