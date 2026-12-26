import { INestApplication } from "@nestjs/common";
import { getModelToken } from "@nestjs/mongoose";
import { Test } from "@nestjs/testing";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { OtpChallenge } from "../src/auth/schemas/otp-challenge.schema";
import { RefreshSession } from "../src/auth/schemas/refresh-session.schema";
import { PasswordService } from "../src/auth/services/password.service";
import { DEFAULT_ROLE_PERMISSIONS, Permission } from "../src/common/enums/permission.enum";
import { AccountStatus, Role } from "../src/common/enums/role.enum";
import { EMAIL_PROVIDER_TOKEN, EmailProvider } from "../src/email/email-provider.interface";
import { User } from "../src/users/schemas/user.schema";
import { UsersService } from "../src/users/users.service";
import { InMemoryModel } from "./helpers/in-memory-auth-models";

function extractCookie(setCookies: string[] | string | undefined, name: string): string | null {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  const row = list.find((entry) => entry.startsWith(`${name}=`));
  if (!row) return null;
  return row.split(";")[0]?.slice(name.length + 1) ?? null;
}

describe("Owner Mobile Authentication (Additive, Web-Compatible) (e2e)", () => {
  const originalEnv = { ...process.env };
  let app: INestApplication;
  let userModel: InMemoryModel;
  let otpModel: InMemoryModel;
  let sessionModel: InMemoryModel;

  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "test",
      MONGODB_URI: "",
      FRONTEND_URL: "http://localhost:5173",
      CUSTOMER_APP_URL: "http://localhost:5173",
      ADMIN_APP_URL: "http://localhost:5173",
      JWT_ACCESS_SECRET: "a".repeat(64),
      JWT_REFRESH_SECRET: "b".repeat(64),
      JWT_ACCESS_TTL: "15m",
      JWT_REFRESH_TTL: "7d",
      COOKIE_SECURE: "false",
      COOKIE_SAME_SITE: "lax",
    };

    userModel = new InMemoryModel(["email", "phone"]);
    otpModel = new InMemoryModel();
    sessionModel = new InMemoryModel(["sessionId"]);

    const mockEmailProvider: EmailProvider = {
      isConfigured: () => false,
      sendTransactionalEmail: async () => undefined,
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.register({ ignoreEnvFile: true, skipDatabase: true })],
    })
      .overrideProvider(getModelToken(User.name))
      .useValue(userModel)
      .overrideProvider(getModelToken(OtpChallenge.name))
      .useValue(otpModel)
      .overrideProvider(getModelToken(RefreshSession.name))
      .useValue(sessionModel)
      .overrideProvider(EMAIL_PROVIDER_TOKEN)
      .useValue(mockEmailProvider)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    const usersService = app.get(UsersService);
    const passwordService = app.get(PasswordService);

    // Full Owner Admin account
    await usersService.createStaffAccount({
      name: "House Owner",
      email: "owner@houseofmunch.in",
      passwordHash: await passwordService.hash("OwnerStrongPass123!"),
      role: Role.ADMIN,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.ADMIN]],
    });

    // Second full-permission Admin account (must be rejected when MOBILE_OWNER_ADMIN_ID pins Owner)
    await usersService.createStaffAccount({
      name: "Other Admin",
      email: "other.admin@houseofmunch.in",
      passwordHash: await passwordService.hash("OtherAdminPass123!"),
      role: Role.ADMIN,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.ADMIN]],
    });

    // Limited non-Owner Admin account (missing ADMIN_STAFF_PROVISION & ADMIN_SECURITY_MANAGE)
    await usersService.createStaffAccount({
      name: "Restricted Admin",
      email: "limited.admin@houseofmunch.in",
      passwordHash: await passwordService.hash("LimitedPass123!"),
      role: Role.ADMIN,
      permissions: [Permission.ADMIN_SETTINGS_MANAGE],
    });

    // Shift Manager account
    await usersService.createStaffAccount({
      name: "Shift Manager",
      email: "manager@houseofmunch.in",
      passwordHash: await passwordService.hash("ManagerPass123!"),
      role: Role.MANAGER,
    });

    // Customer account
    await userModel.create({
      name: "Customer",
      email: "cust@example.in",
      phone: "+919876543210",
      passwordHash: await passwordService.hash("CustomerPass123!"),
      role: Role.CUSTOMER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.CUSTOMER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
    });
  });

  afterEach(async () => {
    if (app) await app.close();
    process.env = { ...originalEnv };
  });

  it("authenticates Owner with JSON tokens (no cookies), verifies Bearer /auth/me, rotates refresh token with reuse detection, and revokes on logout", async () => {
    const server = app.getHttpServer();

    const loginRes = await request(server)
      .post("/api/v1/auth/admin/mobile/login")
      .send({ email: "OWNER@HouseOfMunch.in", password: "OwnerStrongPass123!" })
      .expect(200);

    // Must return JSON tokens and NEVER set browser auth cookies
    expect(loginRes.headers["set-cookie"]).toBeUndefined();
    expect(loginRes.body.session.role).toBe("admin");
    expect(loginRes.body.session.email).toBe("owner@houseofmunch.in");
    expect(typeof loginRes.body.accessToken).toBe("string");
    expect(typeof loginRes.body.refreshToken).toBe("string");
    expect(typeof loginRes.body.expiresInSeconds).toBe("number");

    const { accessToken, refreshToken } = loginRes.body as {
      accessToken: string;
      refreshToken: string;
    };

    // Bearer /auth/me succeeds
    const meRes = await request(server)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
    expect(meRes.body.email).toBe("owner@houseofmunch.in");

    // Refresh rotates token pair cleanly
    const refreshRes = await request(server)
      .post("/api/v1/auth/mobile/refresh")
      .send({ refreshToken })
      .expect(200);
    expect(refreshRes.headers["set-cookie"]).toBeUndefined();
    expect(refreshRes.body.refreshToken).not.toBe(refreshToken);

    const newAccess = refreshRes.body.accessToken as string;
    const newRefresh = refreshRes.body.refreshToken as string;

    // Reusing old refresh token MUST fail 401 and revoke session family!
    await request(server).post("/api/v1/auth/mobile/refresh").send({ refreshToken }).expect(401);
    await request(server)
      .post("/api/v1/auth/mobile/refresh")
      .send({ refreshToken: newRefresh })
      .expect(401);
    await request(server)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${newAccess}`)
      .expect(401);

    // Fresh login + logout revokes session cleanly
    const login2 = await request(server)
      .post("/api/v1/auth/admin/mobile/login")
      .send({ email: "owner@houseofmunch.in", password: "OwnerStrongPass123!" })
      .expect(200);
    await request(server)
      .post("/api/v1/auth/mobile/logout")
      .set("Authorization", `Bearer ${login2.body.accessToken as string}`)
      .send({ refreshToken: login2.body.refreshToken as string })
      .expect(200);

    await request(server)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${login2.body.accessToken as string}`)
      .expect(401);
    await request(server)
      .post("/api/v1/auth/mobile/refresh")
      .send({ refreshToken: login2.body.refreshToken as string })
      .expect(401);
  });

  it("denies invalid passwords, Manager, Customer, and limited non-Owner Admin accounts", async () => {
    const server = app.getHttpServer();

    await request(server)
      .post("/api/v1/auth/admin/mobile/login")
      .send({ email: "owner@houseofmunch.in", password: "WrongPassword123!" })
      .expect(401);

    await request(server)
      .post("/api/v1/auth/admin/mobile/login")
      .send({ email: "manager@houseofmunch.in", password: "ManagerPass123!" })
      .expect(401);

    await request(server)
      .post("/api/v1/auth/admin/mobile/login")
      .send({ email: "cust@example.in", password: "CustomerPass123!" })
      .expect(401);

    // Limited ADMIN without full Owner permissions must get 403 and have its session revoked
    await request(server)
      .post("/api/v1/auth/admin/mobile/login")
      .send({ email: "limited.admin@houseofmunch.in", password: "LimitedPass123!" })
      .expect(403);
    expect(sessionModel.items[0]?.revokedAt).not.toBeNull();

    // Invalid refresh token
    await request(server)
      .post("/api/v1/auth/mobile/refresh")
      .send({ refreshToken: "not-a-valid-jwt" })
      .expect(401);
  });

  it("enforces mandatory MOBILE_OWNER_ADMIN_ID in production and rejects mismatched Admin IDs on login & refresh", async () => {
    const server = app.getHttpServer();
    const ownerUser = userModel.items.find((u) => u.email === "owner@houseofmunch.in")!;
    const otherAdmin = userModel.items.find((u) => u.email === "other.admin@houseofmunch.in")!;
    const ownerId = String(ownerUser._id);

    // 1. Missing MOBILE_OWNER_ADMIN_ID in production MUST reject login (403) and revoke session
    process.env.NODE_ENV = "production";
    delete process.env.MOBILE_OWNER_ADMIN_ID;
    const missingProdRes = await request(server)
      .post("/api/v1/auth/admin/mobile/login")
      .send({ email: "owner@houseofmunch.in", password: "OwnerStrongPass123!" })
      .expect(403);
    expect(JSON.stringify(missingProdRes.body)).not.toContain(ownerId);
    expect(sessionModel.items[0]?.revokedAt).not.toBeNull();

    // 2. Correct MOBILE_OWNER_ADMIN_ID in production succeeds; different Admin ID is rejected (403) & session revoked
    process.env.MOBILE_OWNER_ADMIN_ID = ownerId;
    const okProdLogin = await request(server)
      .post("/api/v1/auth/admin/mobile/login")
      .send({ email: "owner@houseofmunch.in", password: "OwnerStrongPass123!" })
      .expect(200);
    expect(okProdLogin.body.session.id).toBe(ownerId);

    const wrongAdminRes = await request(server)
      .post("/api/v1/auth/admin/mobile/login")
      .send({ email: "other.admin@houseofmunch.in", password: "OtherAdminPass123!" })
      .expect(403);
    expect(JSON.stringify(wrongAdminRes.body)).not.toContain(ownerId);
    const wrongAdminSess = sessionModel.items.find(
      (s) => String(s.userId) === String(otherAdmin._id),
    );
    expect(wrongAdminSess?.revokedAt).not.toBeNull();

    // 3. Mismatch during refresh (e.g. MOBILE_OWNER_ADMIN_ID rotated/removed) rejects refresh (403) & revokes rotated session
    process.env.MOBILE_OWNER_ADMIN_ID = String(otherAdmin._id);
    await request(server)
      .post("/api/v1/auth/mobile/refresh")
      .send({ refreshToken: okProdLogin.body.refreshToken as string })
      .expect(403);
    const latestOwnerSess = sessionModel.items.filter((s) => String(s.userId) === ownerId).pop();
    expect(latestOwnerSess?.revokedAt).not.toBeNull();
  });

  it("preserves existing web cookie login, refresh, and logout behaviour unchanged", async () => {
    const server = app.getHttpServer();

    const webLogin = await request(server)
      .post("/api/v1/auth/admin/login")
      .send({ email: "owner@houseofmunch.in", password: "OwnerStrongPass123!" })
      .expect(200);

    const accessCookie = extractCookie(webLogin.headers["set-cookie"], "hom_access");
    const refreshCookie = extractCookie(webLogin.headers["set-cookie"], "hom_refresh");
    expect(accessCookie).toBeTruthy();
    expect(refreshCookie).toBeTruthy();
    expect(webLogin.body.accessToken).toBeUndefined();
    expect(webLogin.body.refreshToken).toBeUndefined();

    const webRefresh = await request(server)
      .post("/api/v1/auth/refresh")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_refresh=${refreshCookie}`])
      .expect(200);
    const nextRefresh = extractCookie(webRefresh.headers["set-cookie"], "hom_refresh");
    expect(nextRefresh).toBeTruthy();

    await request(server)
      .post("/api/v1/auth/logout")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_refresh=${nextRefresh}`])
      .expect(200);
  });
});
