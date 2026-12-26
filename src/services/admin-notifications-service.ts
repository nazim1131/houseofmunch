import { notificationsData } from "@/mocks/admin-notifications";
import { apiClient, shouldUseBackendApi } from "@/services/api";

export interface BackendInAppNotification {
  id: string;
  targetRole: string;
  category: "Orders" | "Kitchen" | "System" | "Payments";
  eventType: string;
  title: string;
  description: string;
  orderId?: string;
  orderNumber?: string;
  actionable: boolean;
  read: boolean;
  createdAt?: string;
}

export interface PaginatedBackendNotifications {
  items: BackendInAppNotification[];
  unreadCount: number;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const notificationsService = {
  get: () =>
    shouldUseBackendApi()
      ? {
          enabled: true,
          notifications: [],
          filters: ["All", "Unread", "Orders", "Payments", "System"],
        }
      : structuredClone(notificationsData),
  async list(params?: {
    filter?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedBackendNotifications> {
    const qs = new URLSearchParams();
    if (params?.filter) qs.set("filter", params.filter);
    qs.set("page", String(params?.page ?? 1));
    qs.set("limit", String(params?.limit ?? 100));
    return apiClient.get<PaginatedBackendNotifications>(`/notifications?${qs.toString()}`);
  },
  async markRead(
    id: string,
    read = true,
  ): Promise<{ notification: BackendInAppNotification; unreadCount: number }> {
    return apiClient.patch<{ notification: BackendInAppNotification; unreadCount: number }>(
      `/notifications/${encodeURIComponent(id)}/read`,
      { read },
    );
  },
  async markAllRead(): Promise<{ unreadCount: number }> {
    return apiClient.post<{ unreadCount: number }>("/notifications/read-all", {});
  },
};
