import { apiClient } from "@/services/api-client";
import type { ChangeStaffPasswordPayload, OwnerSessionView } from "@/types/api";

export const accountApi = {
  async getProfile(): Promise<OwnerSessionView> {
    const response = await apiClient.get<OwnerSessionView>("/auth/me");
    return response.data;
  },

  async updateProfileName(name: string): Promise<OwnerSessionView> {
    const response = await apiClient.patch<OwnerSessionView>("/auth/me", {
      name: name.trim(),
    });
    return response.data;
  },

  async changePassword(
    payload: ChangeStaffPasswordPayload,
  ): Promise<{ message: string }> {
    const response = await apiClient.post<{ message: string }>(
      "/auth/staff/password/change",
      payload,
    );
    return response.data;
  },
};
