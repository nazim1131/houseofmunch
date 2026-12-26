/**
 * Centralized public runtime configuration for the Owner Android App.
 * Reads ONLY `EXPO_PUBLIC_*` variables — never store backend secrets here.
 */

export type AppEnvironment = "development" | "staging" | "production";

export interface RawMobileEnv {
  EXPO_PUBLIC_API_BASE_URL?: string;
  EXPO_PUBLIC_SOCKET_URL?: string;
  EXPO_PUBLIC_APP_ENV?: string;
  EXPO_PUBLIC_API_TIMEOUT_MS?: string;
}

const DEFAULT_DEV_API_BASE_URL = "http://10.0.2.2:3000/api/v1";

function normalizeUrl(raw: string | undefined, fallback: string): string {
  const trimmed = raw?.trim().replace(/\/+$/, "") ?? "";
  return trimmed.length > 0 ? trimmed : fallback;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : fallback;
}

function parseAppEnv(raw: string | undefined): AppEnvironment {
  if (raw === "production" || raw === "staging") return raw;
  return "development";
}

function deriveSocketOrigin(apiBaseUrl: string): string {
  try {
    return new URL(apiBaseUrl).origin;
  } catch {
    return apiBaseUrl.replace(/\/api(\/v\d+)?$/i, "");
  }
}

function isDisallowedProductionHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "10.0.2.2" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "[::1]" ||
    host.endsWith(".local")
  ) {
    return true;
  }
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  const match172 = /^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(host);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function assertProductionHttpsUrl(label: string, rawUrl: string, allowWss = false): void {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid production mobile configuration: ${label} is not a valid URL.`);
  }
  const allowedProtocols = allowWss ? ["https:", "wss:"] : ["https:"];
  if (!allowedProtocols.includes(parsed.protocol)) {
    throw new Error(
      `Invalid production mobile configuration: ${label} must use HTTPS (received ${parsed.protocol}).`,
    );
  }
  if (isDisallowedProductionHost(parsed.hostname)) {
    throw new Error(
      `Invalid production mobile configuration: ${label} cannot target localhost, emulator, or private LAN hosts.`,
    );
  }
}

export function resolveMobileEnv(rawEnv: RawMobileEnv) {
  const appEnv = parseAppEnv(rawEnv.EXPO_PUBLIC_APP_ENV);
  const rawApiBase = rawEnv.EXPO_PUBLIC_API_BASE_URL?.trim().replace(/\/+$/, "") ?? "";

  if (appEnv === "production") {
    if (!rawApiBase) {
      throw new Error(
        "Invalid production mobile configuration: EXPO_PUBLIC_API_BASE_URL is required in production.",
      );
    }
    assertProductionHttpsUrl("EXPO_PUBLIC_API_BASE_URL", rawApiBase, false);

    const rawSocket = rawEnv.EXPO_PUBLIC_SOCKET_URL?.trim().replace(/\/+$/, "") ?? "";
    const socketUrl = rawSocket || deriveSocketOrigin(rawApiBase);
    assertProductionHttpsUrl("EXPO_PUBLIC_SOCKET_URL", socketUrl, true);

    return {
      apiBaseUrl: rawApiBase,
      socketUrl,
      socketNamespace: "/realtime",
      appEnv,
      apiTimeoutMs: parsePositiveInt(rawEnv.EXPO_PUBLIC_API_TIMEOUT_MS, 15_000),
      isConfigured: true,
    } as const;
  }

  const apiBaseUrl = normalizeUrl(rawEnv.EXPO_PUBLIC_API_BASE_URL, DEFAULT_DEV_API_BASE_URL);
  const socketUrl = normalizeUrl(
    rawEnv.EXPO_PUBLIC_SOCKET_URL,
    deriveSocketOrigin(apiBaseUrl),
  );

  return {
    apiBaseUrl,
    socketUrl,
    socketNamespace: "/realtime",
    appEnv,
    apiTimeoutMs: parsePositiveInt(rawEnv.EXPO_PUBLIC_API_TIMEOUT_MS, 15_000),
    isConfigured: rawApiBase.length > 0,
  } as const;
}

export const env = resolveMobileEnv({
  EXPO_PUBLIC_API_BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL,
  EXPO_PUBLIC_SOCKET_URL: process.env.EXPO_PUBLIC_SOCKET_URL,
  EXPO_PUBLIC_APP_ENV: process.env.EXPO_PUBLIC_APP_ENV,
  EXPO_PUBLIC_API_TIMEOUT_MS: process.env.EXPO_PUBLIC_API_TIMEOUT_MS,
});
