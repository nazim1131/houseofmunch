import "reflect-metadata";
import { plainToInstance, Type } from "class-transformer";
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  validateSync,
} from "class-validator";

export enum NodeEnvironment {
  Development = "development",
  Test = "test",
  Production = "production",
}

export enum LogLevel {
  Fatal = "fatal",
  Error = "error",
  Warn = "warn",
  Log = "log",
  Debug = "debug",
  Verbose = "verbose",
}

export type CookieSameSite = "lax" | "strict" | "none";

export class EnvironmentVariables {
  @IsOptional()
  @IsEnum(NodeEnvironment)
  NODE_ENV: NodeEnvironment = NodeEnvironment.Development;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  @IsOptional()
  @IsString()
  FRONTEND_URL?: string;

  @IsOptional()
  @IsString()
  CUSTOMER_APP_URL?: string;

  @IsOptional()
  @IsString()
  ADMIN_APP_URL?: string;

  @IsOptional()
  @IsString()
  MONGODB_URI?: string;

  @IsOptional()
  @IsEnum(LogLevel)
  LOG_LEVEL: LogLevel = LogLevel.Debug;

  @IsOptional()
  @IsString()
  ENABLE_SWAGGER?: string;

  @IsOptional()
  @IsString()
  JWT_ACCESS_SECRET?: string;

  @IsOptional()
  @IsString()
  JWT_REFRESH_SECRET?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+[smhd]?$/i)
  JWT_ACCESS_TTL?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+[smhd]?$/i)
  JWT_REFRESH_TTL?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(900)
  OTP_EXPIRY_SECONDS: number = 300;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(600)
  OTP_RESEND_COOLDOWN_SECONDS: number = 60;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  OTP_MAX_ATTEMPTS: number = 5;

  @IsOptional()
  @IsString()
  BREVO_API_KEY?: string;

  @IsOptional()
  @IsString()
  BREVO_SENDER_EMAIL?: string;

  @IsOptional()
  @IsString()
  BREVO_SENDER_NAME?: string;

  @IsOptional()
  @IsString()
  FIREBASE_PROJECT_ID?: string;

  @IsOptional()
  @IsString()
  FIREBASE_CLIENT_EMAIL?: string;

  @IsOptional()
  @IsString()
  FIREBASE_PRIVATE_KEY?: string;

  @IsOptional()
  @IsString()
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;

  @IsOptional()
  @IsString()
  ORDER_ALERT_REMINDER_ENABLED?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  ORDER_ALERT_REMINDER_MAX_COUNT?: number;

  @IsOptional()
  @IsString()
  SMS_PROVIDER?: string;

  @IsOptional()
  @IsString()
  SMS_API_KEY?: string;

  @IsOptional()
  @IsString()
  SMS_SENDER_ID?: string;

  @IsOptional()
  @IsString()
  WHATSAPP_PROVIDER?: string;

  @IsOptional()
  @IsString()
  WHATSAPP_API_KEY?: string;

  @IsOptional()
  @IsString()
  WHATSAPP_PHONE_NUMBER_ID?: string;

  @IsOptional()
  @IsString()
  CLOUDINARY_CLOUD_NAME?: string;

  @IsOptional()
  @IsString()
  CLOUDINARY_API_KEY?: string;

  @IsOptional()
  @IsString()
  CLOUDINARY_API_SECRET?: string;

  @IsOptional()
  @IsString()
  CLOUDINARY_UPLOAD_FOLDER?: string;

  @IsOptional()
  @IsString()
  COOKIE_DOMAIN?: string;

  @IsOptional()
  @IsIn(["true", "false"])
  COOKIE_SECURE?: string;

  @IsOptional()
  @IsIn(["lax", "strict", "none"])
  COOKIE_SAME_SITE?: CookieSameSite;

  @IsOptional()
  @IsString()
  TAX_RATE_PERCENT?: string;

  @IsOptional()
  @IsString()
  TAX_LABEL?: string;

  @IsOptional()
  @IsString()
  TAX_SHORT_LABEL?: string;

  @IsOptional()
  @IsString()
  RAZORPAY_KEY_ID?: string;

  @IsOptional()
  @IsString()
  RAZORPAY_KEY_SECRET?: string;

  @IsOptional()
  @IsString()
  RAZORPAY_WEBHOOK_SECRET?: string;
}

