import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import type { OrdersStatusCountsSummary, RevenueSummaryView } from "@/types/api";
import { colors, radii, spacing, typography } from "@/theme";
import { formatInr, formatLocalTime } from "@/utils/formatters";

interface BusinessOverviewSectionProps {
  ordersSummary: OrdersStatusCountsSummary;
  revenueSummary: RevenueSummaryView;
  lastUpdatedAt: Date | null;
}

export function BusinessOverviewSection({
  ordersSummary,
  revenueSummary,
  lastUpdatedAt,
}: BusinessOverviewSectionProps) {
  const cards = [
    {
      key: "total-orders",
      label: "Today's Orders",
      value: String(ordersSummary.totalOrders),
      helper: `${ordersSummary.activeKitchenCount} active in kitchen`,
      icon: "receipt-outline" as const,
      accentBg: colors.brandRedSoft,
      accentColor: colors.brandRed,
      highlight: false,
    },
    {
      key: "revenue",
      label: "Today's Revenue",
      value: formatInr(revenueSummary.paidRevenue),
      helper: "Paid & valid orders only",
      icon: "cash-outline" as const,
      accentBg: colors.brandYellowSoft,
      accentColor: colors.textOnYellow,
      highlight: true,
    },
    {
      key: "paid-orders",
      label: "Paid Orders",
      value: String(revenueSummary.paidOrdersCount),
      helper: `Avg ${formatInr(revenueSummary.averageOrderValue)}`,
      icon: "checkmark-done-circle-outline" as const,
      accentBg: colors.successSoft,
      accentColor: colors.success,
      highlight: false,
    },
    {
      key: "completed-orders",
      label: "Completed",
      value: String(ordersSummary.completedCount),
      helper: "Delivered / handed off",
      icon: "bag-check-outline" as const,
      accentBg: colors.infoSoft,
      accentColor: colors.info,
      highlight: false,
    },
  ];

  const hasExceptions =
    revenueSummary.refundedOrdersCount > 0 ||
    revenueSummary.refundPendingCount > 0 ||
    revenueSummary.failedPaymentsCount > 0;

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Today&apos;s Business Overview</Text>
        {lastUpdatedAt ? (
          <Text style={styles.updatedAt}>Updated {formatLocalTime(lastUpdatedAt)}</Text>
        ) : null}
      </View>

      <View style={styles.grid}>
        {cards.map((card) => (
          <View
            key={card.key}
            style={[styles.card, card.highlight && styles.cardHighlight]}
          >
            <View style={styles.cardTop}>
              <View style={[styles.iconBox, { backgroundColor: card.accentBg }]}>
                <Ionicons name={card.icon} size={18} color={card.accentColor} />
              </View>
              <Text style={styles.cardLabel}>{card.label}</Text>
            </View>
            <Text style={[styles.cardValue, card.highlight && styles.cardValueHighlight]}>
              {card.value}
            </Text>
            <Text style={styles.cardHelper} numberOfLines={1}>
              {card.helper}
            </Text>
          </View>
        ))}
      </View>

      {hasExceptions ? (
        <View style={styles.exceptionsStrip}>
          <Ionicons name="information-circle-outline" size={16} color={colors.textSecondary} />
          <Text style={styles.exceptionsText}>
            Refunded: {revenueSummary.refundedOrdersCount} ({formatInr(revenueSummary.refundedAmount)})
            {" · "}Pending Refunds: {revenueSummary.refundPendingCount}
            {" · "}Failed Payments: {revenueSummary.failedPaymentsCount}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.titleMd,
    color: colors.textPrimary,
  },
  updatedAt: {
    ...typography.caption,
    color: colors.textMuted,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
  },
  card: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  cardHighlight: {
    borderColor: colors.brandYellow,
    backgroundColor: "#FFFDF7",
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  iconBox: {
    width: 30,
    height: 30,
    borderRadius: radii.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  cardLabel: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.textSecondary,
    flex: 1,
  },
  cardValue: {
    ...typography.titleLg,
    color: colors.textPrimary,
    marginTop: 2,
  },
  cardValueHighlight: {
    color: colors.brandRed,
  },
  cardHelper: {
    ...typography.caption,
    color: colors.textMuted,
  },
  exceptionsStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  exceptionsText: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
  },
});
