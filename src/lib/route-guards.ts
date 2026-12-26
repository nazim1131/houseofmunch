import { redirect } from "@tanstack/react-router";
import { isApiConfigured } from "@/services/api";
import { AREA_LOGIN, authService, type AppArea, type AuthStatus } from "@/services/auth-service";

export class AuthorizationError extends Error {
  readonly statusCode = 403;

  constructor(
    message = "You do not have permission to access this area.",
    readonly area?: AppArea,
  ) {
    super(message);
    this.name = "AuthorizationError";
  }
}

export function sanitizeInternalRedirect(candidate: unknown, area: AppArea): string | undefined {
  if (typeof candidate !== "string") return undefined;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return undefined;
  if (area === "admin" && !trimmed.startsWith("/admin")) return undefined;
  if (area === "manager" && !trimmed.startsWith("/manager")) return undefined;
  if (area === "customer" && (trimmed.startsWith("/admin") || trimmed.startsWith("/manager"))) {
    return undefined;
  }
  if (trimmed === AREA_LOGIN[area]) return undefined;
  return trimmed;
}

/**
 * Frontend route guard used in `beforeLoad`.
 * Note: Client/SSR route guards improve UX only; authoritative authorization
 * MUST be enforced on every NestJS backend endpoint.
 */
export function requireArea(
  area: AppArea,
  pathname?: string,
  getAccessStatus: (area: AppArea) => AuthStatus = authService.getAreaAccessStatus,
): void {
  if (pathname !== undefined && pathname.replace(/\/+$/, "") === AREA_LOGIN[area]) {
    return;
  }

  const access = getAccessStatus(area);
  if (access === "authenticated") return;
  if (access === "forbidden") {
    throw new AuthorizationError(
      `Your current role is not authorized to access the ${area} area.`,
      area,
    );
  }
  const safeRedirect = sanitizeInternalRedirect(pathname, area);
  throw redirect(
    safeRedirect
      ? { to: AREA_LOGIN[area], search: { redirect: safeRedirect } }
      : { to: AREA_LOGIN[area] },
  );
}

/**
 * Hydrates in-memory session via GET /auth/me (and /auth/refresh) on browser reload
 * when the backend API is configured, preventing false redirects back to login.
 */
export async function ensureAreaSession(area: AppArea, pathname?: string): Promise<void> {
  if (pathname !== undefined && pathname.replace(/\/+$/, "") === AREA_LOGIN[area]) {
    return;
  }

  if (!isApiConfigured()) {
    requireArea(area, pathname);
    return;
  }

  if (typeof window === "undefined") {
    return;
  }

  if (!authService.hasHydrated()) {
    await authService.probeSession();
  }

  requireArea(area, pathname);
}
