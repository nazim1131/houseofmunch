import { apiClient } from "@/services/api-client";
import type {
  DevicePushTokenView,
  InAppNotificationView,
  PaginatedInAppNotificationsView,
  RegisterPushTokenPayload,
} from "@/types/api";

export const notificationsKeys = {
  all: ["notifications"] as const,
  list: (params?: { filter?: string; page?: number; limit?: number }) =>
    [
      "notifications",
      "list",
      params?.filter ?? "all",
      params?.page ?? 1,
      params?.limit ?? 30,
    ] as const,
  unreadCount: () => ["notifications", "unread-count"] as const,
};

export const notificationsApi = {
  async registerPushToken(payload: RegisterPushTokenPayload): Promise<DevicePushTokenView> {
    const response = await apiClient.post<DevicePushTokenView>("/notifications/push-token", payload);
    return response.data;
  },

  async removePushToken(token: string): Promise<{ deactivated: boolean }> {
    const response = await apiClient.delete<{ deactivated: boolean }>("/notifications/push-token", {
      data: { token },
    });
    return response.data;
  },

  async sendTestPush(): Promise<{
    sentCount: number;
    failureCount: number;
    invalidTokensDeactivated: number;
  }> {
    const response = await apiClient.post<{
      sentCount: number;
      failureCount: number;
      invalidTokensDeactivated: number;
    }>("/notifications/push-token/test", {});
    return response.data;
  },

  async listNotifications(params?: {
    filter?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedInAppNotificationsView> {
    const response = await apiClient.get<PaginatedInAppNotificationsView>("/notifications", {
      params,
    });
    return response.data;
  },

  async getUnreadCount(): Promise<{ unreadCount: number }> {
    const response = await apiClient.get<{ unreadCount: number }>("/notifications/unread-count");
    return response.data;
  },

  async markRead(
    id: string,
    read: boolean = true,
  ): Promise<{ notification: InAppNotificationView; unreadCount: number }> {
    const response = await apiClient.patch<{
      notification: InAppNotificationView;
      unreadCount: number;
    }>(`/notifications/${encodeURIComponent(id)}/read`, { read });
    return response.data;
  },

  async markAllRead(): Promise<{ unreadCount: number }> {
    const response = await apiClient.post<{ unreadCount: number }>("/notifications/read-all", {});
    return response.data;
  },
};
