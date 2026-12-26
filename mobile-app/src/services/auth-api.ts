import { create, isAxiosError } from "axios";
import { env } from "@/config/env";
import type { ApiErrorPayload, OwnerSessionView } from "@/types/api";
import { ApiError } from "@/services/api-client";

export interface MobileAuthResponse {
  session: OwnerSessionView;
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}

/**
 * Dedicated Axios instance WITHOUT the 401-refresh interceptor so login, refresh,
 * and logout calls can never trigger infinite refresh recursion.
 */
const authHttp = create({
  baseURL: env.apiBaseUrl,
  timeout: env.apiTimeoutMs,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },
});

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (isAxiosError<ApiErrorPayload>(error)) {
    const data = error.response?.data;
    let message = error.response
      ? `Request failed with status ${error.response.status}.`
      : "Unable to reach the House of Munch server. Check your connection.";
    if (error.code === "ECONNABORTED") {
      message = "The request timed out. Please try again.";
    } else if (data && typeof data === "object") {
      if (typeof data.message === "string" && data.message.trim().length > 0) {
        message = data.message;
      } else if (Array.isArray(data.message) && typeof data.message[0] === "string") {
        message = data.message[0];
      } else if (typeof data.error === "string" && data.error.trim().length > 0) {
        message = data.error;
      }
    }
    return new ApiError(message, {
      status: error.response?.status ?? 0,
      isNetworkError: !error.response,
    });
  }
  return new ApiError(error instanceof Error ? error.message : "Authentication request failed.");
}

export const authApi = {
  async loginOwnerMobile(email: string, password: string): Promise<MobileAuthResponse> {
    try {
      const res = await authHttp.post<MobileAuthResponse>("/auth/admin/mobile/login", {
        email: email.trim().toLowerCase(),
        password,
      });
      return res.data;
    } catch (error) {
      throw toApiError(error);
    }
  },

  async refreshMobile(refreshToken: string): Promise<MobileAuthResponse> {
    try {
      const res = await authHttp.post<MobileAuthResponse>("/auth/mobile/refresh", {
        refreshToken,
      });
      return res.data;
    } catch (error) {
      throw toApiError(error);
    }
  },

  async logoutMobile(refreshToken?: string | null, accessToken?: string | null): Promise<void> {
    try {
      await authHttp.post(
        "/auth/mobile/logout",
        refreshToken ? { refreshToken } : {},
        accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined,
      );
    } catch {
      // Logout continues clearing local SecureStore even when offline.
    }
  },

  async getMe(accessToken: string): Promise<OwnerSessionView> {
    try {
      const res = await authHttp.get<OwnerSessionView>("/auth/me", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      return res.data;
    } catch (error) {
      throw toApiError(error);
    }
  },
};
