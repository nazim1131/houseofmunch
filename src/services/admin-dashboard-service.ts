import {
  dashboardKpis,
  dashboardBars,
  dashboardPopular,
  dashboardRecentOrderIds,
} from "@/mocks/admin-dashboard";
import { apiClient, shouldUseBackendApi } from "@/services/api";
import { mapBackendOrder, type BackendOrderView } from "@/services/backend-mappers";
import type { Order } from "@/types";

export interface BackendAdminDashboardView {
  range: { from: string | null; to: string | null };
  store: {
    storeOpen: boolean;
    businessName: string;
    openingTime: string;
    closingTime: string;
    deliveryMode: "EXTERNAL_PARTNER";
    taxConfigured: boolean;
  };
  ordersSummary: {
    totalOrders: number;
    pendingPaymentCount: number;
    pendingAcceptanceCount?: number;
    confirmedCount: number;
    preparingCount: number;
    readyCount: number;
    completedCount: number;
    cancelledCount: number;
    rejectedCount: number;
    activeKitchenCount: number;
  };
  revenueSummary: {
    currency: "INR";
    paidOrdersCount: number;
    paidRevenue: number;
    averageOrderValue: number;
    refundedOrdersCount: number;
    refundedAmount: number;
    refundPendingCount: number;
    failedPaymentsCount: number;
  };
  menuSummary: {
    totalCategories: number;
    activeCategories: number;
    totalProducts: number;
    availableProducts: number;
    unavailableProducts: number;
    approvedPriceProducts: number;
  };
  customerSummary: {
    totalCustomers: number;
    activeCustomers: number;
    pendingVerificationCustomers: number;
    disabledCustomers: number;
  };
  popularItems: Array<{
    productId: string;
    name: string;
    quantitySold: number;
    revenue: number;
  }>;
  recentOrders: BackendOrderView[];
}

export interface MappedAdminDashboardView extends Omit<BackendAdminDashboardView, "recentOrders"> {
  recentOrders: Order[];
}

export const adminDashboardService = {
  kpis: () => dashboardKpis,
  bars: () => dashboardBars,
  popular: () => dashboardPopular,
  recentOrderIds: () => dashboardRecentOrderIds,
  async getDashboard(range?: {
    from?: string;
    to?: string;
  }): Promise<MappedAdminDashboardView | null> {
    if (!shouldUseBackendApi()) return null;
    const qs = new URLSearchParams();
    if (range?.from) qs.set("from", range.from);
    if (range?.to) qs.set("to", range.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const view = await apiClient.get<BackendAdminDashboardView>(`/admin/dashboard${suffix}`);
    return {
      ...view,
      recentOrders: view.recentOrders.map(mapBackendOrder),
    };
  },
};
