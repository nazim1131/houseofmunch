import type { NextFunction, Request, Response } from "express";

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const CSRF_EXEMPT_PATHS = new Set(["/api/v1/payments/razorpay/webhook"]);
const ACCESS_COOKIE_NAME = "hom_access";
const REFRESH_COOKIE_NAME = "hom_refresh";

function normalizeOriginHeader(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed || trimmed.toLowerCase() === "null") {
    return null;
  }
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

function extractRequestOrigin(req: Request): string | null {
  const originHeader = typeof req.headers.origin === "string" ? req.headers.origin : undefined;
  if (originHeader !== undefined) {
    return normalizeOriginHeader(originHeader);
  }
  const refererHeader = typeof req.headers.referer === "string" ? req.headers.referer : undefined;
  if (refererHeader !== undefined) {
    return normalizeOriginHeader(refererHeader);
  }
  return null;
}

/**
 * Enforces strict Origin/Referer validation for cookie-authenticated mutations
 * (POST, PUT, PATCH, DELETE), protecting against cross-site request forgery
 * even when COOKIE_SAME_SITE=none is enabled across subdomains/origins.
 *
 * Mobile/API requests using Authorization: Bearer without auth cookies and
 * HMAC-signed Razorpay webhooks are unaffected.
 */
export function createCsrfOriginMiddleware(allowedOrigins: string[]) {
  const allowedSet = new Set(
    allowedOrigins
      .map((origin) => normalizeOriginHeader(origin))
      .filter((origin): origin is string => origin !== null),
  );

  return (req: Request, res: Response, next: NextFunction): void => {
    const method = (req.method ?? "GET").toUpperCase();
    if (!MUTATION_METHODS.has(method)) {
      next();
      return;
    }

    const requestPath = (req.originalUrl ?? req.url ?? "").split("?")[0] ?? "";
    if (CSRF_EXEMPT_PATHS.has(requestPath)) {
      next();
      return;
    }

    const cookies = (req.cookies ?? {}) as Record<string, unknown>;
    const hasAuthCookie = Boolean(cookies[ACCESS_COOKIE_NAME] || cookies[REFRESH_COOKIE_NAME]);
    if (!hasAuthCookie) {
      next();
      return;
    }

    const requestOrigin = extractRequestOrigin(req);
    if (!requestOrigin) {
      res.status(403).json({
        statusCode: 403,
        error: "Forbidden",
        message: "Missing or invalid request origin for cookie-authenticated mutation.",
      });
      return;
    }

    if (!allowedSet.has(requestOrigin)) {
      res.status(403).json({
        statusCode: 403,
        error: "Forbidden",
        message: "Untrusted request origin.",
      });
      return;
    }

    next();
  };
}