const MONGO_URI_PATTERN = /^mongodb(\+srv)?:\/\/\S+$/i;

function assertValidOriginUrl(name: string, raw: string | undefined, requireHttps: boolean): void {
  const value = raw?.trim();
  if (!value) {
    if (requireHttps) {
      throw new Error(`Environment validation failed: ${name} is required in production.`);
    }
    return;
  }

  if (value === "*") {
    throw new Error(`Environment validation failed: ${name} must never be wildcard "*".`);
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`Environment validation failed: ${name} must be a valid URL.`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Environment validation failed: ${name} must use http or https protocol.`);
  }

  if (requireHttps && parsed.protocol !== "https:") {
    throw new Error(`Environment validation failed: ${name} must use https in production.`);
  }
}

function validateJwtSecrets(
  accessSecret: string | undefined,
  refreshSecret: string | undefined,
  isProd: boolean,
): void {
  const access = accessSecret?.trim() ?? "";
  const refresh = refreshSecret?.trim() ?? "";

  if (isProd) {
    if (!access || !refresh) {
      throw new Error(
        "Environment validation failed: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET are required in production.",
      );
    }
  }

  if (access && access.length < 32) {
    throw new Error(
      "Environment validation failed: JWT_ACCESS_SECRET must be at least 32 characters.",
    );
  }

  if (refresh && refresh.length < 32) {
    throw new Error(
      "Environment validation failed: JWT_REFRESH_SECRET must be at least 32 characters.",
    );
  }

  if (access && refresh && access === refresh) {
    throw new Error(
      "Environment validation failed: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be distinct.",
    );
  }
}

/**
 * Validates backend environment variables without leaking secrets or connection strings.
 */
export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const normalizedInput: Record<string, unknown> = {
    ...config,
    NODE_ENV: config.NODE_ENV || NodeEnvironment.Development,
    PORT: config.PORT === "" || config.PORT === undefined ? 3000 : config.PORT,
    LOG_LEVEL: config.LOG_LEVEL || LogLevel.Debug,
    OTP_EXPIRY_SECONDS:
      config.OTP_EXPIRY_SECONDS === "" || config.OTP_EXPIRY_SECONDS === undefined
        ? 300
        : config.OTP_EXPIRY_SECONDS,
    OTP_RESEND_COOLDOWN_SECONDS:
      config.OTP_RESEND_COOLDOWN_SECONDS === "" || config.OTP_RESEND_COOLDOWN_SECONDS === undefined
        ? 60
        : config.OTP_RESEND_COOLDOWN_SECONDS,
    OTP_MAX_ATTEMPTS:
      config.OTP_MAX_ATTEMPTS === "" || config.OTP_MAX_ATTEMPTS === undefined
        ? 5
        : config.OTP_MAX_ATTEMPTS,
    JWT_ACCESS_TTL: config.JWT_ACCESS_TTL || "15m",
    JWT_REFRESH_TTL: config.JWT_REFRESH_TTL || "7d",
    COOKIE_SECURE: config.COOKIE_SECURE === "" ? undefined : config.COOKIE_SECURE,
    COOKIE_SAME_SITE: config.COOKIE_SAME_SITE === "" ? undefined : config.COOKIE_SAME_SITE,
  };

  const validated = plainToInstance(EnvironmentVariables, normalizedInput, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validated, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const failedProperties = errors.map((e) => e.property).join(", ");
    throw new Error(`Environment validation failed for: ${failedProperties}`);
  }

  const isProd = validated.NODE_ENV === NodeEnvironment.Production;

  assertValidOriginUrl("FRONTEND_URL", validated.FRONTEND_URL, isProd);
  assertValidOriginUrl("CUSTOMER_APP_URL", validated.CUSTOMER_APP_URL, isProd);
  assertValidOriginUrl("ADMIN_APP_URL", validated.ADMIN_APP_URL, isProd);
  validateJwtSecrets(validated.JWT_ACCESS_SECRET, validated.JWT_REFRESH_SECRET, isProd);

  if (isProd && validated.COOKIE_SECURE === "false") {
    throw new Error("Environment validation failed: COOKIE_SECURE cannot be false in production.");
  }

  const effectiveSecureCookies = validated.COOKIE_SECURE
    ? validated.COOKIE_SECURE === "true"
    : isProd;
  if (validated.COOKIE_SAME_SITE === "none" && !effectiveSecureCookies) {
    throw new Error(
      "Environment validation failed: COOKIE_SAME_SITE=none requires COOKIE_SECURE=true.",
    );
  }

  const senderEmail = validated.BREVO_SENDER_EMAIL?.trim() ?? "";
  if (senderEmail.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
    throw new Error(
      "Environment validation failed: BREVO_SENDER_EMAIL must be a valid email address.",
    );
  }

  const rawTaxRate = validated.TAX_RATE_PERCENT?.trim() ?? "";
  if (rawTaxRate.length > 0) {
    const parsedTax = Number(rawTaxRate);
    if (!Number.isFinite(parsedTax) || parsedTax < 0 || parsedTax > 50) {
      throw new Error(
        "Environment validation failed: TAX_RATE_PERCENT must be a number between 0 and 50.",
      );
    }
  }

  const rzpKeyId = validated.RAZORPAY_KEY_ID?.trim() ?? "";
  const rzpKeySecret = validated.RAZORPAY_KEY_SECRET?.trim() ?? "";
  if (rzpKeyId.length > 0 !== rzpKeySecret.length > 0) {
    throw new Error(
      "Environment validation failed: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be configured together.",
    );
  }

  const cloudName = validated.CLOUDINARY_CLOUD_NAME?.trim() ?? "";
  const cloudKey = validated.CLOUDINARY_API_KEY?.trim() ?? "";
  const cloudSecret = validated.CLOUDINARY_API_SECRET?.trim() ?? "";
  const cloudCount = [cloudName, cloudKey, cloudSecret].filter((v) => v.length > 0).length;
  if (cloudCount > 0 && cloudCount < 3) {
    throw new Error(
      "Environment validation failed: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET must be configured together.",
    );
  }

  const waProvider = validated.WHATSAPP_PROVIDER?.trim() ?? "";
  const waKey = validated.WHATSAPP_API_KEY?.trim() ?? "";
  if (waProvider.length > 0 !== waKey.length > 0) {
    throw new Error(
      "Environment validation failed: WHATSAPP_PROVIDER and WHATSAPP_API_KEY must be configured together.",
    );
  }

  const fbProjectId = validated.FIREBASE_PROJECT_ID?.trim() ?? "";
  const fbClientEmail = validated.FIREBASE_CLIENT_EMAIL?.trim() ?? "";
  const fbPrivateKey = validated.FIREBASE_PRIVATE_KEY?.trim() ?? "";
  const fbCount = [fbProjectId, fbClientEmail, fbPrivateKey].filter((v) => v.length > 0).length;
  if (fbCount > 0 && fbCount < 3) {
    throw new Error(
      "Environment validation failed: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY must be configured together.",
    );
  }

  const mongoUri = validated.MONGODB_URI?.trim() ?? "";
  if (isProd && mongoUri.length === 0) {
    throw new Error("Environment validation failed: MONGODB_URI is required in production.");
  }

  if (mongoUri.length > 0 && !MONGO_URI_PATTERN.test(mongoUri)) {
    throw new Error(
      "Environment validation failed: MONGODB_URI must start with mongodb:// or mongodb+srv://.",
    );
  }

  return validated;
}
