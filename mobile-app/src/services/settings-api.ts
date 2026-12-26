import { apiClient } from "@/services/api-client";
import type { StoreSettingsView, UpdateStoreSettingsPayload } from "@/types/api";

export const settingsKeys = {
  all: ["admin-settings"] as const,
  store: () => ["admin-settings", "store"] as const,
};

export const settingsApi = {
  async getSettings(): Promise<StoreSettingsView> {
    const response = await apiClient.get<StoreSettingsView>("/admin/settings");
    return response.data;
  },

  async updateSettings(payload: UpdateStoreSettingsPayload): Promise<StoreSettingsView> {
    const response = await apiClient.patch<StoreSettingsView>("/admin/settings", payload);
    return response.data;
  },

  async updateStoreOpen(storeOpen: boolean): Promise<StoreSettingsView> {
    return this.updateSettings({ storeOpen });
  },
};
