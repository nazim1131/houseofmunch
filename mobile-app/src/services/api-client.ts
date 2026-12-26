import { create, isAxiosError, type AxiosError, type InternalAxiosRequestConfig } from "axios";
import { env } from "@/config/env";
import type { ApiErrorPayload, OwnerSessionView } from "@/types/api";
import { secureStorage } from "@/services/secure-storage";

export class ApiError extends Error {
  readonly status: number;
  readonly isUnauthorized: boolean;
  readonly isForbidden: boolean;
  readonly isNetworkError: boolean;

  constructor(
    message: string,
    options: { status?: number; isNetworkError?: boolean } = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = options.status ?? 0;
    this.isUnauthorized = this.status === 401;
    this.isForbidden = this.status === 403;
    this.isNetworkError = Boolean(options.isNetworkError);
  }
}

export interface TokenRefreshHandlers {
  refresh: (refreshToken: string) => Promise<{
    accessToken: string;
    refreshToken: string;
    session: OwnerSessionView;
  }>;
  onTokensRotated?: (accessToken: string, session: OwnerSessionView) => void;
  onSessionExpired?: () => Promise<void> | void;
}

type RetryableRequestConfig = InternalAxiosRequestConfig & {
  _retried?: boolean;
};

let refreshHandlers: TokenRefreshHandlers | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function configureApiAuthHandlers(handlers: TokenRefreshHandlers | null): void {
  refreshHandlers = handlers;
}

export function resetRefreshStateForTests(): void {
  refreshInFlight = null;
}

function extractApiErrorMessage(error: AxiosError<ApiErrorPayload>): string {
  const data = error.response?.data;
  if (data && typeof data === "object") {
    if (typeof data.message === "string" && data.message.trim().length > 0) {
      return data.message;
    }
    if (Array.isArray(data.message) && typeof data.message[0] === "string") {
      return data.message[0];
    }
    if (typeof data.error === "string" && data.error.trim().length > 0) {
      return data.error;
    }
  }
  if (error.code === "ECONNABORTED") {
    return "The request timed out. Please check your connection and try again.";
  }
  if (!error.response) {
    return "Unable to reach the House of Munch server. Check your network and API URL.";
  }
  return `Request failed with status ${error.response.status}.`;
}

/**
 * Single-flight refresh mutex: simultaneous 401 responses share one refresh call
 * so the same refresh token is never rotated concurrently (which triggers reuse detection).
 */
export async function performSingleFlightRefresh(): Promise<{
  accessToken: string | null;
  shouldExpireSession: boolean;
}> {
  if (!refreshHandlers) {
    return { accessToken: null, shouldExpireSession: false };
  }

  if (refreshInFlight) {
    const token = await refreshInFlight;
    return { accessToken: token, shouldExpireSession: false };
  }

  let shouldExpire = false;
  refreshInFlight = (async () => {
    const storedRefresh = await secureStorage.getRefreshToken();
    if (!storedRefresh) {
      shouldExpire = true;
      return null;
    }
    try {
      const rotated = await refreshHandlers!.refresh(storedRefresh);
      await secureStorage.saveSessionTokens(rotated.accessToken, rotated.refreshToken);
      refreshHandlers?.onTokensRotated?.(rotated.accessToken, rotated.session);
      return rotated.accessToken;
    } catch (err) {
      // Only expire the session when the refresh endpoint itself rejects the token (401)
      // or denies Owner eligibility (403). Ordinary network/5xx errors must preserve the session.
      if (err instanceof ApiError && (err.isUnauthorized || err.isForbidden)) {
        shouldExpire = true;
      }
      return null;
    }
  })();

  try {
    const nextToken = await refreshInFlight;
    if (!nextToken && shouldExpire) {
      await refreshHandlers.onSessionExpired?.();
    }
    return { accessToken: nextToken, shouldExpireSession: shouldExpire };
  } finally {
    refreshInFlight = null;
  }
}

export const apiClient = create({
  baseURL: env.apiBaseUrl,
  timeout: env.apiTimeoutMs,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const accessToken = await secureStorage.getAccessToken();
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (isAxiosError<ApiErrorPayload>(error)) {
      const status = error.response?.status ?? 0;
      const originalConfig = error.config as RetryableRequestConfig | undefined;

      if (status === 401 && originalConfig && !originalConfig._retried && refreshHandlers) {
        originalConfig._retried = true;
        const { accessToken } = await performSingleFlightRefresh();
        if (accessToken) {
          originalConfig.headers.Authorization = `Bearer ${accessToken}`;
          return apiClient.request(originalConfig);
        }
      }

      return Promise.reject(
        new ApiError(extractApiErrorMessage(error), {
          status,
          isNetworkError: !error.response,
        }),
      );
    }

    return Promise.reject(
      new ApiError(error instanceof Error ? error.message : "An unexpected error occurred."),
    );
  },
);
