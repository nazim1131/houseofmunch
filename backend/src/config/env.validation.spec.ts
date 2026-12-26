import { resolveAllowedOrigins } from "./configuration";
import { NodeEnvironment, validateEnv } from "./env.validation";

describe("Environment validation and origin resolution", () => {
  it("allows development startup without MONGODB_URI", () => {
    const validated = validateEnv({
      NODE_ENV: "development",
      PORT: "3000",
      FRONTEND_URL: "http://localhost:5173",
      MONGODB_URI: "",
      LOG_LEVEL: "debug",
    });

    expect(validated.NODE_ENV).toBe(NodeEnvironment.Development);
    expect(validated.PORT).toBe(3000);
    expect(validated.MONGODB_URI).toBe("");
  });

  it("rejects invalid PORT and malformed MONGODB_URI without leaking secret values", () => {
    expect(() => validateEnv({ NODE_ENV: "development", PORT: "99999" })).toThrow(
      /Environment validation failed/,
    );

    const secretLikeBadUri = "http://secret-user:supersecret@cluster.invalid/db";
    let errorMessage = "";
    try {
      validateEnv({
        NODE_ENV: "development",
        MONGODB_URI: secretLikeBadUri,
      });
    } catch (error) {
      errorMessage = (error as Error).message;
    }

    expect(errorMessage).toMatch(/MONGODB_URI/);
    expect(errorMessage).not.toContain("supersecret");
  });

  it("requires MONGODB_URI, distinct JWT secrets, and HTTPS origins in production", () => {
    const validProdSecrets = {
      JWT_ACCESS_SECRET: "a".repeat(48),
      JWT_REFRESH_SECRET: "b".repeat(48),
    };

    expect(() =>
      validateEnv({
        NODE_ENV: "production",
        FRONTEND_URL: "https://houseofmunch.in",
        CUSTOMER_APP_URL: "https://order.houseofmunch.in",
        ADMIN_APP_URL: "https://admin.houseofmunch.in",
        ...validProdSecrets,
      }),
    ).toThrow(/MONGODB_URI is required in production/);

    expect(() =>
      validateEnv({
        NODE_ENV: "production",
        FRONTEND_URL: "https://houseofmunch.in",
        CUSTOMER_APP_URL: "https://order.houseofmunch.in",
        ADMIN_APP_URL: "https://admin.houseofmunch.in",
        MONGODB_URI: "mongodb+srv://user:pass@cluster.mongodb.net/hom",
        JWT_ACCESS_SECRET: "short",
        JWT_REFRESH_SECRET: "b".repeat(48),
      }),
    ).toThrow(/at least 32 characters/);

    expect(() =>
      validateEnv({
        NODE_ENV: "production",
        FRONTEND_URL: "https://houseofmunch.in",
        CUSTOMER_APP_URL: "https://order.houseofmunch.in",
        ADMIN_APP_URL: "https://admin.houseofmunch.in",
        MONGODB_URI: "mongodb+srv://user:pass@cluster.mongodb.net/hom",
        JWT_ACCESS_SECRET: "same".repeat(12),
        JWT_REFRESH_SECRET: "same".repeat(12),
      }),
    ).toThrow(/must be distinct/);

    expect(() =>
      validateEnv({
        NODE_ENV: "production",
        FRONTEND_URL: "*",
        CUSTOMER_APP_URL: "https://order.houseofmunch.in",
        ADMIN_APP_URL: "https://admin.houseofmunch.in",
        MONGODB_URI: "mongodb+srv://user:pass@cluster.mongodb.net/hom",
        ...validProdSecrets,
      }),
    ).toThrow(/wildcard/);

    expect(() =>
      validateEnv({
        NODE_ENV: "production",
        FRONTEND_URL: "http://houseofmunch.in",
        CUSTOMER_APP_URL: "https://order.houseofmunch.in",
        ADMIN_APP_URL: "https://admin.houseofmunch.in",
        MONGODB_URI: "mongodb+srv://user:pass@cluster.mongodb.net/hom",
        ...validProdSecrets,
      }),
    ).toThrow(/https in production/);
  });

  it("resolves explicit dev and production CORS origins without wildcards", () => {
    expect(resolveAllowedOrigins({} as NodeJS.ProcessEnv, NodeEnvironment.Development)).toEqual([
      "http://localhost:5173",
    ]);

    const prodOrigins = resolveAllowedOrigins(
      {
        FRONTEND_URL: "https://houseofmunch.in/",
        CUSTOMER_APP_URL: "https://order.houseofmunch.in",
        ADMIN_APP_URL: "https://admin.houseofmunch.in",
      } as NodeJS.ProcessEnv,
      NodeEnvironment.Production,
    );

    expect(prodOrigins).toEqual([
      "https://houseofmunch.in",
      "https://order.houseofmunch.in",
      "https://admin.houseofmunch.in",
    ]);
    expect(prodOrigins).not.toContain("*");
  });

  it("rejects insecure cookie combinations such as COOKIE_SECURE=false in production or SameSite=none without Secure", () => {
    const prodBase = {
      NODE_ENV: "production",
      FRONTEND_URL: "https://houseofmunch.in",
      CUSTOMER_APP_URL: "https://order.houseofmunch.in",
      ADMIN_APP_URL: "https://admin.houseofmunch.in",
      MONGODB_URI: "mongodb+srv://user:pass@cluster.mongodb.net/hom",
      JWT_ACCESS_SECRET: "a".repeat(48),
      JWT_REFRESH_SECRET: "b".repeat(48),
    };

    expect(() =>
      validateEnv({
        ...prodBase,
        COOKIE_SECURE: "false",
      }),
    ).toThrow(/COOKIE_SECURE cannot be false in production/);

    expect(() =>
      validateEnv({
        NODE_ENV: "development",
        COOKIE_SECURE: "false",
        COOKIE_SAME_SITE: "none",
      }),
    ).toThrow(/COOKIE_SAME_SITE=none requires COOKIE_SECURE=true/);
  });
});
