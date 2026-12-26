import { INestApplication, ServiceUnavailableException } from "@nestjs/common";
import { getModelToken } from "@nestjs/mongoose";
import { Test } from "@nestjs/testing";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { OtpChallenge } from "../src/auth/schemas/otp-challenge.schema";
import { RefreshSession } from "../src/auth/schemas/refresh-session.schema";
import { PasswordService } from "../src/auth/services/password.service";
import { AccountStatus, Role } from "../src/common/enums/role.enum";
import {
  EMAIL_PROVIDER_TOKEN,
  EmailProvider,
  SendTransactionalEmailInput,
} from "../src/email/email-provider.interface";
import { User } from "../src/users/schemas/user.schema";
import { UsersService } from "../src/users/users.service";
import { InMemoryModel } from "./helpers/in-memory-auth-models";

function getSetCookies(header: string[] | string | undefined): string[] {
  return Array.isArray(header) ? header : header ? [header] : [];
}

function extractCookie(setCookies: string[] | string | undefined, name: string): string | null {
  const list = getSetCookies(setCookies);
  const row = list.find((entry) => entry.startsWith(`${name}=`));
  if (!row) return null;
  return row.split(";")[0]?.slice(name.length + 1) ?? null;
}

describe("House Of Munch Authentication, Email OTP, Password Reset, JWT Rotation & RBAC (e2e)", () => {
  const originalEnv = { ...process.env };
  const ACCESS_SECRET = "x".repeat(64);
  const REFRESH_SECRET = "y".repeat(64);

  let app: INestApplication;
  let userModel: InMemoryModel;
  let otpModel: InMemoryModel;
  let sessionModel: InMemoryModel;
  let sentEmails: Array<{ toEmail: string; subject: string; code: string; textContent: string }>;
  let emailConfigured: boolean;
  let failNextDelivery: boolean;

  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "test",
      MONGODB_URI: "",
      FRONTEND_URL: "http://localhost:5173",
      CUSTOMER_APP_URL: "http://localhost:5173",
      ADMIN_APP_URL: "http://localhost:5173",
      JWT_ACCESS_SECRET: ACCESS_SECRET,
      JWT_REFRESH_SECRET: REFRESH_SECRET,
      JWT_ACCESS_TTL: "15m",
      JWT_REFRESH_TTL: "7d",
      OTP_EXPIRY_SECONDS: "300",
      OTP_RESEND_COOLDOWN_SECONDS: "60",
      OTP_MAX_ATTEMPTS: "3",
      BREVO_API_KEY: "",
      BREVO_SENDER_EMAIL: "",
      BREVO_SENDER_NAME: "House Of Munch",
      COOKIE_SECURE: "false",
      COOKIE_SAME_SITE: "lax",
    };

    userModel = new InMemoryModel(["email", "phone"]);
    otpModel = new InMemoryModel();
    sessionModel = new InMemoryModel(["sessionId"]);
    sentEmails = [];
    emailConfigured = true;
    failNextDelivery = false;

    const mockEmailProvider: EmailProvider = {
      isConfigured: () => emailConfigured,
      sendTransactionalEmail: async (input: SendTransactionalEmailInput) => {
        if (!emailConfigured) {
          throw new ServiceUnavailableException(
            "Email delivery service is not configured yet. Configure Brevo credentials to send OTP emails.",
          );
        }
        if (failNextDelivery) {
          failNextDelivery = false;
          throw new ServiceUnavailableException(
            "Unable to send verification email right now. Please try again shortly.",
          );
        }
        const match = input.textContent.match(/(?:verification|reset) code is:\s*(\d{6})/i);
        sentEmails.push({
          toEmail: input.toEmail,
          subject: input.subject,
          code: match?.[1] ?? "",
          textContent: input.textContent,
        });
      },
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
  });

  afterEach(async () => {
    if (app) await app.close();
    process.env = { ...originalEnv };
  });

  it("refuses Email OTP and reset delivery honestly (503) when Brevo is unconfigured or fails", async () => {
    emailConfigured = false;
    const server = app.getHttpServer();

    const regRes = await request(server)
      .post("/api/v1/auth/customer/register")
      .send({
        name: "Aarav Sharma",
        email: "aarav@example.in",
        phone: "9876543210",
        password: "StrongPass123!",
        confirmPassword: "StrongPass123!",
      })
      .expect(503);

    expect(regRes.body.message).toContain("Email delivery service is not configured");
    expect(sentEmails).toHaveLength(0);

    await request(server)
      .post("/api/v1/auth/customer/otp/request")
      .send({ email: "aarav@example.in" })
      .expect(503);

    await request(server)
      .post("/api/v1/auth/customer/password/forgot")
      .send({ email: "aarav@example.in" })
      .expect(503);

    // Configured provider throwing transient delivery failure also returns 503
    // and leaves ZERO orphan pending users or failed OTP challenges (BUG-02)
    emailConfigured = true;
    failNextDelivery = true;
    await request(server)
      .post("/api/v1/auth/customer/register")
      .send({
        name: "Aarav Sharma",
        email: "aarav2@example.in",
        phone: "9876543211",
        password: "StrongPass123!",
        confirmPassword: "StrongPass123!",
      })
      .expect(503);

    expect(userModel.items).toHaveLength(0);
    expect(otpModel.items).toHaveLength(0);

    // Retry succeeds cleanly once provider recovers
    await request(server)
      .post("/api/v1/auth/customer/register")
      .send({
        name: "Aarav Sharma",
        email: "aarav2@example.in",
        phone: "9876543211",
        password: "StrongPass123!",
        confirmPassword: "StrongPass123!",
      })
      .expect(201);
    expect(userModel.items).toHaveLength(1);
    expect(otpModel.items).toHaveLength(1);
  });

  it("exposes quiet GET /auth/session probe and sets hom_access cookie on Path=/ for Socket.IO (BUG-19, BUG-21)", async () => {
    const server = app.getHttpServer();

    const guestProbe = await request(server).get("/api/v1/auth/session").expect(200);
    expect(guestProbe.body).toEqual({ authenticated: false, session: null });

    await request(server)
      .post("/api/v1/auth/customer/register")
      .send({
        name: "Probe Customer",
        email: "probe@example.in",
        phone: "9876543219",
        password: "StrongPass123!",
        confirmPassword: "StrongPass123!",
      })
      .expect(201);

    const verifyRes = await request(server)
      .post("/api/v1/auth/customer/otp/verify")
      .send({ email: "probe@example.in", code: sentEmails[0]!.code })
      .expect(200);

    const setCookies = getSetCookies(verifyRes.headers["set-cookie"]);
    const accessHeader = setCookies.find((c) => c.startsWith("hom_access="));
    const refreshHeader = setCookies.find((c) => c.startsWith("hom_refresh="));
    expect(accessHeader).toBeDefined();
    expect(accessHeader).toMatch(/;\s*Path=\/(?:;|$)/i);
    expect(accessHeader).toMatch(/;\s*HttpOnly/i);
    expect(refreshHeader).toMatch(/;\s*Path=\/api\/v1\/auth(?:;|$)/i);

    const accessCookie = extractCookie(setCookies, "hom_access");
    const authedProbe = await request(server)
      .get("/api/v1/auth/session")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${accessCookie}`])
      .expect(200);
    expect(authedProbe.body).toMatchObject({
      authenticated: true,
      session: { email: "probe@example.in", role: "customer" },
    });
  });

  it("handles customer registration with password, email OTP lifecycle, login guards, and duplicate rejection", async () => {
    const server = app.getHttpServer();

    // Reject mismatched passwords
    await request(server)
      .post("/api/v1/auth/customer/register")
      .send({
        name: "Aarav Sharma",
        email: "aarav@example.in",
        phone: "9876543210",
        password: "StrongPass123!",
        confirmPassword: "DifferentPass123!",
      })
      .expect(400);

    const regRes = await request(server)
      .post("/api/v1/auth/customer/register")
      .send({
        name: "Aarav Sharma",
        email: "Aarav@Example.IN",
        phone: "98765 43210",
        password: "StrongPass123!",
        confirmPassword: "StrongPass123!",
      })
      .expect(201);

    expect(regRes.body.email).toBe("aarav@example.in");

    // Must never leak OTP code in response
    expect(sentEmails).toHaveLength(1);
    const firstOtp = sentEmails[0]!;
    expect(firstOtp.toEmail).toBe("aarav@example.in");
    expect(firstOtp.code).toMatch(/^\d{6}$/);
    expect(JSON.stringify(regRes.body)).not.toContain(firstOtp.code);

    // Raw OTP and password must never be stored in plaintext; emailVerified & phoneVerified stay false
    expect(otpModel.items[0]?.codeHash).toBeDefined();
    expect(otpModel.items[0]?.codeHash).not.toBe(firstOtp.code);
    expect(otpModel.items[0]?.email).toBe("aarav@example.in");
    expect(otpModel.items[0]?.purpose).toBe("EMAIL_VERIFY");
    expect(userModel.items[0]?.emailVerified).toBe(false);
    expect(userModel.items[0]?.phoneVerified).toBe(false);
    expect(userModel.items[0]?.phone).toBe("+919876543210");
    expect(userModel.items[0]?.status).toBe(AccountStatus.PENDING_VERIFICATION);
    expect(userModel.items[0]?.passwordHash).toBeDefined();
    expect(userModel.items[0]?.passwordHash).not.toBe("StrongPass123!");

    // Unverified customer cannot login yet -> 403
    await request(server)
      .post("/api/v1/auth/customer/login")
      .send({ email: "aarav@example.in", password: "StrongPass123!" })
      .expect(403);

    // Resend cooldown enforced
    await request(server)
      .post("/api/v1/auth/customer/otp/request")
      .send({ email: "Aarav@Example.IN" })
      .expect(429);

    // Invalid OTP attempts + max attempts enforcement (max=3)
    await request(server)
      .post("/api/v1/auth/customer/otp/verify")
      .send({ email: "aarav@example.in", code: "000000" })
      .expect(401);
    await request(server)
      .post("/api/v1/auth/customer/otp/verify")
      .send({ email: "aarav@example.in", code: "000001" })
      .expect(401);
    await request(server)
      .post("/api/v1/auth/customer/otp/verify")
      .send({ email: "aarav@example.in", code: "000002" })
      .expect(429);

    // Bypass cooldown in DB ONLY to issue a fresh OTP and prove old one was invalidated + verify succeeds
    otpModel.items[0]!.resendAvailableAt = new Date(Date.now() - 1000);
    await request(server)
      .post("/api/v1/auth/customer/otp/request")
      .send({ email: "aarav@example.in" })
      .expect(200);
    expect(sentEmails).toHaveLength(2);
    const secondOtp = sentEmails[1]!;
    expect(otpModel.items[0]!.invalidated).toBe(true);

    const verifyRes = await request(server)
      .post("/api/v1/auth/customer/otp/verify")
      .send({ email: "aarav@example.in", code: secondOtp.code })
      .expect(200);

    expect(verifyRes.body).toMatchObject({
      name: "Aarav Sharma",
      email: "aarav@example.in",
      phone: "+919876543210",
      emailVerified: true,
      phoneVerified: false,
      role: "customer",
      roleLabel: "Customer",
    });
    expect(JSON.stringify(verifyRes.body)).not.toContain("passwordHash");
    expect(userModel.items[0]?.emailVerified).toBe(true);
    expect(userModel.items[0]?.phoneVerified).toBe(false);
    expect(userModel.items[0]?.status).toBe(AccountStatus.ACTIVE);

    const cookies = getSetCookies(verifyRes.headers["set-cookie"]);
    expect(cookies.some((c) => c.startsWith("hom_access=") && c.includes("HttpOnly"))).toBe(true);
    expect(cookies.some((c) => c.startsWith("hom_refresh=") && c.includes("HttpOnly"))).toBe(true);

    // OTP replay must be rejected
    await request(server)
      .post("/api/v1/auth/customer/otp/verify")
      .send({ email: "aarav@example.in", code: secondOtp.code })
      .expect(401);

    // Email + password login works for verified active customer without OTP
    await request(server)
      .post("/api/v1/auth/customer/login")
      .send({ email: "aarav@example.in", password: "WrongPassword123!" })
      .expect(401);

    const loginRes = await request(server)
      .post("/api/v1/auth/customer/login")
      .send({ email: "Aarav@Example.IN", password: "StrongPass123!" })
      .expect(200);
    expect(loginRes.body).toMatchObject({
      role: "customer",
      name: "Aarav Sharma",
      email: "aarav@example.in",
      phone: "+919876543210",
      emailVerified: true,
      phoneVerified: false,
    });

    const customerAccess = extractCookie(loginRes.headers["set-cookie"], "hom_access");
    const meRes = await request(server)
      .get("/api/v1/auth/me")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${customerAccess}`])
      .expect(200);
    expect(meRes.body).toMatchObject({
      name: "Aarav Sharma",
      email: "aarav@example.in",
      phone: "+919876543210",
      emailVerified: true,
      phoneVerified: false,
    });

    // Profile update requires authentication and persists updated name to DB
    await request(server).patch("/api/v1/auth/me").send({ name: "Unauth User" }).expect(401);

    await request(server)
      .patch("/api/v1/auth/me")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${customerAccess}`])
      .send({ name: "   " })
      .expect(400);

    const patchRes = await request(server)
      .patch("/api/v1/auth/me")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${customerAccess}`])
      .send({ name: "Aarav S. Updated" })
      .expect(200);
    expect(patchRes.body).toMatchObject({
      name: "Aarav S. Updated",
      email: "aarav@example.in",
      phone: "+919876543210",
      emailVerified: true,
      phoneVerified: false,
    });
    expect(userModel.items[0]?.name).toBe("Aarav S. Updated");

    const meAfterUpdate = await request(server)
      .get("/api/v1/auth/me")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${customerAccess}`])
      .expect(200);
    expect(meAfterUpdate.body.name).toBe("Aarav S. Updated");

    // Duplicate registration (email or phone) must fail with 409
    await request(server)
      .post("/api/v1/auth/customer/register")
      .send({
        name: "Clone",
        email: "aarav@example.in",
        phone: "9999999999",
        password: "StrongPass123!",
        confirmPassword: "StrongPass123!",
      })
      .expect(409);

    await request(server)
      .post("/api/v1/auth/customer/register")
      .send({
        name: "Clone Phone",
        email: "other@example.in",
        phone: "+919876543210",
        password: "StrongPass123!",
        confirmPassword: "StrongPass123!",
      })
      .expect(409);

    // Already-verified customer does not receive redundant verification OTPs
    const sentBeforeVerifiedReq = sentEmails.length;
    await request(server)
      .post("/api/v1/auth/customer/otp/request")
      .send({ email: "aarav@example.in" })
      .expect(200);
    expect(sentEmails).toHaveLength(sentBeforeVerifiedReq);

    // Expired OTP check using a pending customer account
    await request(server)
      .post("/api/v1/auth/customer/register")
      .send({
        name: "Expiry Check",
        email: "expiry@example.in",
        phone: "9876500001",
        password: "StrongPass123!",
        confirmPassword: "StrongPass123!",
      })
      .expect(201);
    const expiredOtp = sentEmails[sentEmails.length - 1]!;
    otpModel.items[otpModel.items.length - 1]!.expiresAt = new Date(Date.now() - 1000);
    await request(server)
      .post("/api/v1/auth/customer/otp/verify")
      .send({ email: "expiry@example.in", code: expiredOtp.code })
      .expect(401);
  });

  it("handles forgot password / reset password, isolates reset OTP from verification, and revokes active sessions", async () => {
    const server = app.getHttpServer();

    // Register & verify Aarav
    await request(server)
      .post("/api/v1/auth/customer/register")
      .send({
        name: "Aarav Sharma",
        email: "aarav@example.in",
        phone: "9876543210",
        password: "InitialPassword123!",
        confirmPassword: "InitialPassword123!",
      })
      .expect(201);
    const verifyCode = sentEmails[0]!.code;
    await request(server)
      .post("/api/v1/auth/customer/otp/verify")
      .send({ email: "aarav@example.in", code: verifyCode })
      .expect(200);

    // Log in to establish a separate active session
    const activeLoginRes = await request(server)
      .post("/api/v1/auth/customer/login")
      .send({ email: "aarav@example.in", password: "InitialPassword123!" })
      .expect(200);
    const oldAccess = extractCookie(activeLoginRes.headers["set-cookie"], "hom_access");
    expect(oldAccess).toBeTruthy();

    await request(server)
      .get("/api/v1/auth/me")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${oldAccess}`])
      .expect(200);

    // Register an unverified user to prove forgot-password cannot activate unverified accounts
    await request(server)
      .post("/api/v1/auth/customer/register")
      .send({
        name: "Pending User",
        email: "pending@example.in",
        phone: "9876543219",
        password: "PendingPassword123!",
        confirmPassword: "PendingPassword123!",
      })
      .expect(201);

    // Non-enumerating forgot-password for unknown email returns generic 200 without sending email
    const emailsBeforeUnknown = sentEmails.length;
    await request(server)
      .post("/api/v1/auth/customer/password/forgot")
      .send({ email: "nobody@example.in" })
      .expect(200);
    expect(sentEmails).toHaveLength(emailsBeforeUnknown);

    // Forgot password for unverified user does not issue activation/reset OTP either
    await request(server)
      .post("/api/v1/auth/customer/password/forgot")
      .send({ email: "pending@example.in" })
      .expect(200);
    expect(sentEmails).toHaveLength(emailsBeforeUnknown);

    // Request password reset for active customer
    const forgotRes = await request(server)
      .post("/api/v1/auth/customer/password/forgot")
      .send({ email: "aarav@example.in" })
      .expect(200);
    expect(forgotRes.body.cooldownSeconds).toBe(60);
    expect(sentEmails).toHaveLength(emailsBeforeUnknown + 1);
    const firstResetEmail = sentEmails[sentEmails.length - 1]!;
    expect(firstResetEmail.subject).toBe("Reset your House Of Munch password");
    const firstResetOtp = firstResetEmail.code;

    // Resend cooldown enforced immediately after issuing password reset OTP -> 429
    await request(server)
      .post("/api/v1/auth/customer/password/forgot")
      .send({ email: "aarav@example.in" })
      .expect(429);

    // Resend succeeds once cooldown passes, invalidating previous reset OTP
    const resetChallenges = otpModel.items.filter((item) => item.purpose === "PASSWORD_RESET");
    const latestResetChallenge = resetChallenges[resetChallenges.length - 1]!;
    latestResetChallenge.resendAvailableAt = new Date(Date.now() - 1000);

    await request(server)
      .post("/api/v1/auth/customer/password/forgot")
      .send({ email: "aarav@example.in" })
      .expect(200);
    expect(sentEmails).toHaveLength(emailsBeforeUnknown + 2);
    expect(latestResetChallenge.invalidated).toBe(true);
    const resetOtp = sentEmails[sentEmails.length - 1]!.code;

    // Old invalidated reset OTP must be rejected (counts as attempt 1 on active challenge)
    await request(server)
      .post("/api/v1/auth/customer/password/reset")
      .send({
        email: "aarav@example.in",
        code: firstResetOtp,
        newPassword: "NewStrongPassword456!",
        confirmPassword: "NewStrongPassword456!",
      })
      .expect(401);

    // A password-reset OTP must NOT work on email verification endpoint (purpose isolation)
    await request(server)
      .post("/api/v1/auth/customer/otp/verify")
      .send({ email: "aarav@example.in", code: resetOtp })
      .expect(401);

    // Reset password using valid reset OTP
    await request(server)
      .post("/api/v1/auth/customer/password/reset")
      .send({
        email: "aarav@example.in",
        code: resetOtp,
        newPassword: "NewStrongPassword456!",
        confirmPassword: "NewStrongPassword456!",
      })
      .expect(200);

    // Reset OTP replay must fail
    await request(server)
      .post("/api/v1/auth/customer/password/reset")
      .send({
        email: "aarav@example.in",
        code: resetOtp,
        newPassword: "AnotherPassword789!",
        confirmPassword: "AnotherPassword789!",
      })
      .expect(401);

    // Prior session must be revoked immediately after password reset
    await request(server)
      .get("/api/v1/auth/me")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${oldAccess}`])
      .expect(401);

    // Old password rejected, new password succeeds
    await request(server)
      .post("/api/v1/auth/customer/login")
      .send({ email: "aarav@example.in", password: "InitialPassword123!" })
      .expect(401);

    await request(server)
      .post("/api/v1/auth/customer/login")
      .send({ email: "aarav@example.in", password: "NewStrongPassword456!" })
      .expect(200);
  });

  it("enforces maxAttempts and expiry on password-reset OTPs", async () => {
    const server = app.getHttpServer();

    await request(server)
      .post("/api/v1/auth/customer/register")
      .send({
        name: "Reset Limits",
        email: "limits@example.in",
        phone: "9876543288",
        password: "InitialPassword123!",
        confirmPassword: "InitialPassword123!",
      })
      .expect(201);
    await request(server)
      .post("/api/v1/auth/customer/otp/verify")
      .send({ email: "limits@example.in", code: sentEmails[0]!.code })
      .expect(200);

    await request(server)
      .post("/api/v1/auth/customer/password/forgot")
      .send({ email: "limits@example.in" })
      .expect(200);

    // Max attempts (maxAttempts=3): 401, 401, 429
    await request(server)
      .post("/api/v1/auth/customer/password/reset")
      .send({
        email: "limits@example.in",
        code: "000000",
        newPassword: "NewStrongPassword456!",
        confirmPassword: "NewStrongPassword456!",
      })
      .expect(401);
    await request(server)
      .post("/api/v1/auth/customer/password/reset")
      .send({
        email: "limits@example.in",
        code: "000001",
        newPassword: "NewStrongPassword456!",
        confirmPassword: "NewStrongPassword456!",
      })
      .expect(401);
    await request(server)
      .post("/api/v1/auth/customer/password/reset")
      .send({
        email: "limits@example.in",
        code: "000002",
        newPassword: "NewStrongPassword456!",
        confirmPassword: "NewStrongPassword456!",
      })
      .expect(429);

    // Re-issue after cooldown and verify expired reset OTP fails with 401
    const exhaustedChallenge = otpModel.items
      .filter((item) => item.purpose === "PASSWORD_RESET")
      .pop()!;
    exhaustedChallenge.resendAvailableAt = new Date(Date.now() - 1000);
    await request(server)
      .post("/api/v1/auth/customer/password/forgot")
      .send({ email: "limits@example.in" })
      .expect(200);

    const expiringChallenge = otpModel.items
      .filter((item) => item.purpose === "PASSWORD_RESET")
      .pop()!;
    const expiredCode = sentEmails[sentEmails.length - 1]!.code;
    expiringChallenge.expiresAt = new Date(Date.now() - 1000);

    await request(server)
      .post("/api/v1/auth/customer/password/reset")
      .send({
        email: "limits@example.in",
        code: expiredCode,
        newPassword: "NewStrongPassword456!",
        confirmPassword: "NewStrongPassword456!",
      })
      .expect(401);
  });

  it("supports secure PASSWORD_RESET OTP for verified active ADMIN accounts while preserving RBAC and session revocation", async () => {
    const server = app.getHttpServer();
    const usersService = app.get(UsersService);
    const passwordService = app.get(PasswordService);

    // Create an active verified ADMIN account (simulating promoted Owner Admin)
    const adminHash = await passwordService.hash("OwnerAdminPass123!");
    const adminUser = await usersService.createStaffAccount({
      name: "Owner Admin",
      email: "owner.admin@houseofmunch.in",
      passwordHash: adminHash,
      role: Role.ADMIN,
    });
    const originalPermissions = [...adminUser.permissions];

    // Also create a regular CUSTOMER account to confirm RBAC isolation
    await request(server)
      .post("/api/v1/auth/customer/register")
      .send({
        name: "Regular Customer",
        email: "regular.cust@example.in",
        phone: "9876543277",
        password: "CustomerPass123!",
        confirmPassword: "CustomerPass123!",
      })
      .expect(201);
    await request(server)
      .post("/api/v1/auth/customer/otp/verify")
      .send({ email: "regular.cust@example.in", code: sentEmails[0]!.code })
      .expect(200);

    // Nonexistent email remains non-enumerating
    const emailsBeforeUnknown = sentEmails.length;
    const unknownRes = await request(server)
      .post("/api/v1/auth/customer/password/forgot")
      .send({ email: "missing.admin@houseofmunch.in" })
      .expect(200);
    expect(unknownRes.body.cooldownSeconds).toBe(60);
    expect(sentEmails).toHaveLength(emailsBeforeUnknown);

    // Establish active ADMIN session before password reset
    const adminLoginRes = await request(server)
      .post("/api/v1/auth/admin/login")
      .send({ email: "owner.admin@houseofmunch.in", password: "OwnerAdminPass123!" })
      .expect(200);
    const oldAdminAccess = extractCookie(adminLoginRes.headers["set-cookie"], "hom_access");
    expect(oldAdminAccess).toBeTruthy();

    await request(server)
      .get("/api/v1/auth/me")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${oldAdminAccess}`])
      .expect(200);

    // Request password reset OTP for verified active ADMIN account
    const forgotAdminRes = await request(server)
      .post("/api/v1/auth/customer/password/forgot")
      .send({ email: "Owner.Admin@houseofmunch.in" })
      .expect(200);
    expect(forgotAdminRes.body.cooldownSeconds).toBe(60);
    expect(forgotAdminRes.body.message).toBe(unknownRes.body.message);
    expect(sentEmails).toHaveLength(emailsBeforeUnknown + 1);

    const adminResetEmail = sentEmails[sentEmails.length - 1]!;
    expect(adminResetEmail.toEmail).toBe("owner.admin@houseofmunch.in");
    expect(adminResetEmail.subject).toBe("Reset your House Of Munch password");
    const adminResetOtp = adminResetEmail.code;

    // Resend cooldown enforced for ADMIN too
    await request(server)
      .post("/api/v1/auth/customer/password/forgot")
      .send({ email: "owner.admin@houseofmunch.in" })
      .expect(429);

    // Customer cannot use Admin OTP against customer email or vice versa
    await request(server)
      .post("/api/v1/auth/customer/password/reset")
      .send({
        email: "regular.cust@example.in",
        code: adminResetOtp,
        newPassword: "HackPassword123!",
        confirmPassword: "HackPassword123!",
      })
      .expect(401);

    // Password reset succeeds with valid ADMIN reset OTP and preserves role & permissions
    await request(server)
      .post("/api/v1/auth/customer/password/reset")
      .send({
        email: "owner.admin@houseofmunch.in",
        code: adminResetOtp,
        newPassword: "NewOwnerAdminPass456!",
        confirmPassword: "NewOwnerAdminPass456!",
      })
      .expect(200);

    // Replay must fail
    await request(server)
      .post("/api/v1/auth/customer/password/reset")
      .send({
        email: "owner.admin@houseofmunch.in",
        code: adminResetOtp,
        newPassword: "AnotherAdminPass789!",
        confirmPassword: "AnotherAdminPass789!",
      })
      .expect(401);

    // Role and permissions remain untouched; no duplicate Admin created; single bcrypt $2b$12$ hash persisted
    const reloadedAdmin = await usersService.findByEmailWithPassword("owner.admin@houseofmunch.in");
    expect(String(reloadedAdmin?._id)).toBe(String(adminUser._id));
    expect(reloadedAdmin?.role).toBe(Role.ADMIN);
    expect(reloadedAdmin?.permissions).toEqual(originalPermissions);
    expect(reloadedAdmin?.passwordHash).toMatch(/^\$2[ab]\$12\$/);
    expect(reloadedAdmin?.passwordHash).toHaveLength(60);
    const newHashVerified = await passwordService.verify(
      "NewOwnerAdminPass456!",
      reloadedAdmin?.passwordHash,
    );
    expect(newHashVerified).toBe(true);
    expect(await usersService.countAdmins()).toBe(1);

    // Existing ADMIN session must be revoked immediately after password reset
    await request(server)
      .get("/api/v1/auth/me")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${oldAdminAccess}`])
      .expect(401);

    // Old ADMIN password rejected, new password accepted on /auth/admin/login, customer portal still rejects ADMIN
    await request(server)
      .post("/api/v1/auth/admin/login")
      .send({ email: "owner.admin@houseofmunch.in", password: "OwnerAdminPass123!" })
      .expect(401);

    await request(server)
      .post("/api/v1/auth/customer/login")
      .send({ email: "owner.admin@houseofmunch.in", password: "NewOwnerAdminPass456!" })
      .expect(401);

    await request(server)
      .post("/api/v1/auth/admin/login")
      .send({ email: "owner.admin@houseofmunch.in", password: "NewOwnerAdminPass456!" })
      .expect(200);

    // CUSTOMER resetting their own password cannot gain Admin access
    await request(server)
      .post("/api/v1/auth/customer/password/forgot")
      .send({ email: "regular.cust@example.in" })
      .expect(200);
    const custResetOtp = sentEmails[sentEmails.length - 1]!.code;
    await request(server)
      .post("/api/v1/auth/customer/password/reset")
      .send({
        email: "regular.cust@example.in",
        code: custResetOtp,
        newPassword: "CustomerNewPass456!",
        confirmPassword: "CustomerNewPass456!",
      })
      .expect(200);

    const reloadedCust = await usersService.findByEmail("regular.cust@example.in");
    expect(reloadedCust?.role).toBe(Role.CUSTOMER);
    await request(server)
      .post("/api/v1/auth/admin/login")
      .send({ email: "regular.cust@example.in", password: "CustomerNewPass456!" })
      .expect(401);
  });

  it("enforces staff login, RBAC guards, JWT refresh rotation, reuse detection & logout revocation", async () => {
    const server = app.getHttpServer();
    const usersService = app.get(UsersService);
    const passwordService = app.get(PasswordService);

    const adminHash = await passwordService.hash("AdminStrongPass123!");
    const managerHash = await passwordService.hash("ManagerStrongPass123!");
    const adminUser = await usersService.createStaffAccount({
      name: "Store Owner",
      email: "owner@houseofmunch.in",
      passwordHash: adminHash,
      role: Role.ADMIN,
    });
    const managerUser = await usersService.createStaffAccount({
      name: "Shift Manager",
      email: "manager@houseofmunch.in",
      passwordHash: managerHash,
      role: Role.MANAGER,
    });

    // Unauthenticated access -> 401
    await request(server).get("/api/v1/auth/me").expect(401);
    await request(server).get("/api/v1/auth/rbac/admin").expect(401);
    await request(server).post("/api/v1/admin/staff").send({}).expect(401);

    // Invalid staff password -> 401
    await request(server)
      .post("/api/v1/auth/admin/login")
      .send({ email: "owner@houseofmunch.in", password: "WrongPassword123!" })
      .expect(401);

    // Cross-role login attempt blocked
    await request(server)
      .post("/api/v1/auth/admin/login")
      .send({ email: "manager@houseofmunch.in", password: "ManagerStrongPass123!" })
      .expect(401);
    await request(server)
      .post("/api/v1/auth/manager/login")
      .send({ email: "owner@houseofmunch.in", password: "AdminStrongPass123!" })
      .expect(401);
    await request(server)
      .post("/api/v1/auth/customer/login")
      .send({ email: "owner@houseofmunch.in", password: "AdminStrongPass123!" })
      .expect(401);

    // Valid Admin login
    const adminLoginRes = await request(server)
      .post("/api/v1/auth/admin/login")
      .send({ email: "owner@houseofmunch.in", password: "AdminStrongPass123!" })
      .expect(200);

    expect(adminLoginRes.headers["access-control-allow-credentials"]).toBe("true");
    expect(adminLoginRes.body).toMatchObject({ name: "Store Owner", role: "admin" });
    expect(JSON.stringify(adminLoginRes.body)).not.toContain("passwordHash");

    const adminCookies = getSetCookies(adminLoginRes.headers["set-cookie"]);
    const adminAccess1 = extractCookie(adminCookies, "hom_access");
    const adminRefresh1 = extractCookie(adminCookies, "hom_refresh");
    expect(adminAccess1).toBeTruthy();
    expect(adminRefresh1).toBeTruthy();
    expect(sessionModel.items[0]?.tokenHash).not.toBe(adminRefresh1);

    // RBAC checks as Admin
    await request(server)
      .get("/api/v1/auth/rbac/admin")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${adminAccess1}`])
      .expect(200);
    await request(server)
      .get("/api/v1/auth/rbac/manager")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${adminAccess1}`])
      .expect(403);
    await request(server)
      .get("/api/v1/auth/rbac/customer")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${adminAccess1}`])
      .expect(403);

    // Refresh token rotation
    const refreshRes = await request(server)
      .post("/api/v1/auth/refresh")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_refresh=${adminRefresh1}`])
      .expect(200);
    const adminAccess2 = extractCookie(refreshRes.headers["set-cookie"], "hom_access");
    const adminRefresh2 = extractCookie(refreshRes.headers["set-cookie"], "hom_refresh");
    expect(adminRefresh2).not.toBe(adminRefresh1);

    // Refresh token reuse detection revokes entire family
    await request(server)
      .post("/api/v1/auth/refresh")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_refresh=${adminRefresh1}`])
      .expect(401);
    await request(server)
      .get("/api/v1/auth/me")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${adminAccess2}`])
      .expect(401);

    // Manager login + RBAC checks
    const mgrLoginRes = await request(server)
      .post("/api/v1/auth/manager/login")
      .send({ email: "manager@houseofmunch.in", password: "ManagerStrongPass123!" })
      .expect(200);
    const mgrAccess = extractCookie(mgrLoginRes.headers["set-cookie"], "hom_access");

    await request(server)
      .get("/api/v1/auth/rbac/manager")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${mgrAccess}`])
      .expect(200);
    await request(server)
      .get("/api/v1/auth/rbac/admin")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${mgrAccess}`])
      .expect(403);
    await request(server)
      .post("/api/v1/admin/staff")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${mgrAccess}`])
      .send({
        name: "Unauthorized Provision",
        email: "newstaff@houseofmunch.in",
        password: "StrongPassword123!",
        role: Role.ADMIN,
      })
      .expect(403);

    // Logout revokes session immediately
    await request(server)
      .post("/api/v1/auth/logout")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${mgrAccess}`])
      .expect(200);
    await request(server)
      .get("/api/v1/auth/me")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${mgrAccess}`])
      .expect(401);

    // Disabled account rejected with 403
    await usersService.setAccountStatus(String(managerUser._id), AccountStatus.DISABLED);
    await request(server)
      .post("/api/v1/auth/manager/login")
      .send({ email: "manager@houseofmunch.in", password: "ManagerStrongPass123!" })
      .expect(403);

    // Re-login as Admin -> provision new manager
    const freshAdminLogin = await request(server)
      .post("/api/v1/auth/admin/login")
      .send({ email: "owner@houseofmunch.in", password: "AdminStrongPass123!" })
      .expect(200);
    const freshAdminAccess = extractCookie(freshAdminLogin.headers["set-cookie"], "hom_access");

    const provisionRes = await request(server)
      .post("/api/v1/admin/staff")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [`hom_access=${freshAdminAccess}`])
      .send({
        name: "Second Manager",
        email: "second@houseofmunch.in",
        password: "StrongPassword123!",
        role: Role.MANAGER,
      })
      .expect(201);
    expect(provisionRes.body).toMatchObject({
      email: "second@houseofmunch.in",
      role: Role.MANAGER,
      status: AccountStatus.ACTIVE,
    });
    expect(String(adminUser._id)).toBeTruthy();
  });

  it("enforces per-IP rate limiting (429 Too Many Requests) on authentication endpoints", async () => {
    const server = app.getHttpServer();
    const usersService = app.get(UsersService);
    const passwordService = app.get(PasswordService);

    const adminHash = await passwordService.hash("AdminStrongPass123!");
    await usersService.createStaffAccount({
      name: "Rate Limit Owner",
      email: "ratelimit@houseofmunch.in",
      passwordHash: adminHash,
      role: Role.ADMIN,
    });

    for (let i = 0; i < 5; i++) {
      await request(server)
        .post("/api/v1/auth/admin/login")
        .send({ email: "ratelimit@houseofmunch.in", password: "WrongPassword123!" })
        .expect(401);
    }

    await request(server)
      .post("/api/v1/auth/admin/login")
      .send({ email: "ratelimit@houseofmunch.in", password: "WrongPassword123!" })
      .expect(429);
  });
});
