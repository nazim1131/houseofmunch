import { paymentsData } from "@/mocks/admin-payments";
import { apiClient, shouldUseBackendApi } from "@/services/api";
import { mapBackendOrder, type BackendOrderView } from "@/services/backend-mappers";
import type { Order } from "@/types";

export interface BackendPaymentLedgerRow {
  orderId: string;
  orderNumber: string;
  customerName: string;
  currency: "INR";
  totalPaise: number;
  total: number;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpayRefundId?: string;
  refundAmountPaise?: number;
  refundStatus?: string;
  paymentFailureReason?: string;
  createdAt?: string;
}

export interface BackendAdminPaymentsLedger {
  summary: {
    currency: "INR";
    paidOrdersCount: number;
    paidRevenue: number;
    averageOrderValue: number;
    refundedOrdersCount: number;
    refundedAmount: number;
    refundPendingCount: number;
    failedPaymentsCount: number;
  };
  items: BackendPaymentLedgerRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const paymentsService = {
  get: () =>
    shouldUseBackendApi()
      ? {
          payments: [],
          filters: [
            "All payments",
            "Successful",
            "Pending",
            "Failed",
            "Refund Pending",
            "Refunded",
          ],
        }
      : structuredClone(paymentsData),
  async listPayments(params?: {
    page?: number;
    limit?: number;
    search?: string;
    paymentStatus?: string;
  }): Promise<BackendAdminPaymentsLedger> {
    const qs = new URLSearchParams();
    qs.set("page", String(params?.page ?? 1));
    qs.set("limit", String(params?.limit ?? 100));
    if (params?.search?.trim()) qs.set("search", params.search.trim());
    if (params?.paymentStatus) qs.set("paymentStatus", params.paymentStatus);
    return apiClient.get<BackendAdminPaymentsLedger>(`/admin/payments?${qs.toString()}`);
  },
  async initiateRefund(orderIdOrNumber: string, reason: string): Promise<Order> {
    const raw = await apiClient.post<BackendOrderView>(
      `/admin/payments/orders/${encodeURIComponent(orderIdOrNumber)}/refund`,
      { reason: reason.trim() },
    );
    return mapBackendOrder(raw);
  },
};
