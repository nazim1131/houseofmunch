import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { OrderView } from "@/types/api";
import { colors, radii, spacing, typography } from "@/theme";
import {
  formatInr,
  formatLocalDate,
  formatLocalTime,
  getOrderStatusBadge,
  getPaymentStatusBadge,
  type StatusTone,
} from "@/utils/formatters";
import { PrepCountdownBadge } from "./PrepCountdownBadge";

interface OrderCardProps {
  order: OrderView;
  onPress: () => void;
  showDate?: boolean;
  showCountdown?: boolean;
  actions?: ReactNode;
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

export function OrderCard({
  order,
  onPress,
  showDate = false,
  showCountdown = false,
  actions,
}: OrderCardProps) {
  const orderBadge = getOrderStatusBadge(order.status, order.displayStatus);
  const paymentBadge = getPaymentStatusBadge(order.paymentStatus);
  const orderTone = getToneColors(orderBadge.tone);
  const paymentTone = getToneColors(paymentBadge.tone);

  const itemsSummary =
    order.items && order.items.length > 0
      ? order.items.map((item) => `${item.quantity}x ${item.name}`).join(", ")
      : "Order items snapshot";

  return (
    <View style={styles.card}>
      <Pressable
        onPress={onPress}
        style={styles.pressArea}
        accessibilityRole="button"
        accessibilityLabel={`View order ${order.orderNumber}`}
      >
        <View style={styles.topRow}>
          <View style={styles.idRow}>
            <Text style={styles.orderNumber}>#{order.orderNumber}</Text>
            <Text style={styles.timeText}>
              {showDate
                ? `${formatLocalDate(order.createdAt)} · ${formatLocalTime(order.createdAt)}`
                : formatLocalTime(order.createdAt)}
            </Text>
          </View>
          <Text style={styles.amount}>{formatInr(order.total)}</Text>
        </View>

        <View style={styles.customerRow}>
          <Ionicons name="person-outline" size={14} color={colors.textSecondary} />
          <Text style={styles.customerText} numberOfLines={1}>
            {order.customer?.name || "Customer"}
            {order.customer?.phone ? ` · ${order.customer.phone}` : ""}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </View>

        <Text style={styles.itemsText} numberOfLines={2}>
          {itemsSummary}
        </Text>

        <View style={styles.badgesRow}>
          <View style={[styles.badge, { backgroundColor: orderTone.bg }]}>
            <Text style={[styles.badgeText, { color: orderTone.text }]}>
              {orderBadge.label}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: paymentTone.bg }]}>
            <Text style={[styles.badgeText, { color: paymentTone.text }]}>
              {paymentBadge.label}
            </Text>
          </View>
          {order.isArchived ? (
            <View style={[styles.badge, { backgroundColor: colors.warningSoft }]}>
              <Text style={[styles.badgeText, { color: colors.warning }]}>Archived</Text>
            </View>
          ) : null}
          {order.manualDispatch?.booked ? (
            <View style={[styles.badge, { backgroundColor: colors.infoSoft }]}>
              <Text style={[styles.badgeText, { color: colors.info }]}>
                Courier: {order.manualDispatch.partnerLabel || "Booked"}
              </Text>
            </View>
          ) : null}
        </View>

        {order.manualDispatch?.booked && order.manualDispatch.trackingReference ? (
          <Text style={styles.timeText} numberOfLines={1}>
            Manual Dispatch Ref: {order.manualDispatch.trackingReference}
          </Text>
        ) : null}

        {showCountdown && order.status === "PREPARING" ? (
          <PrepCountdownBadge
            estimatedReadyAt={order.estimatedReadyAt}
            serverTime={order.serverTime}
            prepMinutes={order.prepMinutes}
            prepExtensionMinutes={order.prepExtensionMinutes}
          />
        ) : null}
      </Pressable>

      {actions ? <View style={styles.actionsRow}>{actions}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.md,
  },
  pressArea: {
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  idRow: {
    flex: 1,
    gap: 2,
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
    ...typography.titleMd,
    fontWeight: "800",
    color: colors.brandRed,
  },
  customerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  customerText: {
    ...typography.bodySm,
    color: colors.textSecondary,
    flex: 1,
  },
  itemsText: {
    ...typography.bodySm,
    color: colors.textPrimary,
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
  actionsRow: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
