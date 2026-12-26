import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { ErrorState, LoadingState } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/services/api-client";
import { dashboardApi, dashboardKeys } from "@/services/dashboard-api";
import { colors, radii, spacing, typography } from "@/theme";
import { formatInr, formatLocalDate } from "@/utils/formatters";
import {
  computeReportDateRange,
  getIstDateParts,
  type ReportDatePreset,
} from "@/utils/reporting";

const PRESETS: { key: ReportDatePreset; label: string }[] = [
  { key: "TODAY", label: "Today" },
  { key: "YESTERDAY", label: "Yesterday" },
  { key: "LAST_7_DAYS", label: "Last 7 Days" },
  { key: "LAST_30_DAYS", label: "Last 30 Days" },
  { key: "THIS_MONTH", label: "This Month" },
  { key: "LAST_MONTH", label: "Last Month" },
  { key: "CUSTOM", label: "Custom" },
];

type InsightSort = "frequency" | "spending" | "recent";

export function formatGrowthLabel(growthPercent: number | null, prevValue: number | null): string {
  if (growthPercent === null) {
    return prevValue === 0 ? "N/A (Prev: 0)" : "N/A";
  }
  const sign = growthPercent > 0 ? "+" : "";
  return `${sign}${growthPercent}%`;
}

export default function CustomerInsightsScreen() {
  const { status: authStatus } = useAuth();
  const [preset, setPreset] = useState<ReportDatePreset>("LAST_30_DAYS");
  const [customFromInput, setCustomFromInput] = useState(() => getIstDateParts().dateStr);
  const [customToInput, setCustomToInput] = useState(() => getIstDateParts().dateStr);
  const [appliedCustom, setAppliedCustom] = useState<{ fromDate: string; toDate: string }>(() => {
    const today = getIstDateParts().dateStr;
    return { fromDate: today, toDate: today };
  });
  const [customError, setCustomError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<InsightSort>("spending");
  const [page, setPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);

  const rangeResult = useMemo(
    () =>
      computeReportDateRange(
        preset,
        preset === "CUSTOM" ? appliedCustom : undefined,
      ),
    [preset, appliedCustom],
  );
  const activeRange = rangeResult.range;

  const dateParams = useMemo(
    () => (activeRange ? { from: activeRange.fromIso, to: activeRange.toIso } : undefined),
    [activeRange],
  );

  const customerAnalyticsQuery = useQuery({
    queryKey: dashboardKeys.customerAnalytics(dateParams),
    queryFn: () => dashboardApi.getCustomerAnalytics(dateParams),
    enabled: authStatus === "authenticated" && Boolean(dateParams),
    staleTime: 30_000,
  });

  const categoryAnalyticsQuery = useQuery({
    queryKey: dashboardKeys.analytics(dateParams),
    queryFn: () => dashboardApi.getAnalytics(dateParams),
    enabled: authStatus === "authenticated" && Boolean(dateParams),
    staleTime: 30_000,
  });

  const insightsQuery = useQuery({
    queryKey: dashboardKeys.customerInsights({ ...(dateParams ?? {}), sortBy, page, limit: 15 }),
    queryFn: () =>
      dashboardApi.getCustomerInsights({ ...(dateParams ?? {}), sortBy, page, limit: 15 }),
    enabled: authStatus === "authenticated" && Boolean(dateParams),
    staleTime: 30_000,
  });

  function handleSelectPreset(next: ReportDatePreset) {
    setPreset(next);
    setCustomError(null);
    setPage(1);
  }

  function handleApplyCustom() {
    const check = computeReportDateRange("CUSTOM", {
      fromDate: customFromInput,
      toDate: customToInput,
    });
    if (check.error || !check.range) {
      setCustomError(check.error ?? "Invalid custom date range.");
      return;
    }
    setCustomError(null);
    setAppliedCustom({
      fromDate: customFromInput.trim(),
      toDate: customToInput.trim(),
    });
    setPage(1);
  }

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([
        customerAnalyticsQuery.refetch(),
        categoryAnalyticsQuery.refetch(),
        insightsQuery.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }

  const data = customerAnalyticsQuery.data;
  const catData = categoryAnalyticsQuery.data;
  const insights = insightsQuery.data;

  if (customerAnalyticsQuery.isLoading && !data) {
    return <LoadingState message="Loading customer analytics..." />;
  }

  if (customerAnalyticsQuery.error && !data) {
    const isForbidden =
      customerAnalyticsQuery.error instanceof ApiError &&
      customerAnalyticsQuery.error.isForbidden;
    return (
      <ErrorState
        title={isForbidden ? "Authorization Required" : "Unable to Load Customer Insights"}
        message={
          isForbidden
            ? "Your session is active, but this account lacks Owner permissions."
            : customerAnalyticsQuery.error.message || "Could not load customer analytics."
        }
        onRetry={() => {
          void handleRefresh();
        }}
      />
    );
  }

  const overview = data?.customerOverview;
  const repeat = data?.repeatPurchase;
  const behaviour = data?.orderingBehaviour;
  const growth = data?.growthComparison;
  const totalPages = Math.max(1, insights?.totalPages ?? 1);

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void handleRefresh();
          }}
          tintColor={colors.brandRed}
        />
      }
    >
      {/* Date Range Filters (IST) */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.sectionTitle}>Reporting Period (IST)</Text>
          <Text style={styles.tzBadge}>Asia/Kolkata</Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {PRESETS.map((item) => {
            const active = preset === item.key;
            return (
              <Pressable
                key={item.key}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => handleSelectPreset(item.key)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {preset === "CUSTOM" ? (
          <View style={styles.customBox}>
            <View style={styles.customInputsRow}>
              <View style={styles.customCol}>
                <Text style={styles.inputLabel}>From (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.dateInput}
                  value={customFromInput}
                  onChangeText={setCustomFromInput}
                  placeholder="2026-12-01"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
              <View style={styles.customCol}>
                <Text style={styles.inputLabel}>To (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.dateInput}
                  value={customToInput}
                  onChangeText={setCustomToInput}
                  placeholder="2026-12-23"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
            </View>
            {customError ? <Text style={styles.errorText}>{customError}</Text> : null}
            <Pressable style={styles.applyBtn} onPress={handleApplyCustom}>
              <Text style={styles.applyBtnText}>Apply Custom Range</Text>
            </Pressable>
          </View>
        ) : null}

        <Text style={styles.rangeLabelText}>{activeRange?.label ?? "—"}</Text>
      </View>

      {/* Customer Overview */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Customer Overview</Text>
        <View style={styles.kpiGrid}>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>Registered Customers</Text>
            <Text style={styles.kpiValue}>{overview?.totalRegisteredCustomers ?? 0}</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>New Registered (Period)</Text>
            <Text style={[styles.kpiValue, { color: colors.brandRed }]}>
              {overview?.newCustomersInPeriod ?? 0}
            </Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>Returning Buyers</Text>
            <Text style={[styles.kpiValue, { color: colors.success }]}>
              {overview?.returningCustomers ?? 0}
            </Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>Active Paid Buyers</Text>
            <Text style={styles.kpiValue}>{overview?.customersWithPaidOrders ?? 0}</Text>
          </View>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Customers With No Successful Orders</Text>
          <Text style={styles.metricValue}>{overview?.customersWithNoPaidOrders ?? 0}</Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>First-Time Buyers (Period)</Text>
          <Text style={styles.metricValue}>{overview?.newBuyingCustomers ?? 0}</Text>
        </View>
        {(overview?.unlinkedPaidOrdersCount ?? 0) > 0 ? (
          <Text style={styles.noteText}>
            Note: {overview?.unlinkedPaidOrdersCount} paid order(s) without a linked customer ID
            were excluded from per-customer metrics.
          </Text>
        ) : null}
      </View>

      {/* Repeat Purchase Analytics */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Repeat Purchase Analytics</Text>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Repeat Customer Rate (2+ Paid Orders)</Text>
          <Text style={[styles.metricValue, { color: colors.brandRed }]}>
            {repeat?.repeatCustomerRatePercent ?? 0}%
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Customers with 2+ Paid Orders</Text>
          <Text style={styles.metricValue}>{repeat?.customersWith2PlusOrders ?? 0}</Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Customers with 3+ Paid Orders</Text>
          <Text style={styles.metricValue}>{repeat?.customersWith3PlusOrders ?? 0}</Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Customers with 5+ Paid Orders</Text>
          <Text style={styles.metricValue}>{repeat?.customersWith5PlusOrders ?? 0}</Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Avg Paid Orders per Buying Customer</Text>
          <Text style={styles.metricValue}>{repeat?.averagePaidOrdersPerCustomer ?? 0}</Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Returning Customer Revenue</Text>
          <Text style={[styles.metricValue, { color: colors.success }]}>
            {formatInr(repeat?.returningCustomerRevenue ?? 0)}
          </Text>
        </View>
        <Text style={styles.noteText}>
          Counts non-archived PAID orders excluding PENDING_PAYMENT, CANCELLED, REJECTED, and
          REFUNDED orders.
        </Text>
      </View>

      {/* Business Growth Comparison */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Business Growth vs Previous Period</Text>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>
            Paid Revenue ({formatInr(growth?.current.revenue ?? 0)} vs{" "}
            {formatInr(growth?.previous?.revenue ?? 0)})
          </Text>
          <Text style={styles.metricValue}>
            {formatGrowthLabel(
              growth?.revenueGrowthPercent ?? null,
              growth?.previous?.revenuePaise ?? null,
            )}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>
            Paid Orders ({growth?.current.ordersCount ?? 0} vs {growth?.previous?.ordersCount ?? 0})
          </Text>
          <Text style={styles.metricValue}>
            {formatGrowthLabel(
              growth?.ordersGrowthPercent ?? null,
              growth?.previous?.ordersCount ?? null,
            )}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>
            Buying Customers ({growth?.current.buyingCustomersCount ?? 0} vs{" "}
            {growth?.previous?.buyingCustomersCount ?? 0})
          </Text>
          <Text style={styles.metricValue}>
            {formatGrowthLabel(
              growth?.customersGrowthPercent ?? null,
              growth?.previous?.buyingCustomersCount ?? null,
            )}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>
            New Registered Customers ({growth?.current.newCustomersCount ?? 0} vs{" "}
            {growth?.previous?.newCustomersCount ?? 0})
          </Text>
          <Text style={styles.metricValue}>
            {formatGrowthLabel(
              growth?.newCustomersGrowthPercent ?? null,
              growth?.previous?.newCustomersCount ?? null,
            )}
          </Text>
        </View>
      </View>

      {/* Customer Ordering Behaviour */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Ordering Behaviour (Asia/Kolkata)</Text>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Avg Time Between Repeat Purchases</Text>
          <Text style={styles.metricValue}>
            {behaviour?.avgHoursBetweenPurchases !== null &&
            behaviour?.avgHoursBetweenPurchases !== undefined
              ? `${behaviour.avgHoursBetweenPurchases} hrs`
              : "N/A (< 2 repeat orders)"}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>New Customer Orders / Revenue</Text>
          <Text style={styles.metricValue}>
            {behaviour?.newCustomerOrdersCount ?? 0} ·{" "}
            {formatInr(behaviour?.newCustomerRevenue ?? 0)}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Returning Customer Orders / Revenue</Text>
          <Text style={styles.metricValue}>
            {behaviour?.returningCustomerOrdersCount ?? 0} ·{" "}
            {formatInr(behaviour?.returningCustomerRevenue ?? 0)}
          </Text>
        </View>

        <Text style={styles.subHeading}>Peak Ordering Hours (IST)</Text>
        {(behaviour?.peakHours ?? []).length === 0 ? (
          <Text style={styles.emptyText}>No paid orders in this period.</Text>
        ) : (
          (behaviour?.peakHours ?? []).slice(0, 5).map((hr) => (
            <View key={hr.hour} style={styles.metricRow}>
              <Text style={styles.metricLabel}>{hr.hour} IST</Text>
              <Text style={styles.metricValue}>
                {hr.orderCount} orders · {formatInr(hr.revenue)}
              </Text>
            </View>
          ))
        )}

        <Text style={styles.subHeading}>Busiest Weekdays (IST)</Text>
        {(behaviour?.weekdayBreakdown ?? []).map((wd) => (
          <View key={wd.weekday} style={styles.metricRow}>
            <Text style={styles.metricLabel}>{wd.weekday}</Text>
            <Text style={styles.metricValue}>
              {wd.orderCount} orders · {formatInr(wd.revenue)}
            </Text>
          </View>
        ))}
      </View>

      {/* Category Performance */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Category Performance (Snapshot Pricing)</Text>
        {(catData?.categoryBreakdown ?? []).length === 0 ? (
          <Text style={styles.emptyText}>No category sales in this period.</Text>
        ) : (
          (catData?.categoryBreakdown ?? []).map((cat) => (
            <View key={cat.categoryName} style={styles.metricRow}>
              <View style={styles.flexCopy}>
                <Text style={styles.rowTitle}>{cat.categoryName}</Text>
                <Text style={styles.rowSub}>
                  {cat.ordersCount} orders
                  {typeof cat.quantitySold === "number" ? ` · ${cat.quantitySold} units` : ""} ·{" "}
                  {cat.sharePercent}% share
                </Text>
              </View>
              <Text style={styles.metricValue}>{formatInr(cat.revenue)}</Text>
            </View>
          ))
        )}
      </View>

      {/* Privacy-Conscious Customer Insights */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.sectionTitle}>Customer Insights</Text>
          <View style={styles.toggleRow}>
            {(
              [
                { key: "spending", label: "Spend" },
                { key: "frequency", label: "Orders" },
                { key: "recent", label: "Recent" },
              ] as const
            ).map((opt) => {
              const active = sortBy === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  style={[styles.togglePill, active && styles.togglePillActive]}
                  onPress={() => {
                    setSortBy(opt.key);
                    setPage(1);
                  }}
                >
                  <Text style={[styles.toggleText, active && styles.toggleTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {insightsQuery.isLoading && !insights ? (
          <ActivityIndicator size="small" color={colors.brandRed} />
        ) : (insights?.items ?? []).length === 0 ? (
          <Text style={styles.emptyText}>No customer purchases in this period.</Text>
        ) : (
          (insights?.items ?? []).map((cust) => (
            <View key={cust.customerId} style={styles.metricRow}>
              <View style={styles.flexCopy}>
                <Text style={styles.rowTitle}>{cust.name}</Text>
                <Text style={styles.rowSub}>
                  {cust.paidOrdersCount} paid order{cust.paidOrdersCount === 1 ? "" : "s"}
                  {cust.lastOrderAt ? ` · Last: ${formatLocalDate(cust.lastOrderAt)}` : ""}
                </Text>
              </View>
              <Text style={styles.metricValue}>{formatInr(cust.totalSpent)}</Text>
            </View>
          ))
        )}

        {(insights?.total ?? 0) > 0 ? (
          <View style={styles.paginationRow}>
            <Pressable
              style={[styles.pageBtn, page <= 1 && styles.disabled]}
              disabled={page <= 1}
              onPress={() => setPage((p) => Math.max(1, p - 1))}
            >
              <Ionicons name="chevron-back" size={16} color={colors.textPrimary} />
              <Text style={styles.pageBtnText}>Prev</Text>
            </Pressable>

            <Text style={styles.pageLabel}>
              Page {page} of {totalPages} ({insights?.total ?? 0})
            </Text>

            <Pressable
              style={[styles.pageBtn, page >= totalPages && styles.disabled]}
              disabled={page >= totalPages}
              onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <Text style={styles.pageBtnText}>Next</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textPrimary} />
            </Pressable>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.titleSm,
    color: colors.textPrimary,
  },
  subHeading: {
    ...typography.label,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  tzBadge: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.brandRed,
    backgroundColor: colors.brandRedSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  chipsRow: {
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.brandRed,
    borderColor: colors.brandRed,
  },
  chipText: {
    ...typography.caption,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.textOnBrand,
  },
  customBox: {
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  customInputsRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  customCol: {
    flex: 1,
    gap: 4,
  },
  inputLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  dateInput: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    ...typography.bodySm,
    color: colors.textPrimary,
  },
  applyBtn: {
    backgroundColor: colors.brandYellow,
    borderRadius: radii.pill,
    paddingVertical: spacing.sm,
    alignItems: "center",
  },
  applyBtnText: {
    ...typography.label,
    color: colors.textOnYellow,
  },
  rangeLabelText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  kpiBox: {
    flexGrow: 1,
    minWidth: "45%",
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    gap: 2,
  },
  kpiLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  kpiValue: {
    ...typography.titleMd,
    color: colors.textPrimary,
  },
  metricRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  metricLabel: {
    ...typography.bodySm,
    color: colors.textSecondary,
    flex: 1,
  },
  metricValue: {
    ...typography.bodySm,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  noteText: {
    ...typography.caption,
    color: colors.textMuted,
    fontStyle: "italic",
  },
  flexCopy: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    ...typography.bodySm,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  rowSub: {
    ...typography.caption,
    color: colors.textMuted,
  },
  toggleRow: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  togglePill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  togglePillActive: {
    backgroundColor: colors.brandRed,
    borderColor: colors.brandRed,
  },
  toggleText: {
    ...typography.caption,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  toggleTextActive: {
    color: colors.textOnBrand,
  },
  paginationRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: spacing.xs,
  },
  pageBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  pageBtnText: {
    ...typography.caption,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  pageLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  emptyText: {
    ...typography.bodySm,
    color: colors.textMuted,
  },
  errorText: {
    ...typography.caption,
    color: colors.error,
  },
  disabled: {
    opacity: 0.45,
  },
});
