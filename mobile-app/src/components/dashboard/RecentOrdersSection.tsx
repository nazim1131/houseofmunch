import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { EmptyState } from "@/components/ui";
import type { OrderView } from "@/types/api";
import { colors, radii, spacing, typography } from "@/theme";
import {
  formatInr,
  formatLocalTime,
  getOrderStatusBadge,
  getPaymentStatusBadge,
  type StatusTone,
} from "@/utils/formatters";

interface RecentOrdersSectionProps {
  orders: OrderView[];
  onPressOrder: (orderNumber: string) => void;
}

function getToneColors(tone: StatusTone): { bg: string; text: string } {
  switch (tone) {
    case "success":
      return { bg: colors.successSoft, text: colors.success };
    case "warning":
      return { bg: colors.warningSoft, text: colors.warning };
    case "error":
      return { bg: colors.errorSoft, text: colors.error };
    case "info":
      return { bg: colors.infoSoft, text: colors.info };
    case "neutral":
    default:
      return { bg: colors.surfaceMuted, text: colors.textSecondary };
  }
}

export function RecentOrdersSection({ orders, onPressOrder }: RecentOrdersSectionProps) {
  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>Recent Orders</Text>
        <Text style={styles.countNote}>Latest {orders.length}</Text>
      </View>

      {orders.length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title="No Orders Today Yet"
          description="Customer orders placed today will appear here automatically."
        />
      ) : (
        <View style={styles.list}>
          {orders.map((order) => {
            const orderBadge = getOrderStatusBadge(order.status, order.displayStatus);
            const paymentBadge = getPaymentStatusBadge(order.paymentStatus);
            const orderTone = getToneColors(orderBadge.tone);
            const paymentTone = getToneColors(paymentBadge.tone);

            return (
              <Pressable
                key={order.id || order.orderNumber}
                style={styles.card}
                onPress={() => onPressOrder(order.orderNumber)}
                accessibilityRole="button"
                accessibilityLabel={`Open order ${order.orderNumber}`}
              >
                <View style={styles.topRow}>
                  <View style={styles.orderIdGroup}>
                    <Text style={styles.orderNumber}>#{order.orderNumber}</Text>
                    <Text style={styles.timeText}>{formatLocalTime(order.createdAt)}</Text>
                  </View>
                  <Text style={styles.amount}>{formatInr(order.total)}</Text>
                </View>

                <View style={styles.customerRow}>
                  <Ionicons name="person-outline" size={14} color={colors.textSecondary} />
                  <Text style={styles.customerName} numberOfLines={1}>
                    {order.customer?.name || "Customer"}
                  </Text>
                </View>

                <View style={styles.badgesRow}>
                  <View style={[styles.badge, { backgroundColor: orderTone.bg }]}>
                    <Text style={[styles.badgeText, { color: orderTone.text }]}>
                      {orderBadge.label}
                    </Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: paymentTone.bg }]}>
                    <Text style={[styles.badgeText, { color: paymentTone.text }]}>
                      Payment: {paymentBadge.label}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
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
  },
  sectionTitle: {
    ...typography.titleMd,
    color: colors.textPrimary,
  },
  countNote: {
    ...typography.caption,
    color: colors.textMuted,
    fontWeight: "600",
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
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  orderIdGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  orderNumber: {
    ...typography.titleSm,
    color: colors.textPrimary,
  },
  timeText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  amount: {
    ...typography.titleSm,
    fontWeight: "800",
    color: colors.brandRed,
  },
  customerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  customerName: {
    ...typography.bodySm,
    color: colors.textSecondary,
    flex: 1,
  },
  badgesRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  badgeText: {
    ...typography.caption,
    fontWeight: "700",
  },
});
