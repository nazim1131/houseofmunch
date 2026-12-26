import { createStore } from "@/lib/create-store";
import { apiClient, shouldUseBackendApi } from "@/services/api";

export interface PublicStoreStatus {
  storeOpen: boolean;
  manualStoreOpen?: boolean;
  withinScheduledHours?: boolean | null;
  timezone?: string;
  businessName: string;
  openingTime: string;
  closingTime: string;
  supportPhone?: string;
  supportEmail?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  country?: string;
  kitchenAddress?: string;
  deliveryMode: "EXTERNAL_PARTNER";
  taxConfigured: boolean;
}

export interface StoreAvailability {
  storeOpen: boolean;
  canOrder: boolean;
  status: "OPEN" | "CLOSED";
  overrideMode: "AUTO" | "FORCE_OPEN" | "FORCE_CLOSED";
  effectiveSource: "SCHEDULE" | "MANUAL_OVERRIDE" | "DEFAULT";
  manualStoreOpen: boolean;
  withinScheduledHours: boolean | null;
  timezone: string;
  businessName: string;
  openingTime: string;
  closingTime: string;
  nextOpeningAt: string | null;
  nextClosingAt: string | null;
  nextOpeningLabel: string | null;
  nextClosingLabel: string | null;
  overrideExpiresAt: string | null;
  closedMessage: string;
}

export const publicSettingsStore = createStore<{
  status: PublicStoreStatus | null;
  availability: StoreAvailability | null;
  loading: boolean;
  error: string | null;
}>({
  status: null,
  availability: null,
  loading: false,
  error: null,
});

export const usePublicSettings = () => publicSettingsStore.use((s) => s);

export const publicSettingsService = {
  async getAvailability(options?: { force?: boolean }): Promise<StoreAvailability | null> {
    if (!shouldUseBackendApi()) {
      return null;
    }
    const existing = publicSettingsStore.get();
    if (!options?.force && existing.availability && !existing.loading) {
      return existing.availability;
    }
    try {
      const availability = await apiClient.get<StoreAvailability>("/settings/availability", {
        cache: "no-store",
      });
      publicSettingsStore.set((prev) => ({ ...prev, availability, error: null }));
      return availability;
    } catch {
      return existing.availability;
    }
  },
  async getStatus(options?: { force?: boolean }): Promise<PublicStoreStatus | null> {
    if (!shouldUseBackendApi()) {
      return null;
    }
    const existing = publicSettingsStore.get();
    if (!options?.force && existing.status && !existing.loading) {
      return existing.status;
    }
    publicSettingsStore.set((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const status = await apiClient.get<PublicStoreStatus>("/settings/public", {
        cache: "no-store",
      });
      publicSettingsStore.set((prev) => ({ ...prev, status, loading: false, error: null }));
      return status;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not load kitchen settings.";
      publicSettingsStore.set((prev) => ({ ...prev, loading: false, error: message }));
      throw err;
    }
  },
  applyPublicSnapshot(status: PublicStoreStatus): void {
    publicSettingsStore.set((prev) => ({
      ...prev,
      status: {
        storeOpen: status.storeOpen,
        businessName: status.businessName,
        openingTime: status.openingTime,
        closingTime: status.closingTime,
        deliveryMode: status.deliveryMode,
        taxConfigured: status.taxConfigured,
        ...(status.manualStoreOpen !== undefined
          ? { manualStoreOpen: status.manualStoreOpen }
          : {}),
        ...(status.withinScheduledHours !== undefined
          ? { withinScheduledHours: status.withinScheduledHours }
          : {}),
        ...(status.timezone !== undefined ? { timezone: status.timezone } : {}),
        ...(status.supportPhone !== undefined ? { supportPhone: status.supportPhone } : {}),
        ...(status.supportEmail !== undefined ? { supportEmail: status.supportEmail } : {}),
        ...(status.addressLine1 !== undefined ? { addressLine1: status.addressLine1 } : {}),
        ...(status.addressLine2 !== undefined ? { addressLine2: status.addressLine2 } : {}),
        ...(status.city !== undefined ? { city: status.city } : {}),
        ...(status.state !== undefined ? { state: status.state } : {}),
        ...(status.pinCode !== undefined ? { pinCode: status.pinCode } : {}),
        ...(status.country !== undefined ? { country: status.country } : {}),
        ...(status.kitchenAddress !== undefined ? { kitchenAddress: status.kitchenAddress } : {}),
      },
      loading: false,
      error: null,
    }));
  },
  invalidateCache(): void {
    publicSettingsStore.set({ status: null, availability: null, loading: false, error: null });
  },
};
