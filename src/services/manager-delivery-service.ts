import { managerDeliveries } from "@/mocks/manager-delivery";
import { apiClient, shouldUseBackendApi } from "@/services/api";
import type { BackendPaginatedDeliveryQueue } from "@/services/admin-delivery-service";

export const managerDeliveryService = {
  list: () => (shouldUseBackendApi() ? [] : managerDeliveries.map((delivery) => ({ ...delivery }))),
  async listDeliveryQueue(params?: { page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    qs.set("page", String(params?.page ?? 1));
    qs.set("limit", String(params?.limit ?? 100));
    return apiClient.get<BackendPaginatedDeliveryQueue>(`/manager/delivery?${qs.toString()}`);
  },
};
