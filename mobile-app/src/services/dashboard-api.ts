import { apiClient } from "@/services/api-client";
import type {
  AdminAnalyticsView,
  AdminCustomerAnalyticsView,
  AdminDashboardView,
  AdminPaymentsLedgerView,
  CustomerInsightsQueryParams,
  DashboardDateRangeParams,
  ListAdminPaymentsParams,
  PaginatedCustomerInsightsView,
} from "@/types/api";

export const dashboardKeys = {
  all: ["admin-dashboard"] as const,
  overview: (params?: DashboardDateRangeParams) =>
    ["admin-dashboard", "overview", params?.from ?? "all", params?.to ?? "all"] as const,
  analytics: (params?: DashboardDateRangeParams) =>
    ["admin-dashboard", "analytics", params?.from ?? "all", params?.to ?? "all"] as const,
  customerAnalytics: (params?: DashboardDateRangeParams) =>
    [
      "admin-dashboard",
      "customer-analytics",
      params?.from ?? "all",
      params?.to ?? "all",
    ] as const,
  customerInsights: (params?: CustomerInsightsQueryParams) =>
    [
      "admin-dashboard",
      "customer-insights",
      params?.from ?? "all",
      params?.to ?? "all",
      params?.sortBy ?? "spending",
      params?.page ?? 1,
      params?.limit ?? 15,
    ] as const,
  payments: (params?: ListAdminPaymentsParams) =>
    [
      "admin-dashboard",
      "payments",
      params?.from ?? "all",
      params?.to ?? "all",
      params?.paymentStatus ?? "ALL",
      params?.page ?? 1,
      params?.limit ?? 20,
    ] as const,
};

function buildDateParams(params?: DashboardDateRangeParams): Record<string, string> | undefined {
  if (!params) return undefined;
  const query: Record<string, string> = {};
  if (params.from?.trim()) query.from = params.from.trim();
  if (params.to?.trim()) query.to = params.to.trim();
  return Object.keys(query).length > 0 ? query : undefined;
}

export const dashboardApi = {
  async getDashboard(params?: DashboardDateRangeParams): Promise<AdminDashboardView> {
    const response = await apiClient.get<AdminDashboardView>("/admin/dashboard", {
      params: buildDateParams(params),
    });
    return response.data;
  },

  async getAnalytics(params?: DashboardDateRangeParams): Promise<AdminAnalyticsView> {
    const response = await apiClient.get<AdminAnalyticsView>("/admin/analytics", {
      params: buildDateParams(params),
    });
    return response.data;
  },

  async getPaymentsLedger(params?: ListAdminPaymentsParams): Promise<AdminPaymentsLedgerView> {
    const query: Record<string, string | number> = { ...(buildDateParams(params) ?? {}) };
    if (params?.paymentStatus) query.paymentStatus = params.paymentStatus;
    if (params?.search?.trim()) query.search = params.search.trim();
    if (typeof params?.page === "number") query.page = params.page;
    if (typeof params?.limit === "number") query.limit = params.limit;

    const response = await apiClient.get<AdminPaymentsLedgerView>("/admin/payments", {
      params: Object.keys(query).length > 0 ? query : undefined,
    });
    return response.data;
  },

  async getCustomerAnalytics(
    params?: DashboardDateRangeParams,
  ): Promise<AdminCustomerAnalyticsView> {
    const response = await apiClient.get<AdminCustomerAnalyticsView>(
      "/admin/analytics/customers",
      {
        params: buildDateParams(params),
      },
    );
    return response.data;
  },

  async getCustomerInsights(
    params?: CustomerInsightsQueryParams,
  ): Promise<PaginatedCustomerInsightsView> {
    const query: Record<string, string | number> = { ...(buildDateParams(params) ?? {}) };
    if (params?.sortBy) query.sortBy = params.sortBy;
    if (typeof params?.page === "number") query.page = params.page;
    if (typeof params?.limit === "number") query.limit = params.limit;

    const response = await apiClient.get<PaginatedCustomerInsightsView>(
      "/admin/analytics/customers/insights",
      {
        params: Object.keys(query).length > 0 ? query : undefined,
      },
    );
    return response.data;
  },
};
