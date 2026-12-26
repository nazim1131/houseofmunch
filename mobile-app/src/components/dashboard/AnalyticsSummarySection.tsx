import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { EmptyState } from "@/components/ui";
import type { AdminAnalyticsView } from "@/types/api";
import { colors, radii, spacing, typography } from "@/theme";
import { formatInr, formatShortSeriesDate } from "@/utils/formatters";

interface AnalyticsSummarySectionProps {
  analytics?: AdminAnalyticsView;
  isLoading: boolean;
  error: Error | null;
}

export function AnalyticsSummarySection({
  analytics,
  isLoading,
  error,
}: AnalyticsSummarySectionProps) {
  if (isLoading && !analytics) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>7-Day Analytics</Text>
        <View style={styles.loadingCard}>
          <ActivityIndicator size="small" color={colors.brandRed} />
          <Text style={styles.loadingText}>Loading 7-day revenue analytics...</Text>
        </View>
      </View>
    );
  }

  if (error && !analytics) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>7-Day Analytics</Text>
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>
            Unable to load 7-day analytics right now. Pull to refresh to retry.
          </Text>
        </View>
      </View>
    );
  }

  if (!analytics) {
    return null;
  }

  const maxDailyRevenue = Math.max(
    1,
    ...analytics.dailySeries.map((point) => point.revenue),
  );
  const hasAnyAnalytics =
    analytics.dailySeries.length > 0 ||
    analytics.categoryBreakdown.length > 0 ||
    analytics.topProducts.length > 0;

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>7-Day Analytics</Text>
        <Text style={styles.totalPill}>
          {formatInr(analytics.summary.paidRevenue)} ({analytics.summary.paidOrdersCount} paid)
        </Text>
      </View>

      {!hasAnyAnalytics ? (
        <EmptyState
          icon="analytics-outline"
          title="No 7-Day Paid Sales Yet"
          description="Revenue trends, category breakdown, and top products will appear once paid orders are recorded."
        />
      ) : (
        <View style={styles.stack}>
          {analytics.dailySeries.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Revenue Trend</Text>
              <View style={styles.seriesList}>
                {analytics.dailySeries.map((point) => {
                  const widthPct = Math.max(6, Math.round((point.revenue / maxDailyRevenue) * 100));
                  return (
                    <View key={point.date} style={styles.seriesRow}>
                      <View style={styles.seriesLabelCol}>
                        <Text style={styles.seriesDate}>
                          {formatShortSeriesDate(point.date)}
                        </Text>
                        <Text style={styles.seriesOrders}>
                          {point.paidOrderCount} {point.paidOrderCount === 1 ? "order" : "orders"}
                        </Text>
                      </View>
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { width: `${widthPct}%` }]} />
                      </View>
                      <Text style={styles.seriesAmount}>{formatInr(point.revenue, { whole: true })}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}

          {analytics.categoryBreakdown.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Category Performance</Text>
              <View style={styles.categoryList}>
                {analytics.categoryBreakdown.map((cat) => (
                  <View key={cat.categoryName} style={styles.categoryItem}>
                    <View style={styles.categoryHeader}>
                      <Text style={styles.categoryName} numberOfLines={1}>
                        {cat.categoryName}
                      </Text>
                      <Text style={styles.categoryMeta}>
                        {cat.sharePercent}% · {formatInr(cat.revenue)}
                      </Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.categoryBarFill,
                          { width: `${Math.max(4, Math.min(100, cat.sharePercent))}%` },
                        ]}
                      />
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {analytics.topProducts.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Top-Selling Products (7 Days)</Text>
              {analytics.topProducts.slice(0, 5).map((item, idx) => (
                <View
                  key={`${item.productId || item.name}-${idx}`}
                  style={[
                    styles.topProdRow,
                    idx < Math.min(5, analytics.topProducts.length) - 1 && styles.topProdDivider,
                  ]}
                >
                  <Text style={styles.topProdName} numberOfLines={1}>
                    {idx + 1}. {item.name}
                  </Text>
                  <Text style={styles.topProdMeta}>
                    {item.quantitySold}x · {formatInr(item.revenue)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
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
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.titleMd,
    color: colors.textPrimary,
  },
  totalPill: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.brandRed,
    backgroundColor: colors.brandRedSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  loadingCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  loadingText: {
    ...typography.bodySm,
    color: colors.textSecondary,
  },
  errorCard: {
    backgroundColor: colors.errorSoft,
    borderRadius: radii.lg,
    padding: spacing.md,
  },
  errorText: {
    ...typography.bodySm,
    color: colors.error,
  },
  stack: {
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.md,
  },
  cardTitle: {
    ...typography.titleSm,
    color: colors.textPrimary,
  },
  seriesList: {
    gap: spacing.sm,
  },
  seriesRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  seriesLabelCol: {
    width: 68,
  },
  seriesDate: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  seriesOrders: {
    ...typography.caption,
    color: colors.textMuted,
  },
  barTrack: {
    flex: 1,
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: radii.pill,
    backgroundColor: colors.brandRed,
  },
  seriesAmount: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.textPrimary,
    minWidth: 56,
    textAlign: "right",
  },
  categoryList: {
    gap: spacing.sm,
  },
  categoryItem: {
    gap: 4,
  },
  categoryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  categoryName: {
    ...typography.bodySm,
    fontWeight: "600",
    color: colors.textPrimary,
    flex: 1,
  },
  categoryMeta: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  categoryBarFill: {
    height: "100%",
    borderRadius: radii.pill,
    backgroundColor: colors.brandYellow,
  },
  topProdRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  topProdDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  topProdName: {
    ...typography.bodySm,
    color: colors.textPrimary,
    flex: 1,
  },
  topProdMeta: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.brandRed,
  },
});
