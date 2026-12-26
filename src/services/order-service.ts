import { orderActions, ordersStore } from "@/stores/orders-store";
import type { BackendOrderStatus, Order, OrderStatus } from "@/types";
import { apiClient, mockResponse, shouldUseBackendApi } from "@/services/api";
import {
  mapBackendOrder,
  mapFrontendStatusToBackend,
  type BackendOrderView,
} from "@/services/backend-mappers";

interface BackendPaginatedOrders {
  items: BackendOrderView[];
  total: number;
  page: number;
  limit: number;
}

/** Kitchen & Admin order operations wired cleanly to NestJS endpoints in API mode. */
export const orderService = {
  async list(): Promise<Order[]> {
    if (shouldUseBackendApi()) {
      return orderService.listAdmin();
    }
    return mockResponse(ordersStore.get());
  },
  async get(id: string): Promise<Order | null> {
    if (shouldUseBackendApi()) {
      return orderService.getAdmin(id);
    }
    return mockResponse(ordersStore.get().find((o) => o.id === id) ?? null);
  },
  async updateStatus(id: string, status: OrderStatus): Promise<void> {
    if (shouldUseBackendApi()) {
      await orderService.updateAdminStatus(id, mapFrontendStatusToBackend(status));
      return;
    }
    await mockResponse(null, 150);
    orderActions.setStatus(id, status);
  },
  async extendPrep(id: string, minutes: number): Promise<number> {
    if (shouldUseBackendApi()) {
      const updated = await orderService.extendAdminPrep(id, minutes);
      return updated.prepExtension;
    }
    await mockResponse(null, 150);
    return orderActions.extendPrep(id, minutes);
  },

  async listAdmin(params?: {
    status?: BackendOrderStatus;
    search?: string;
    page?: number;
    limit?: number;
    archived?: boolean;
  }): Promise<Order[]> {
    const qs = new URLSearchParams();
    qs.set("limit", String(params?.limit ?? 100));
    if (params?.page) qs.set("page", String(params.page));
    if (params?.status) qs.set("status", params.status);
    if (params?.search?.trim()) qs.set("search", params.search.trim());
    if (params?.archived === true) qs.set("archived", "true");
    const res = await apiClient.get<BackendPaginatedOrders>(`/admin/orders?${qs.toString()}`);
    const mapped = res.items.map(mapBackendOrder);
    if (!params?.archived) {
      orderActions.setOrders(mapped);
    }
    return mapped;
  },
  async archiveAdminOrder(
    idOrMongoId: string,
  ): Promise<{ archived: boolean; alreadyArchived?: boolean; order: Order }> {
    const res = await apiClient.delete<{
      archived: boolean;
      alreadyArchived?: boolean;
      order: BackendOrderView;
    }>(`/admin/orders/${encodeURIComponent(idOrMongoId)}`);
    const mapped = mapBackendOrder(res.order);
    orderActions.removeOrder(mapped._id ?? mapped.id);
    orderActions.removeOrder(mapped.id);
    return {
      archived: Boolean(res.archived),
      ...(res.alreadyArchived !== undefined ? { alreadyArchived: res.alreadyArchived } : {}),
      order: mapped,
    };
  },
  async restoreAdminOrder(
    idOrMongoId: string,
  ): Promise<{ archived: boolean; alreadyRestored?: boolean; order: Order }> {
    const res = await apiClient.post<{
      archived: boolean;
      alreadyRestored?: boolean;
      order: BackendOrderView;
    }>(`/admin/orders/${encodeURIComponent(idOrMongoId)}/restore`);
    const mapped = mapBackendOrder(res.order);
    orderActions.upsertOrder(mapped);
    return {
      archived: Boolean(res.archived),
      ...(res.alreadyRestored !== undefined ? { alreadyRestored: res.alreadyRestored } : {}),
      order: mapped,
    };
  },
  async getAdmin(idOrNumber: string): Promise<Order> {
    const raw = await apiClient.get<BackendOrderView>(
      `/admin/orders/${encodeURIComponent(idOrNumber)}`,
    );
    const mapped = mapBackendOrder(raw);
    orderActions.upsertOrder(mapped);
    return mapped;
  },
  async updateAdminStatus(
    idOrNumber: string,
    status: BackendOrderStatus,
    reason?: string,
    note?: string,
  ): Promise<Order> {
    const raw = await apiClient.patch<BackendOrderView>(
      `/admin/orders/${encodeURIComponent(idOrNumber)}/status`,
      {
        status,
        ...(reason?.trim() ? { reason: reason.trim() } : {}),
        ...(note?.trim() ? { note: note.trim() } : {}),
      },
    );
    const mapped = mapBackendOrder(raw);
    orderActions.upsertOrder(mapped);
    return mapped;
  },
  async extendAdminPrep(idOrNumber: string, addMinutes: number): Promise<Order> {
    const raw = await apiClient.patch<BackendOrderView>(
      `/admin/orders/${encodeURIComponent(idOrNumber)}/prep-time`,
      { addMinutes },
    );
    const mapped = mapBackendOrder(raw);
    orderActions.upsertOrder(mapped);
    return mapped;
  },
  async cancelAdminOrder(idOrNumber: string, reason?: string): Promise<Order> {
    const raw = await apiClient.post<BackendOrderView>(
      `/admin/orders/${encodeURIComponent(idOrNumber)}/cancel`,
      { reason: reason?.trim() || "Cancelled by owner admin." },
    );
    const mapped = mapBackendOrder(raw);
    orderActions.upsertOrder(mapped);
    return mapped;
  },
  async updateAdminDelivery(
    idOrNumber: string,
    payload: {
      booked: boolean;
      partnerLabel?: string;
      trackingReference?: string;
      notes?: string;
    },
  ): Promise<Order> {
    const raw = await apiClient.patch<BackendOrderView>(
      `/admin/orders/${encodeURIComponent(idOrNumber)}/delivery`,
      payload,
    );
    const mapped = mapBackendOrder(raw);
    orderActions.upsertOrder(mapped);
    return mapped;
  },

  async listManager(params?: {
    status?: BackendOrderStatus;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<Order[]> {
    const qs = new URLSearchParams();
    qs.set("limit", String(params?.limit ?? 100));
    if (params?.page) qs.set("page", String(params.page));
    if (params?.status) qs.set("status", params.status);
    if (params?.search?.trim()) qs.set("search", params.search.trim());
    const res = await apiClient.get<BackendPaginatedOrders>(`/manager/orders?${qs.toString()}`);
    const mapped = res.items.map(mapBackendOrder);
    orderActions.setOrders(mapped);
    return mapped;
  },
  async getManager(idOrNumber: string): Promise<Order> {
    const raw = await apiClient.get<BackendOrderView>(
      `/manager/orders/${encodeURIComponent(idOrNumber)}`,
    );
    const mapped = mapBackendOrder(raw);
    orderActions.upsertOrder(mapped);
    return mapped;
  },
  async updateManagerStatus(
    idOrNumber: string,
    status: "CONFIRMED" | "PREPARING" | "READY" | "COMPLETED",
    note?: string,
  ): Promise<Order> {
    const raw = await apiClient.patch<BackendOrderView>(
      `/manager/orders/${encodeURIComponent(idOrNumber)}/status`,
      {
        status,
        ...(note?.trim() ? { note: note.trim() } : {}),
      },
    );
    const mapped = mapBackendOrder(raw);
    orderActions.upsertOrder(mapped);
    return mapped;
  },
  async extendManagerPrep(idOrNumber: string, addMinutes: number): Promise<Order> {
    const raw = await apiClient.patch<BackendOrderView>(
      `/manager/orders/${encodeURIComponent(idOrNumber)}/prep-time`,
      { addMinutes },
    );
    const mapped = mapBackendOrder(raw);
    orderActions.upsertOrder(mapped);
    return mapped;
  },
};
