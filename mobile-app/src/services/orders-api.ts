import { apiClient } from "@/services/api-client";
import type {
  ListOrdersQueryParams,
  OrderArchiveResult,
  OrderView,
  PaginatedResponse,
  UpdateManualDeliveryPayload,
  UpdateOrderStatusPayload,
} from "@/types/api";

export const ordersKeys = {
  all: ["admin-orders"] as const,
  lists: () => ["admin-orders", "list"] as const,
  list: (params?: ListOrdersQueryParams) =>
    [
      "admin-orders",
      "list",
      params?.status ?? "ALL",
      params?.archived ?? false,
      params?.search ?? "",
      params?.page ?? 1,
      params?.limit ?? 20,
    ] as const,
  details: () => ["admin-orders", "detail"] as const,
  detail: (idOrNumber: string) => ["admin-orders", "detail", idOrNumber] as const,
};

export function buildOrdersQueryParams(
  params?: ListOrdersQueryParams,
): Record<string, string | number | boolean> | undefined {
  if (!params) return undefined;
  const query: Record<string, string | number | boolean> = {};
  if (params.status) query.status = params.status;
  if (typeof params.archived === "boolean") query.archived = params.archived;
  if (params.search?.trim()) query.search = params.search.trim();
  if (typeof params.page === "number") query.page = params.page;
  if (typeof params.limit === "number") query.limit = params.limit;
  return Object.keys(query).length > 0 ? query : undefined;
}

export const ordersApi = {
  async listOrders(params?: ListOrdersQueryParams): Promise<PaginatedResponse<OrderView>> {
    const response = await apiClient.get<PaginatedResponse<OrderView>>("/admin/orders", {
      params: buildOrdersQueryParams(params),
    });
    return response.data;
  },

  async getOrder(idOrNumber: string): Promise<OrderView> {
    const response = await apiClient.get<OrderView>(
      `/admin/orders/${encodeURIComponent(idOrNumber)}`,
    );
    return response.data;
  },

  async updateOrderStatus(
    idOrNumber: string,
    payload: UpdateOrderStatusPayload,
  ): Promise<OrderView> {
    const response = await apiClient.patch<OrderView>(
      `/admin/orders/${encodeURIComponent(idOrNumber)}/status`,
      payload,
    );
    return response.data;
  },

  async extendPrepTime(idOrNumber: string, addMinutes: number): Promise<OrderView> {
    const response = await apiClient.patch<OrderView>(
      `/admin/orders/${encodeURIComponent(idOrNumber)}/prep-time`,
      { addMinutes },
    );
    return response.data;
  },

  async cancelOrder(idOrNumber: string, reason: string): Promise<OrderView> {
    const response = await apiClient.post<OrderView>(
      `/admin/orders/${encodeURIComponent(idOrNumber)}/cancel`,
      { reason },
    );
    return response.data;
  },

  async updateManualDelivery(
    idOrNumber: string,
    payload: UpdateManualDeliveryPayload,
  ): Promise<OrderView> {
    const response = await apiClient.patch<OrderView>(
      `/admin/orders/${encodeURIComponent(idOrNumber)}/delivery`,
      payload,
    );
    return response.data;
  },

  async archiveOrder(orderMongoId: string): Promise<OrderArchiveResult> {
    const response = await apiClient.delete<OrderArchiveResult>(
      `/admin/orders/${encodeURIComponent(orderMongoId)}`,
    );
    return response.data;
  },

  async restoreOrder(orderMongoId: string): Promise<OrderArchiveResult> {
    const response = await apiClient.post<OrderArchiveResult>(
      `/admin/orders/${encodeURIComponent(orderMongoId)}/restore`,
    );
    return response.data;
  },
};
