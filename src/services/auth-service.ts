import { createStore } from "@/lib/create-store";
import { apiClient, ApiError, isApiConfigured, setApiAuthHandlers } from "@/services/api";
import { realtimeService } from "@/services/realtime-service";
import { storefrontAccountService } from "@/services/storefront-account-service";

export type AppArea = "customer" | "admin" | "manager";

export type AuthStatus = "unauthenticated" | "loading" | "authenticated" | "forbidden";

export interface Session {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  role: AppArea;
  roleLabel?: string;
  permissions?: string[];
}

export interface AuthState {
  status: AuthStatus;
  session: Session | null;
  error?: string;
}

export interface PersistedCustomerAddress {
  id: string;
  label: string;
  address: string;
  landmark: string;
  contact: string;
  latitude?: number;
  longitude?: number;
  formattedAddress?: string;
  mapPinLabel?: string;
  deliveryInstructions?: string;
  isDefault: boolean;
  updatedAt?: string;
}

export interface CustomerNotificationPreferences {
  smsOptIn: boolean;
  whatsappOptIn: boolean;
  smsProviderConfigured: boolean;
  whatsappProviderConfigured: boolean;
  emailNotificationsActive: boolean;
  updatedAt?: string;
}

export interface CustomerAccountDeletionRequest {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED";
  reason?: string;
  rejectionReason?: string;
  failureReason?: string;
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  completedAt?: string;
}

/** Where each area sends people who are not signed in. */
export const AREA_LOGIN = {
  customer: "/login",
  admin: "/admin/login",
  manager: "/manager/login",
} as const;

/**
 * In-memory authentication store ONLY.
 * Never persisted to localStorage or sessionStorage; real sessions rely on
 * backend-issued HttpOnly, Secure, SameSite cookies.
 */
const authStore = createStore<AuthState>({
  status: "unauthenticated",
  session: null,
});

let sessionHydrated = false;
let refreshInFlight: Promise<Session | null> | null = null;
let probeInFlight: Promise<Session | null> | null = null;

function isDevAuthBypassEnabled(): boolean {
  return import.meta.env.DEV && import.meta.env["VITE_ENABLE_DEV_AUTH_BYPASS"] === "true";
}

const DEV_ONLY_FALLBACK_SESSIONS: Record<AppArea, Session> = {
  customer: {
    id: "dev-customer",
    name: "Dev Customer",
    email: "",
    phone: "",
    emailVerified: true,
    phoneVerified: false,
    role: "customer",
    roleLabel: "Customer",
  },
  admin: {
    id: "dev-admin",
    name: "Dev Admin",
    email: "",
    phone: "",
    emailVerified: true,
    phoneVerified: false,
    role: "admin",
    roleLabel: "Owner Account",
  },
  manager: {
    id: "dev-manager",
    name: "Dev Manager",
    email: "",
    phone: "",
    emailVerified: true,
    phoneVerified: false,
    role: "manager",
    roleLabel: "Authorized Staff",
  },
};

function requireConfiguredApi(): void {
  if (!isApiConfigured()) {
    throw new ApiError(
      "Authentication requires the NestJS backend API (VITE_API_BASE_URL is not configured).",
      { status: 0, code: "API_NOT_CONFIGURED" },
    );
  }
}

setApiAuthHandlers({
  onUnauthorized: () => {
    sessionHydrated = true;
    authStore.set({ status: "unauthenticated", session: null });
    realtimeService.disconnect();
  },
  onForbidden: () => {
    authStore.set((prev) =>
      prev.session
        ? prev
        : {
            status: "forbidden",
            session: null,
            error: "Access denied for this role.",
          },
    );
  },
});

