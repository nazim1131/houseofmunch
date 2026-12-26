import { settingsData } from "@/mocks/admin-settings";
import { apiClient, shouldUseBackendApi } from "@/services/api";

export interface BackendStoreSettings {
  storeOpen: boolean;
  manualStoreOpen?: boolean;
  withinScheduledHours?: boolean | null;
  timezone?: string;
  businessName: string;
  supportPhone: string;
  supportEmail: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pinCode: string;
  country: string;
  kitchenAddress: string;
  openingTime: string;
  closingTime: string;
  deliveryMode: "EXTERNAL_PARTNER";
  maxPrepExtensionMinutes: number;
  taxConfigured: boolean;
  taxRatePercent: number | null;
  taxLabel: string;
  taxShortLabel: string;
  autoAcceptPaidOrders: boolean;
  deliveryNotes: string;
  configurationGaps: string[];
  updatedBy?: string;
  updatedAt?: string;
}

export interface UpdateBackendStoreSettingsDto {
  storeOpen?: boolean;
  businessName?: string;
  supportPhone?: string;
  supportEmail?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  country?: string;
  openingTime?: string;
  closingTime?: string;
  maxPrepExtensionMinutes?: number;
  taxRatePercent?: number | null;
  taxLabel?: string;
  taxShortLabel?: string;
  autoAcceptPaidOrders?: boolean;
  deliveryNotes?: string;
}

export const settingsService = {
  get: () =>
    shouldUseBackendApi()
      ? {
          open: false,
          businessName: "",
          phone: "",
          addressLine1: "",
          addressLine2: "",
          city: "",
          state: "",
          pinCode: "",
          country: "India",
          opening: "",
          closing: "",
          maxPrep: "10",
          tax: "",
        }
      : {
          ...structuredClone(settingsData),
          addressLine1: "",
          addressLine2: "",
          city: "",
          state: "",
          pinCode: "",
          country: "India",
        },
  async getAdminSettings(): Promise<BackendStoreSettings> {
    return apiClient.get<BackendStoreSettings>("/admin/settings");
  },
  async updateAdminSettings(dto: UpdateBackendStoreSettingsDto): Promise<BackendStoreSettings> {
    return apiClient.patch<BackendStoreSettings>("/admin/settings", dto);
  },
};
