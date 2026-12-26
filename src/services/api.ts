/**
 * Centralized typed HTTP client for the NestJS backend.
 *
 * Security & reliability invariants:
 * - Uses `VITE_API_BASE_URL` only (no hardcoded dev/prod URLs, no fallback to fake success).
 * - Sends `credentials: "include"` for HttpOnly cookie-based sessions.
 * - Enforces request timeouts via `AbortController`.
 * - Performs ZERO automatic retries (prevents duplicate payment/order mutations).
 * - Never logs request bodies, tokens, OTPs, or payment payloads.
 */

export type ApiErrorCode =
  | "API_NOT_CONFIGURED"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "INVALID_RESPONSE"
  | "HTTP_ERROR";

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details?: unknown;

  constructor(message: string, options: { status: number; code: ApiErrorCode; details?: unknown }) {
    super(message);
    this.name = "ApiError";
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
  }

  get isConfigError(): boolean {
    return this.code === "API_NOT_CONFIGURED";
  }

  get isUnauthorized(): boolean {
    return this.status === 401 || this.code === "UNAUTHORIZED";
  }

  get isForbidden(): boolean {
    return this.status === 403 || this.code === "FORBIDDEN";
  }

  get isTimeout(): boolean {
    return this.code === "TIMEOUT";
  }
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  /** Milliseconds before aborting via AbortController (default: 15000). */
  timeoutMs?: number;
  /** Optional Idempotency-Key header for order/payment creation requests. */
  idempotencyKey?: string;
  /** Optional Fetch cache mode (e.g. "no-store" for live store settings). */
  cache?: RequestCache;
  signal?: AbortSignal;
}

interface AuthResponseHandlers {
  onUnauthorized?: () => void;
  onForbidden?: () => void;
}

let authHandlers: AuthResponseHandlers = {};

export function setApiAuthHandlers(handlers: AuthResponseHandlers): void {
  authHandlers = handlers;
}

const DEFAULT_TIMEOUT_MS = 15_000;

export function getApiBaseUrl(): string | null {
  const raw = import.meta.env?.["VITE_API_BASE_URL"];
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/\/+$/, "");
  return trimmed.length > 0 ? trimmed : null;
}

export function isApiConfigured(): boolean {
  return getApiBaseUrl() !== null;
}

export function shouldUseBackendApi(): boolean {
  return isApiConfigured() || Boolean(import.meta.env?.PROD);
}

