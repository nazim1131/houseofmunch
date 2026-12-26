import { analyticsData } from "@/mocks/admin-analytics";
import { apiClient, shouldUseBackendApi } from "@/services/api";

export interface BackendAdminAnalyticsView {
  range: { from: string | null; to: string | null };
  summary: {
    totalOrders: number;
    pendingPaymentCount: number;
    confirmedCount: number;
    preparingCount: number;
    readyCount: number;
    completedCount: number;
    cancelledCount: number;
    rejectedCount: number;
    activeKitchenCount: number;
    paidOrdersCount: number;
    paidRevenue: number;
    averageOrderValue: number;
    refundedOrdersCount: number;
    refundedAmount: number;
    refundPendingCount: number;
    failedPaymentsCount: number;
  };
  categoryBreakdown: Array<{
    categoryName: string;
    ordersCount: number;
    revenue: number;
    sharePercent: number;
  }>;
  topProducts: Array<{
    productId: string;
    name: string;
    quantitySold: number;
    revenue: number;
  }>;
  dailySeries: Array<{
    date: string;
    paidOrderCount: number;
    revenue: number;
  }>;
}

export const analyticsService = {
  get: () => structuredClone(analyticsData),
  async getAnalytics(from?: string, to?: string): Promise<BackendAdminAnalyticsView | null> {
    if (!shouldUseBackendApi()) return null;
    const qs = new URLSearchParams();
    if (from) qs.set("from", from);
    if (to) qs.set("to", to);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiClient.get<BackendAdminAnalyticsView>(`/admin/analytics${suffix}`);
  },
  async exportCsv(from?: string, to?: string): Promise<{ filename: string; csv: string }> {
    const qs = new URLSearchParams();
    if (from) qs.set("from", from);
    if (to) qs.set("to", to);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const { text, filename } = await apiClient.getText(`/admin/analytics/export${suffix}`);
    return {
      filename: filename ?? `house-of-munch-analytics-${from || "all"}-to-${to || "present"}.csv`,
      csv: text,
    };
  },
};