export const authService = {
  useAuthState: () => authStore.use((state) => state),
  subscribeAuthState: (listener: () => void) => authStore.subscribe(listener),
  getAuthState(): AuthState {
    return authStore.get();
  },
  hasHydrated(): boolean {
    return sessionHydrated;
  },
  getSession(area: AppArea): Session | null {
    const { status, session } = authStore.get();
    if (status === "authenticated" && session && session.role === area) {
      return session;
    }
    if (isDevAuthBypassEnabled()) {
      return DEV_ONLY_FALLBACK_SESSIONS[area];
    }
    return null;
  },
  getAreaAccessStatus(area: AppArea): AuthStatus {
    if (isDevAuthBypassEnabled()) return "authenticated";
    const { status, session } = authStore.get();
    if (status === "loading") return "loading";
    if (status === "forbidden") return "forbidden";
    if (status === "authenticated" && session) {
      return session.role === area ? "authenticated" : "forbidden";
    }
    return "unauthenticated";
  },
  canAccess(area: AppArea): boolean {
    return authService.getAreaAccessStatus(area) === "authenticated";
  },
  async probeSession(): Promise<Session | null> {
    if (!isApiConfigured()) {
      sessionHydrated = true;
      return authStore.get().session;
    }
    if (probeInFlight) return probeInFlight;
    if (refreshInFlight) return refreshInFlight;

    probeInFlight = (async () => {
      try {
        const res = await apiClient.get<{
          authenticated?: boolean;
          session?: Session | null;
          id?: string;
        }>("/auth/session");
        sessionHydrated = true;
        if (res && typeof res.authenticated === "boolean") {
          if (res.authenticated && res.session) {
            authStore.set({ status: "authenticated", session: res.session });
            realtimeService.refreshConnection();
            return res.session;
          }
          authStore.set({ status: "unauthenticated", session: null });
          return null;
        }
        if (res && typeof res.id === "string") {
          const directSession = res as unknown as Session;
          authStore.set({ status: "authenticated", session: directSession });
          return directSession;
        }
        authStore.set({ status: "unauthenticated", session: null });
        return null;
      } catch (err) {
        // Fallback when backend /auth/session isn't mounted (e.g. partial unit test mocks).
        if (err instanceof ApiError && err.status === 404) {
          return authService.refreshSession();
        }
        sessionHydrated = true;
        return authStore.get().session;
      } finally {
        probeInFlight = null;
      }
    })();

    return probeInFlight;
  },
  async refreshSession(): Promise<Session | null> {
    if (!isApiConfigured()) {
      sessionHydrated = true;
      authStore.set({ status: "unauthenticated", session: null });
      return null;
    }
    if (refreshInFlight) return refreshInFlight;

    refreshInFlight = (async () => {
      authStore.set((prev) => ({ ...prev, status: "loading" }));
      try {
        const session = await apiClient.get<Session>("/auth/me");
        sessionHydrated = true;
        authStore.set({ status: "authenticated", session });
        realtimeService.refreshConnection();
        return session;
      } catch (error) {
        if (error instanceof ApiError && error.isUnauthorized) {
          try {
            const refreshed = await apiClient.post<Session>("/auth/refresh");
            sessionHydrated = true;
            authStore.set({ status: "authenticated", session: refreshed });
            realtimeService.refreshConnection();
            return refreshed;
          } catch (refreshError) {
            sessionHydrated = true;
            if (refreshError instanceof ApiError && refreshError.isForbidden) {
              authStore.set({
                status: "forbidden",
                session: null,
                error: refreshError.message,
              });
              return null;
            }
            authStore.set({ status: "unauthenticated", session: null });
            return null;
          }
        }
        sessionHydrated = true;
        if (error instanceof ApiError && error.isForbidden) {
          authStore.set({
            status: "forbidden",
            session: null,
            error: error.message,
          });
          return null;
        }
        authStore.set({ status: "unauthenticated", session: null });
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();

    return refreshInFlight;
  },
  async registerCustomer(payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    confirmPassword: string;
  }): Promise<{ message: string; email: string }> {
    requireConfiguredApi();
    return apiClient.post<{ message: string; email: string }>("/auth/customer/register", payload);
  },
  async requestCustomerEmailOtp(email: string): Promise<void> {
    requireConfiguredApi();
    await apiClient.post("/auth/customer/otp/request", { email });
  },
  async verifyCustomerEmailOtp(email: string, code: string): Promise<Session> {
    requireConfiguredApi();
    const session = await apiClient.post<Session>("/auth/customer/otp/verify", {
      email,
      code,
    });
    authStore.set({ status: "authenticated", session });
    return session;
  },
  async loginCustomer(email: string, password: string): Promise<Session> {
    requireConfiguredApi();
    const session = await apiClient.post<Session>("/auth/customer/login", {
      email,
      password,
    });
    authStore.set({ status: "authenticated", session });
    return session;
  },
  async requestPasswordReset(
    email: string,
  ): Promise<{ message?: string; cooldownSeconds?: number }> {
    requireConfiguredApi();
    return apiClient.post<{ message?: string; cooldownSeconds?: number }>(
      "/auth/customer/password/forgot",
      { email },
    );
  },
  async resetPassword(payload: {
    email: string;
    code: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<void> {
    requireConfiguredApi();
    await apiClient.post("/auth/customer/password/reset", payload);
  },
  async updateProfile(payload: { name: string }): Promise<Session> {
    requireConfiguredApi();
    const session = await apiClient.patch<Session>("/auth/me", payload);
    authStore.set({ status: "authenticated", session });
    return session;
  },
  async loginAdmin(email: string, password: string, totpCode?: string): Promise<Session> {
    requireConfiguredApi();
    const session = await apiClient.post<Session>("/auth/admin/login", {
      email,
      password,
      ...(totpCode ? { totpCode } : {}),
    });
    authStore.set({ status: "authenticated", session });
    return session;
  },
  async loginManager(email: string, password: string): Promise<Session> {
    requireConfiguredApi();
    const session = await apiClient.post<Session>("/auth/manager/login", {
      email,
      password,
    });
    authStore.set({ status: "authenticated", session });
    return session;
  },
  async changeStaffPassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<{ message: string }> {
    requireConfiguredApi();
    const res = await apiClient.post<{ message: string }>("/auth/staff/password/change", payload);
    authService.clearLocalSession();
    return res;
  },
  async listSavedAddresses(): Promise<PersistedCustomerAddress[]> {
    requireConfiguredApi();
    return apiClient.get<PersistedCustomerAddress[]>("/auth/me/addresses");
  },
  async createSavedAddress(payload: {
    label: string;
    address: string;
    landmark?: string;
    contact?: string;
    latitude?: number;
    longitude?: number;
    formattedAddress?: string;
    mapPinLabel?: string;
    deliveryInstructions?: string;
    isDefault?: boolean;
  }): Promise<PersistedCustomerAddress[]> {
    requireConfiguredApi();
    return apiClient.post<PersistedCustomerAddress[]>("/auth/me/addresses", payload);
  },
  async updateSavedAddress(
    addressId: string,
    payload: {
      label?: string;
      address?: string;
      landmark?: string;
      contact?: string;
      latitude?: number;
      longitude?: number;
      formattedAddress?: string;
      mapPinLabel?: string;
      deliveryInstructions?: string;
      isDefault?: boolean;
    },
  ): Promise<PersistedCustomerAddress[]> {
    requireConfiguredApi();
    return apiClient.patch<PersistedCustomerAddress[]>(
      `/auth/me/addresses/${encodeURIComponent(addressId)}`,
      payload,
    );
  },
  async deleteSavedAddress(addressId: string): Promise<PersistedCustomerAddress[]> {
    requireConfiguredApi();
    return apiClient.delete<PersistedCustomerAddress[]>(
      `/auth/me/addresses/${encodeURIComponent(addressId)}`,
    );
  },
  async getNotificationPreferences(): Promise<CustomerNotificationPreferences> {
    requireConfiguredApi();
    return apiClient.get<CustomerNotificationPreferences>("/auth/me/notification-preferences");
  },
  async updateNotificationPreferences(payload: {
    smsOptIn?: boolean;
    whatsappOptIn?: boolean;
  }): Promise<CustomerNotificationPreferences> {
    requireConfiguredApi();
    return apiClient.patch<CustomerNotificationPreferences>(
      "/auth/me/notification-preferences",
      payload,
    );
  },
  clearLocalSession(): void {
    sessionHydrated = false;
    refreshInFlight = null;
    probeInFlight = null;
    authStore.set({ status: "unauthenticated", session: null });
    storefrontAccountService.clearSessionData();
    realtimeService.disconnect();
  },
  async logout(): Promise<void> {
    authService.clearLocalSession();
    if (isApiConfigured()) {
      try {
        await apiClient.post("/auth/logout");
      } catch {
        // Local session state is already cleared; ignore transport errors on logout.
      }
    }
  },
  async getAccountDeletionRequest(): Promise<CustomerAccountDeletionRequest | null> {
    if (!isApiConfigured()) return null;
    const res = await apiClient.get<{ request: CustomerAccountDeletionRequest | null }>(
      "/auth/account/delete-request",
    );
    return res.request ?? null;
  },
  async requestAccountDeletion(
    confirmationText: string,
    reason?: string,
  ): Promise<{ message: string; request: CustomerAccountDeletionRequest }> {
    if (confirmationText.trim() !== "DELETE") {
      throw new Error('Type "DELETE" to confirm account deletion.');
    }
    if (!isApiConfigured()) {
      throw new Error(
        "Account deletion requires the NestJS backend API (VITE_API_BASE_URL is not configured). Your account has NOT been deleted.",
      );
    }
    return apiClient.post<{ message: string; request: CustomerAccountDeletionRequest }>(
      "/auth/account/delete-request",
      reason?.trim() ? { reason: reason.trim() } : {},
    );
  },
};
