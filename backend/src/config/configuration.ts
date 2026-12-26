import { CookieSameSite, LogLevel, NodeEnvironment } from "./env.validation";

export const PRODUCTION_ALLOWED_ORIGINS = [
  "https://houseofmunch.in",
  "https://order.houseofmunch.in",
  "https://admin.houseofmunch.in",
] as const;

export const DEFAULT_DEV_ORIGIN = "http://localhost:5173";

function normalizeOrigin(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

export function resolveAllowedOrigins(
  env: NodeJS.ProcessEnv = process.env,
  nodeEnv: NodeEnvironment = (env.NODE_ENV as NodeEnvironment) || NodeEnvironment.Development,
): string[] {
  const candidates = [
    normalizeOrigin(env.FRONTEND_URL),
    normalizeOrigin(env.CUSTOMER_APP_URL),
    normalizeOrigin(env.ADMIN_APP_URL),
  ].filter((origin): origin is string => origin !== null);

  if (nodeEnv === NodeEnvironment.Production) {
    return Array.from(new Set([...PRODUCTION_ALLOWED_ORIGINS, ...candidates]));
  }

  return candidates.length > 0 ? Array.from(new Set(candidates)) : [DEFAULT_DEV_ORIGIN];
}

export function parseDurationMs(raw: string, fallbackMs: number): number {
  const match = /^(\d+)([smhd])?$/i.exec(raw.trim());
  if (!match) return fallbackMs;
  const amount = Number(match[1]);
  const unit = (match[2] ?? "s").toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };
  return amount * (multipliers[unit] ?? 1000);
}

export interface AppConfig {
  nodeEnv: NodeEnvironment;
  port: number;
  trustProxyHops: number;
  logLevel: LogLevel;
  swaggerEnabled: boolean;
  cors: {
    allowedOrigins: string[];
  };
  database: {
    uri: string;
    configured: boolean;
  };
  auth: {
    jwtAccessSecret: string;
    jwtRefreshSecret: string;
    jwtAccessTtl: string;
    jwtRefreshTtl: string;
    jwtAccessTtlMs: number;
    jwtRefreshTtlMs: number;
    otpExpirySeconds: number;
    otpResendCooldownSeconds: number;
    otpMaxAttempts: number;
  };
  sms: {
    provider: string;
    apiKey: string;
    senderId: string;
  };
  whatsapp: {
    provider: string;
    apiKey: string;
    phoneNumberId: string;
  };
  cloudinary: {
    cloudName: string;
    apiKey: string;
    apiSecret: string;
    uploadFolder: string;
  };
  email: {
    brevoApiKey: string;
    brevoSenderEmail: string;
    brevoSenderName: string;
  };
  cookie: {
    domain: string | undefined;
    secure: boolean;
    sameSite: CookieSameSite;
  };
  pricing: {
    taxRatePercent: number | null;
    taxRateBps: number | null;
    taxLabel: string;
    taxShortLabel: string;
  };
  razorpay: {
    keyId: string;
    keySecret: string;
    webhookSecret: string;
  };
}