export function getSocketServerOrigin(): string | null {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) return null;
  try {
    return new URL(baseUrl).origin;
  } catch {
    return baseUrl.replace(/\/api(\/v\d+)?$/i, "");
  }
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function resolveUrl(baseUrl: string, path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}`;
}

function parseSafeJson(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function defaultHttpMessage(status: number): string {
  switch (status) {
    case 404:
      return "The requested record was not found.";
    case 409:
      return "This action conflicts with the current state.";
    case 422:
      return "Submitted data could not be processed. Please review and try again.";
    case 429:
      return "Too many requests. Please wait a moment and try again.";
    default:
      return status >= 500
        ? "A server error occurred. Please try again shortly."
        : `Request failed with status ${status}.`;
  }
}

function extractErrorMessage(payload: unknown, status: number): string {
  if (payload && typeof payload === "object") {
    const record = payload as { message?: unknown; error?: unknown };
    if (typeof record.message === "string" && record.message.trim().length > 0) {
      return record.message;
    }
    if (Array.isArray(record.message) && typeof record.message[0] === "string") {
      return record.message[0];
    }
    if (typeof record.error === "string" && record.error.trim().length > 0) {
      return record.error;
    }
  }
  return defaultHttpMessage(status);
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiError("Backend API is not configured (VITE_API_BASE_URL is missing).", {
      status: 0,
      code: "API_NOT_CONFIGURED",
    });
  }

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const forwardAbort = () => controller.abort();
  options.signal?.addEventListener("abort", forwardAbort, { once: true });

  const isMultipart = typeof FormData !== "undefined" && options.body instanceof FormData;
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.body !== undefined && !isMultipart ? { "Content-Type": "application/json" } : {}),
    ...(options.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}),
    ...options.headers,
  };

  try {
    const body =
      options.body === undefined
        ? undefined
        : isMultipart
          ? (options.body as FormData)
          : JSON.stringify(options.body);

    const response = await fetch(resolveUrl(baseUrl, path), {
      method: options.method ?? "GET",
      credentials: "include",
      headers,
      ...(options.cache ? { cache: options.cache } : {}),
      ...(body !== undefined ? { body } : {}),
      signal: controller.signal,
    });

    const rawText = await response.text();
    const payload = parseSafeJson(rawText);

    if (response.status === 401) {
      authHandlers.onUnauthorized?.();
      throw new ApiError(
        extractErrorMessage(payload, 401) || "Authentication required. Please sign in.",
        {
          status: 401,
          code: "UNAUTHORIZED",
        },
      );
    }

    if (response.status === 403) {
      authHandlers.onForbidden?.();
      throw new ApiError(
        extractErrorMessage(payload, 403) || "You do not have permission to perform this action.",
        { status: 403, code: "FORBIDDEN" },
      );
    }

    if (!response.ok) {
      throw new ApiError(extractErrorMessage(payload, response.status), {
        status: response.status,
        code: "HTTP_ERROR",
        details: payload,
      });
    }

    if (rawText.length > 0 && payload === null) {
      throw new ApiError("Server returned an unexpected response format.", {
        status: response.status,
        code: "INVALID_RESPONSE",
      });
    }

    return payload as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (timedOut) {
      throw new ApiError("The request timed out. Please try again.", {
        status: 0,
        code: "TIMEOUT",
      });
    }
    throw new ApiError("Unable to reach the server. Please check your connection and try again.", {
      status: 0,
      code: "NETWORK_ERROR",
    });
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", forwardAbort);
  }
}

async function apiTextRequest(
  path: string,
  options: Omit<ApiRequestOptions, "method" | "body"> = {},
): Promise<{ text: string; filename: string | null }> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiError(
      "API base URL is not configured. Set VITE_API_BASE_URL to connect to the NestJS backend.",
      { status: 0, code: "API_NOT_CONFIGURED" },
    );
  }

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let timedOut = false;

  const forwardAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener("abort", forwardAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(resolveUrl(baseUrl, path), {
      method: "GET",
      credentials: "include",
      headers: { ...options.headers },
      signal: controller.signal,
    });

    const text = await response.text();
    if (response.status === 401) {
      authHandlers.onUnauthorized?.();
      throw new ApiError("Authentication required. Please sign in.", {
        status: 401,
        code: "UNAUTHORIZED",
      });
    }
    if (response.status === 403) {
      authHandlers.onForbidden?.();
      throw new ApiError("You do not have permission to perform this action.", {
        status: 403,
        code: "FORBIDDEN",
      });
    }
    if (!response.ok) {
      throw new ApiError(extractErrorMessage(parseSafeJson(text), response.status), {
        status: response.status,
        code: "HTTP_ERROR",
      });
    }

    const disposition = response.headers.get("content-disposition") ?? "";
    const match = /filename="([^"]+)"/i.exec(disposition);
    return { text, filename: match?.[1] ?? null };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (timedOut) {
      throw new ApiError("The request timed out. Please try again.", {
        status: 0,
        code: "TIMEOUT",
      });
    }
    throw new ApiError("Unable to reach the server. Please check your connection and try again.", {
      status: 0,
      code: "NETWORK_ERROR",
    });
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", forwardAbort);
  }
}

export const apiClient = {
  get: <T>(path: string, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "GET" }),
  getText: (path: string, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiTextRequest(path, options),
  post: <T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "POST", body }),
  put: <T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "PUT", body }),
  patch: <T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "PATCH", body }),
  upload: <T>(
    path: string,
    formData: FormData,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ) => apiRequest<T>(path, { ...options, method: "POST", body: formData }),
  delete: <T>(path: string, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "DELETE" }),
};

/**
 * Isolated non-production test transport ONLY when VITE_API_BASE_URL is omitted in local tests.
 */
export function mockResponse<T>(data: T, delayMs = 50): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(structuredClone(data)), delayMs));
}
