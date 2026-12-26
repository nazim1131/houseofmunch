import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { EmptyState } from "@/components/ui";
import type { PopularItemStat } from "@/types/api";
import { colors, radii, spacing, typography } from "@/theme";
import { formatInr } from "@/utils/formatters";

interface PopularProductsSectionProps {
  items: PopularItemStat[];
}

export function PopularProductsSection({ items }: PopularProductsSectionProps) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Popular Products Today</Text>

      {items.length === 0 ? (
        <EmptyState
          icon="fast-food-outline"
          title="No Product Sales Today"
          description="Best-selling menu items will appear here once paid orders come in."
        />
      ) : (
        <View style={styles.card}>
          {items.map((item, idx) => (
            <View
              key={`${item.productId || item.name}-${idx}`}
              style={[styles.row, idx < items.length - 1 && styles.rowDivider]}
            >
              <View style={styles.rankBadge}>
                <Text style={styles.rankText}>#{idx + 1}</Text>
              </View>
              <View style={styles.copy}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <View style={styles.qtyRow}>
                  <Ionicons name="flame-outline" size={13} color={colors.brandRed} />
                  <Text style={styles.qtyText}>{item.quantitySold} sold</Text>
                </View>
              </View>
              <Text style={styles.revenue}>{formatInr(item.revenue)}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.titleMd,
    color: colors.textPrimary,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rankBadge: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    backgroundColor: colors.brandYellowSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  rankText: {
    ...typography.label,
    color: colors.textOnYellow,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...typography.titleSm,
    color: colors.textPrimary,
  },
  qtyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  qtyText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: "600",
  },
  revenue: {
    ...typography.titleSm,
    fontWeight: "700",
    color: colors.brandRed,
  },
});
