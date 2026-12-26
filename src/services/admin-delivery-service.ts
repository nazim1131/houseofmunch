import { deliveryData } from "@/mocks/admin-delivery";
import { apiClient, shouldUseBackendApi } from "@/services/api";
import { mapBackendOrder, type BackendOrderView } from "@/services/backend-mappers";
import type { Order } from "@/types";

export interface BackendDeliveryQueueRow {
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  customerName: string;
  customerPhone: string;
  address: string;
  landmark: string;
  deliveryInstructions?: string;
  manualDispatch: {
    booked: boolean;
    partnerLabel?: string;
    trackingReference?: string;
    notes?: string;
    updatedAt?: string;
  };
  createdAt?: string;
}

export interface BackendPaginatedDeliveryQueue {
  items: BackendDeliveryQueueRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const deliveryService = {
  get: () => (shouldUseBackendApi() ? { deliveries: [] } : structuredClone(deliveryData)),
  async listQueue(params?: {
    page?: number;
    limit?: number;
  }): Promise<BackendPaginatedDeliveryQueue> {
    const qs = new URLSearchParams();
    qs.set("page", String(params?.page ?? 1));
    qs.set("limit", String(params?.limit ?? 100));
    return apiClient.get<BackendPaginatedDeliveryQueue>(`/admin/delivery?${qs.toString()}`);
  },
  async updateManualDispatch(
    orderIdOrNumber: string,
    payload: {
      booked: boolean;
      partnerLabel?: string;
      trackingReference?: string;
      notes?: string;
    },
  ): Promise<Order> {
    const raw = await apiClient.patch<BackendOrderView>(
      `/admin/orders/${encodeURIComponent(orderIdOrNumber)}/delivery`,
      payload,
    );
    return mapBackendOrder(raw);
  },
};