export function configuration(): AppConfig {
  const nodeEnv = (process.env.NODE_ENV as NodeEnvironment) || NodeEnvironment.Development;
  const isProd = nodeEnv === NodeEnvironment.Production;
  const mongoUri = process.env.MONGODB_URI?.trim() ?? "";
  const jwtAccessTtl = process.env.JWT_ACCESS_TTL?.trim() || "15m";
  const jwtRefreshTtl = process.env.JWT_REFRESH_TTL?.trim() || "7d";
  const rawDomain = process.env.COOKIE_DOMAIN?.trim();
  const rawSecure = process.env.COOKIE_SECURE?.trim();
  const rawSameSite = process.env.COOKIE_SAME_SITE?.trim() as CookieSameSite | undefined;

  const rawTrustProxy = Number(process.env.TRUST_PROXY_HOPS ?? 1);
  const trustProxyHops =
    Number.isInteger(rawTrustProxy) && rawTrustProxy >= 0 && rawTrustProxy <= 10
      ? rawTrustProxy
      : 1;

  return {
    nodeEnv,
    port: Number(process.env.PORT) || 3000,
    trustProxyHops,
    logLevel: (process.env.LOG_LEVEL as LogLevel) || (isProd ? LogLevel.Log : LogLevel.Debug),
    swaggerEnabled: !isProd || process.env.ENABLE_SWAGGER === "true",
    cors: {
      allowedOrigins: resolveAllowedOrigins(process.env, nodeEnv),
    },
    database: {
      uri: mongoUri,
      configured: mongoUri.length > 0,
    },
    auth: {
      jwtAccessSecret: process.env.JWT_ACCESS_SECRET?.trim() ?? "",
      jwtRefreshSecret: process.env.JWT_REFRESH_SECRET?.trim() ?? "",
      jwtAccessTtl,
      jwtRefreshTtl,
      jwtAccessTtlMs: parseDurationMs(jwtAccessTtl, 15 * 60_000),
      jwtRefreshTtlMs: parseDurationMs(jwtRefreshTtl, 7 * 86_400_000),
      otpExpirySeconds: Number(process.env.OTP_EXPIRY_SECONDS) || 300,
      otpResendCooldownSeconds: Number(process.env.OTP_RESEND_COOLDOWN_SECONDS) || 60,
      otpMaxAttempts: Number(process.env.OTP_MAX_ATTEMPTS) || 5,
    },
    sms: {
      provider: process.env.SMS_PROVIDER?.trim() ?? "",
      apiKey: process.env.SMS_API_KEY?.trim() ?? "",
      senderId: process.env.SMS_SENDER_ID?.trim() ?? "",
    },
    whatsapp: {
      provider: process.env.WHATSAPP_PROVIDER?.trim() ?? "",
      apiKey: process.env.WHATSAPP_API_KEY?.trim() ?? "",
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ?? "",
    },
    cloudinary: {
      cloudName: process.env.CLOUDINARY_CLOUD_NAME?.trim() ?? "",
      apiKey: process.env.CLOUDINARY_API_KEY?.trim() ?? "",
      apiSecret: process.env.CLOUDINARY_API_SECRET?.trim() ?? "",
      uploadFolder: process.env.CLOUDINARY_UPLOAD_FOLDER?.trim() || "house-of-munch/products",
    },
    email: {
      brevoApiKey: process.env.BREVO_API_KEY?.trim() ?? "",
      brevoSenderEmail: process.env.BREVO_SENDER_EMAIL?.trim() ?? "",
      brevoSenderName: process.env.BREVO_SENDER_NAME?.trim() || "House Of Munch",
    },
    cookie: {
      domain: rawDomain || (isProd ? ".houseofmunch.in" : undefined),
      secure: rawSecure ? rawSecure === "true" : isProd,
      sameSite: rawSameSite || "lax",
    },
    pricing: (() => {
      const rawTax = process.env.TAX_RATE_PERCENT?.trim() ?? "";
      const parsedTax = rawTax.length > 0 ? Number(rawTax) : NaN;
      const validTax = Number.isFinite(parsedTax) && parsedTax >= 0 && parsedTax <= 50;
      return {
        taxRatePercent: validTax ? Math.round(parsedTax * 100) / 100 : null,
        taxRateBps: validTax ? Math.round(parsedTax * 100) : null,
        taxLabel: process.env.TAX_LABEL?.trim() || "Applicable Taxes",
        taxShortLabel: process.env.TAX_SHORT_LABEL?.trim() || "Taxes",
      };
    })(),
    razorpay: {
      keyId: process.env.RAZORPAY_KEY_ID?.trim() ?? "",
      keySecret: process.env.RAZORPAY_KEY_SECRET?.trim() ?? "",
      webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? "",
    },
  };
}
