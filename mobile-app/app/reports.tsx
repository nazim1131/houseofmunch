import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SalesTrendChart } from "@/components/reports/SalesTrendChart";
import { ErrorState, LoadingState } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/services/api-client";
import { dashboardApi, dashboardKeys } from "@/services/dashboard-api";
import { exportReportAsCsv, exportReportAsPdf } from "@/services/report-export";
import { colors, radii, spacing, typography } from "@/theme";
import { formatInr, formatLocalDate, formatLocalTime } from "@/utils/formatters";
import {
  buildReportCsv,
  buildReportPdfHtml,
  buildSalesTrendSeries,
  computeReportDateRange,
  getIstDateParts,
  paiseToInrSafe,
  selectTopProductsForSort,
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

export default function ReportsScreen() {
  const { status: authStatus } = useAuth();
  const [preset, setPreset] = useState<ReportDatePreset>("TODAY");
  const [customFromInput, setCustomFromInput] = useState(() => getIstDateParts().dateStr);
  const [customToInput, setCustomToInput] = useState(() => getIstDateParts().dateStr);
  const [appliedCustom, setAppliedCustom] = useState<{ fromDate: string; toDate: string }>(() => {
    const today = getIstDateParts().dateStr;
    return { fromDate: today, toDate: today };
  });
  const [customError, setCustomError] = useState<string | null>(null);

  const [trendMetric, setTrendMetric] = useState<"revenue" | "orderCount">("revenue");
  const [trendGranularity, setTrendGranularity] = useState<"HOURLY" | "DAILY">("HOURLY");
  const [productSort, setProductSort] = useState<"quantity" | "revenue">("quantity");
  const [refreshing, setRefreshing] = useState(false);
  const [exportingKind, setExportingKind] = useState<"csv" | "pdf" | null>(null);

  const rangeResult = useMemo(
    () =>
      computeReportDateRange(
        preset,
        preset === "CUSTOM" ? appliedCustom : undefined,
      ),
    [preset, appliedCustom],
  );
  const activeRange = rangeResult.range;

  const queryParams = useMemo(
    () =>
      activeRange
        ? { from: activeRange.fromIso, to: activeRange.toIso }
        : undefined,
    [activeRange],
  );

  const analyticsQuery = useQuery({
    queryKey: dashboardKeys.analytics(queryParams),
    queryFn: () => dashboardApi.getAnalytics(queryParams),
    enabled: authStatus === "authenticated" && Boolean(queryParams),
    staleTime: 30_000,
  });

  const paymentsQuery = useQuery({
    queryKey: dashboardKeys.payments({ ...(queryParams ?? {}), page: 1, limit: 15 }),
    queryFn: () =>
      dashboardApi.getPaymentsLedger({ ...(queryParams ?? {}), page: 1, limit: 15 }),
    enabled: authStatus === "authenticated" && Boolean(queryParams),
    staleTime: 30_000,
  });

  function handleSelectPreset(next: ReportDatePreset) {
    setPreset(next);
    setCustomError(null);
    if (next === "TODAY" || next === "YESTERDAY") {
      setTrendGranularity("HOURLY");
    } else if (next !== "CUSTOM") {
      setTrendGranularity("DAILY");
    }
  }

  function handleApplyCustomRange() {
    const check = computeReportDateRange("CUSTOM", {
      fromDate: customFromInput,
      toDate: customToInput,
    });
    if (check.error || !check.range) {
      setCustomError(check.error ?? "Invalid custom range.");
      return;
    }
    setCustomError(null);
    setAppliedCustom({
      fromDate: customFromInput.trim(),
      toDate: customToInput.trim(),
    });
    if (check.range.fromDateIst === check.range.toDateIst) {
      setTrendGranularity("HOURLY");
    } else {
      setTrendGranularity("DAILY");
    }
  }

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([analyticsQuery.refetch(), paymentsQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  }

  async function handleExport(kind: "csv" | "pdf") {
    if (exportingKind || !analyticsQuery.data || !activeRange) return;
    setExportingKind(kind);
    try {
      const generatedAtIst = `${new Date().toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      })} IST`;
      const slug = `${activeRange.fromDateIst}_to_${activeRange.toDateIst}`;

      if (kind === "csv") {
        const csv = buildReportCsv({
          analytics: analyticsQuery.data,
          payments: paymentsQuery.data,
          rangeLabel: activeRange.label,
          generatedAtIst,
        });
        await exportReportAsCsv(csv, slug);
      } else {
        const html = buildReportPdfHtml({
          analytics: analyticsQuery.data,
          rangeLabel: activeRange.label,
          generatedAtIst,
        });
        await exportReportAsPdf(html, slug);
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : `Unable to export ${kind.toUpperCase()} report.`;
      Alert.alert("Export Failed", msg);
    } finally {
      setExportingKind(null);
    }
  }

  const analytics = analyticsQuery.data;
  const payments = paymentsQuery.data;
  const summary = analytics?.summary;

  const trendPoints = useMemo(() => {
    if (!activeRange) return [];
    return buildSalesTrendSeries(analytics, activeRange, trendGranularity);
  }, [analytics, activeRange, trendGranularity]);

  const displayedProducts = useMemo(
    () => selectTopProductsForSort(analytics, productSort),
    [analytics, productSort],
  );

  if (analyticsQuery.isLoading && !analytics) {
    return <LoadingState message="Loading business reports..." />;
  }

  if (analyticsQuery.error && !analytics) {
    const isForbidden =
      analyticsQuery.error instanceof ApiError && analyticsQuery.error.isForbidden;
    return (
      <ErrorState
        title={isForbidden ? "Authorization Required" : "Unable to Load Reports"}
        message={
          isForbidden
            ? "Your session is active, but this account lacks permission to view Owner reports."
            : analyticsQuery.error.message || "Could not load analytics report."
        }
        onRetry={() => {
          void handleRefresh();
        }}
      />
    );
  }

  const grossPaymentsInr = paiseToInrSafe(
    summary?.grossOrderValuePaise,
    summary?.grossOrderValue,
  );
  const completedRefundsInr = paiseToInrSafe(
    summary?.refundedAmountPaise,
    summary?.refundedAmount,
  );
  const pendingRefundsInr = paiseToInrSafe(
    summary?.refundPendingAmountPaise,
    summary?.refundPendingAmount,
  );
  const netRetainedInr = paiseToInrSafe(
    summary?.netCollectedPaise,
    summary?.netCollected,
  );
  const paidSalesInr = paiseToInrSafe(summary?.paidRevenuePaise, summary?.paidRevenue);
  const aovInr = paiseToInrSafe(
    summary?.averageOrderValuePaise,
    summary?.averageOrderValue,
  );
  const fmtOptInr = (val: number | null) => (val === null ? "—" : formatInr(val));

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
      {/* Date Range Presets (Asia/Kolkata) */}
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
            <Pressable style={styles.applyBtn} onPress={handleApplyCustomRange}>
              <Text style={styles.applyBtnText}>Apply Custom Range</Text>
            </Pressable>
          </View>
        ) : null}

        <Text style={styles.rangeLabelText}>{activeRange?.label ?? "—"}</Text>

        {/* Export Controls */}
        <View style={styles.exportRow}>
          <Pressable
            style={[styles.exportBtn, (!analytics || exportingKind !== null) && styles.disabled]}
            disabled={!analytics || exportingKind !== null}
            onPress={() => {
              void handleExport("csv");
            }}
          >
            {exportingKind === "csv" ? (
              <ActivityIndicator size="small" color={colors.textOnYellow} />
            ) : (
              <>
                <Ionicons name="document-text-outline" size={16} color={colors.textOnYellow} />
                <Text style={styles.exportBtnText}>Export CSV</Text>
              </>
            )}
          </Pressable>

          <Pressable
            style={[styles.exportBtn, styles.pdfBtn, (!analytics || exportingKind !== null) && styles.disabled]}
            disabled={!analytics || exportingKind !== null}
            onPress={() => {
              void handleExport("pdf");
            }}
          >
            {exportingKind === "pdf" ? (
              <ActivityIndicator size="small" color={colors.textOnBrand} />
            ) : (
              <>
                <Ionicons name="print-outline" size={16} color={colors.textOnBrand} />
                <Text style={styles.pdfBtnText}>Export PDF</Text>
              </>
            )}
          </Pressable>
        </View>
      </View>

      {/* Sales Summary */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Sales Summary</Text>
        <View style={styles.kpiGrid}>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>Active Paid Sales</Text>
            <Text style={[styles.kpiValue, { color: colors.brandRed }]}>
              {fmtOptInr(paidSalesInr)}
            </Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>Total Orders</Text>
            <Text style={styles.kpiValue}>{summary?.totalOrders ?? 0}</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>Avg Order Value</Text>
            <Text style={styles.kpiValue}>{fmtOptInr(aovInr)}</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>Completed</Text>
            <Text style={[styles.kpiValue, { color: colors.success }]}>
              {summary?.completedCount ?? 0}
            </Text>
          </View>
        </View>

        <View style={styles.miniStatsRow}>
          <Text style={styles.miniStat}>Rejected: {summary?.rejectedCount ?? 0}</Text>
          <Text style={styles.miniStat}>Cancelled: {summary?.cancelledCount ?? 0}</Text>
          <Text style={styles.miniStat}>
            Pending: {(summary?.pendingAcceptanceCount ?? 0) + (summary?.pendingPaymentCount ?? 0)}
          </Text>
        </View>
      </View>

      {/* Revenue & Refund Analytics */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Revenue &amp; Refund Analytics</Text>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Gross Payments Collected</Text>
          <Text style={styles.metricValue}>{fmtOptInr(grossPaymentsInr)}</Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>
            Completed Refund Amount ({summary?.refundedOrdersCount ?? 0} orders)
          </Text>
          <Text style={[styles.metricValue, { color: colors.error }]}>
            {fmtOptInr(completedRefundsInr)}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>
            Pending Refund Amount ({summary?.refundPendingCount ?? 0} initiated, not completed)
          </Text>
          <Text style={[styles.metricValue, { color: colors.warning }]}>
            {fmtOptInr(pendingRefundsInr)}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Net Retained (After Completed Refunds)</Text>
          <Text style={[styles.metricValue, { color: colors.success }]}>
            {fmtOptInr(netRetainedInr)}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>
            Average Order Value ({summary?.paidOrdersCount ?? 0} active paid)
          </Text>
          <Text style={styles.metricValue}>{fmtOptInr(aovInr)}</Text>
        </View>
        <Text style={styles.definitionNote}>
          Gross Payments Collected includes all non-archived orders with paymentStatus PAID,
          REFUND_PENDING, or REFUNDED. Net Retained = Gross Payments Collected minus Completed
          Refunds only; pending refunds remain excluded from completed refunds until finalized.
        </Text>
      </View>

      {/* Sales Trend Chart */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.sectionTitle}>Sales Trend</Text>
          <View style={styles.toggleRow}>
            <Pressable
              style={[styles.togglePill, trendMetric === "revenue" && styles.togglePillActive]}
              onPress={() => setTrendMetric("revenue")}
            >
              <Text
                style={[
                  styles.toggleText,
                  trendMetric === "revenue" && styles.toggleTextActive,
                ]}
              >
                Revenue
              </Text>
            </Pressable>
            <Pressable
              style={[styles.togglePill, trendMetric === "orderCount" && styles.togglePillActive]}
              onPress={() => setTrendMetric("orderCount")}
            >
              <Text
                style={[
                  styles.toggleText,
                  trendMetric === "orderCount" && styles.toggleTextActive,
                ]}
              >
                Orders
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.toggleRow}>
          <Pressable
            style={[styles.togglePill, trendGranularity === "HOURLY" && styles.togglePillActive]}
            onPress={() => setTrendGranularity("HOURLY")}
          >
            <Text
              style={[
                styles.toggleText,
                trendGranularity === "HOURLY" && styles.toggleTextActive,
              ]}
            >
              Hourly (IST)
            </Text>
          </Pressable>
          <Pressable
            style={[styles.togglePill, trendGranularity === "DAILY" && styles.togglePillActive]}
            onPress={() => setTrendGranularity("DAILY")}
          >
            <Text
              style={[
                styles.toggleText,
                trendGranularity === "DAILY" && styles.toggleTextActive,
              ]}
            >
              Daily
            </Text>
          </Pressable>
        </View>

        <SalesTrendChart points={trendPoints} metric={trendMetric} />
      </View>

      {/* Order Status Breakdown */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Order Status Breakdown</Text>
        {(
          [
            { label: "Completed", count: summary?.completedCount ?? 0 },
            { label: "Ready for Pickup", count: summary?.readyCount ?? 0 },
            { label: "Preparing", count: summary?.preparingCount ?? 0 },
            { label: "Confirmed (Accepted)", count: summary?.confirmedCount ?? 0 },
            { label: "Pending Acceptance", count: summary?.pendingAcceptanceCount ?? 0 },
            { label: "Pending Payment", count: summary?.pendingPaymentCount ?? 0 },
            { label: "Rejected", count: summary?.rejectedCount ?? 0 },
            { label: "Cancelled", count: summary?.cancelledCount ?? 0 },
          ] as const
        ).map((row) => (
          <View key={row.label} style={styles.metricRow}>
            <Text style={styles.metricLabel}>{row.label}</Text>
            <Text style={styles.metricValue}>{row.count}</Text>
          </View>
        ))}
      </View>

      {/* Product Performance */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.sectionTitle}>Product Performance</Text>
          <View style={styles.toggleRow}>
            <Pressable
              style={[styles.togglePill, productSort === "quantity" && styles.togglePillActive]}
              onPress={() => setProductSort("quantity")}
            >
              <Text
                style={[
                  styles.toggleText,
                  productSort === "quantity" && styles.toggleTextActive,
                ]}
              >
                Qty
              </Text>
            </Pressable>
            <Pressable
              style={[styles.togglePill, productSort === "revenue" && styles.togglePillActive]}
              onPress={() => setProductSort("revenue")}
            >
              <Text
                style={[
                  styles.toggleText,
                  productSort === "revenue" && styles.toggleTextActive,
                ]}
              >
                Revenue
              </Text>
            </Pressable>
          </View>
        </View>

        {displayedProducts.length === 0 ? (
          <Text style={styles.emptyText}>No paid product sales in this period.</Text>
        ) : (
          displayedProducts.map((item, idx) => (
            <View key={`${item.productId}-${idx}`} style={styles.metricRow}>
              <View style={styles.productLeft}>
                <Text style={styles.productTitle} numberOfLines={1}>
                  {idx + 1}. {item.name}
                </Text>
                <Text style={styles.productSub}>{item.quantitySold} sold (snapshot pricing)</Text>
              </View>
              <Text style={styles.metricValue}>{formatInr(item.revenue)}</Text>
            </View>
          ))
        )}

        {(analytics?.categoryBreakdown ?? []).length > 0 ? (
          <View style={styles.categorySection}>
            <Text style={styles.subHeading}>By Category</Text>
            {(analytics?.categoryBreakdown ?? []).map((cat) => (
              <View key={cat.categoryName} style={styles.metricRow}>
                <View style={styles.productLeft}>
                  <Text style={styles.productTitle}>{cat.categoryName}</Text>
                  <Text style={styles.productSub}>
                    {cat.ordersCount} paid orders · {cat.sharePercent}% share
                  </Text>
                </View>
                <Text style={styles.metricValue}>{formatInr(cat.revenue)}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {/* Payment & Refund Overview (Read-Only) */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Payment &amp; Refund Overview</Text>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Successful Razorpay Payments (PAID)</Text>
          <Text style={[styles.metricValue, { color: colors.success }]}>
            {summary?.paidOrdersCount ?? 0}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Pending Payments</Text>
          <Text style={styles.metricValue}>{summary?.pendingPaymentsCount ?? 0}</Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Failed Payments</Text>
          <Text style={[styles.metricValue, { color: colors.error }]}>
            {summary?.failedPaymentsCount ?? 0}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Refund Pending (Initiated / Not Completed)</Text>
          <Text style={[styles.metricValue, { color: colors.warning }]}>
            {summary?.refundPendingCount ?? 0} ({fmtOptInr(pendingRefundsInr)})
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Completed Refunds (REFUNDED)</Text>
          <Text style={styles.metricValue}>
            {summary?.refundedOrdersCount ?? 0} ({fmtOptInr(completedRefundsInr)})
          </Text>
        </View>

        {payments && payments.items.length > 0 ? (
          <View style={styles.categorySection}>
            <Text style={styles.subHeading}>Recent Payment &amp; Refund Ledger</Text>
            {payments.items.slice(0, 6).map((row) => (
              <View key={row.orderId} style={styles.ledgerRow}>
                <View style={styles.productLeft}>
                  <Text style={styles.productTitle}>
                    #{row.orderNumber} · {row.paymentStatus}
                  </Text>
                  <Text style={styles.productSub}>
                    {row.orderStatus}
                    {row.createdAt
                      ? ` · ${formatLocalDate(row.createdAt)} ${formatLocalTime(row.createdAt)}`
                      : ""}
                  </Text>
                </View>
                <Text style={styles.metricValue}>{formatInr(row.total)}</Text>
              </View>
            ))}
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
  exportRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  exportBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.brandYellowSoft,
    borderWidth: 1,
    borderColor: colors.brandYellow,
  },
  exportBtnText: {
    ...typography.label,
    color: colors.textOnYellow,
  },
  pdfBtn: {
    backgroundColor: colors.brandRed,
    borderColor: colors.brandRed,
  },
  pdfBtnText: {
    ...typography.label,
    color: colors.textOnBrand,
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
  miniStatsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: spacing.xs,
  },
  miniStat: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: "600",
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
  definitionNote: {
    ...typography.caption,
    color: colors.textMuted,
    fontStyle: "italic",
    marginTop: 4,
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
  productLeft: {
    flex: 1,
    gap: 2,
  },
  productTitle: {
    ...typography.bodySm,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  productSub: {
    ...typography.caption,
    color: colors.textMuted,
  },
  categorySection: {
    marginTop: spacing.xs,
    gap: spacing.xs,
  },
  ledgerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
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
    opacity: 0.6,
  },
});
