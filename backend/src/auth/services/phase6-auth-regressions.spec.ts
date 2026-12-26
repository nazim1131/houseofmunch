import { BadRequestException, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { AccountStatus, Role } from "../../common/enums/role.enum";
import { AuthTokenService, ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME } from "./auth-token.service";
import { AuthService } from "./auth.service";
import { OtpService } from "./otp.service";
import { PasswordService } from "./password.service";

describe("Phase 6 Auth & Cookie Regressions (BUG-02, BUG-19, BUG-21)", () => {
  it("rolls back newly created pending customer when registration OTP email delivery fails (BUG-02)", async () => {
    const usersService = {
      registerOrRefreshPendingCustomerWithStatus: jest.fn().mockResolvedValue({
        createdNew: true,
        user: {
          _id: "pending-user-1",
          name: "Test Customer",
          email: "new.customer@example.com",
          phone: "+919876543210",
          role: Role.CUSTOMER,
          accountStatus: AccountStatus.PENDING_VERIFICATION,
          emailVerified: false,
          phoneVerified: false,
        },
      }),
      deletePendingUnverifiedById: jest.fn().mockResolvedValue(true),
    };
    const otpService = {
      assertEmailConfigured: jest.fn(),
      issueOtp: jest
        .fn()
        .mockRejectedValue(
          new ServiceUnavailableException("Email delivery service is currently unavailable."),
        ),
    };
    const authService = new AuthService(
      usersService as never,
      new PasswordService(),
      otpService as never,
      {} as never,
      {} as never,
      new ConfigService({}),
    );

    await expect(
      authService.registerCustomer({
        name: "Test Customer",
        email: "new.customer@example.com",
        phone: "9876543210",
        password: "StrongPassword123!",
        confirmPassword: "StrongPassword123!",
      }),
    ).rejects.toThrow(ServiceUnavailableException);

    expect(usersService.deletePendingUnverifiedById).toHaveBeenCalledTimes(1);
    expect(usersService.deletePendingUnverifiedById).toHaveBeenCalledWith("pending-user-1");
  });

  it("does not delete pre-existing pending account when resend OTP fails (BUG-02)", async () => {
    const usersService = {
      registerOrRefreshPendingCustomerWithStatus: jest.fn().mockResolvedValue({
        createdNew: false,
        user: {
          _id: "existing-pending-user",
          name: "Existing Pending",
          email: "existing@example.com",
          phone: "+919876543210",
          role: Role.CUSTOMER,
          accountStatus: AccountStatus.PENDING_VERIFICATION,
          emailVerified: false,
          phoneVerified: false,
        },
      }),
      deletePendingUnverifiedById: jest.fn(),
    };
    const otpService = {
      assertEmailConfigured: jest.fn(),
      issueOtp: jest
        .fn()
        .mockRejectedValue(
          new ServiceUnavailableException("Email delivery service is currently unavailable."),
        ),
    };
    const authService = new AuthService(
      usersService as never,
      new PasswordService(),
      otpService as never,
      {} as never,
      {} as never,
      new ConfigService({}),
    );

    await expect(
      authService.registerCustomer({
        name: "Existing Pending",
        email: "existing@example.com",
        phone: "9876543210",
        password: "StrongPassword123!",
        confirmPassword: "StrongPassword123!",
      }),
    ).rejects.toThrow(ServiceUnavailableException);

    expect(usersService.deletePendingUnverifiedById).not.toHaveBeenCalled();
  });

  it("deletes newly created OTP challenge document when Brevo email send fails (BUG-02)", async () => {
    const deleteOneExec = jest.fn().mockResolvedValue({ deletedCount: 1 });
    const deleteOne = jest.fn().mockReturnValue({ exec: deleteOneExec });
    const otpModel = {
      findOne: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(null),
        }),
      }),
      countDocuments: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(0),
      }),
      updateMany: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({ modifiedCount: 0 }),
      }),
      create: jest.fn().mockResolvedValue({ _id: "challenge-1" }),
      deleteOne,
    };
    const emailService = {
      isConfigured: jest.fn().mockReturnValue(true),
      sendVerificationOtp: jest
        .fn()
        .mockRejectedValue(new ServiceUnavailableException("Brevo blocked")),
    };
    const otpService = new OtpService(
      otpModel as never,
      new ConfigService({ auth: { jwtAccessSecret: "a".repeat(64) } }),
      emailService as never,
    );

    await expect(
      otpService.issueOtp("user@example.com", "Test User", "EMAIL_VERIFY"),
    ).rejects.toThrow(ServiceUnavailableException);
    expect(deleteOne).toHaveBeenCalledWith({ _id: "challenge-1" });
  });

  it("rejects mismatched confirmPassword in registerCustomer before DB writes", async () => {
    const usersService = { registerOrRefreshPendingCustomerWithStatus: jest.fn() };
    const authService = new AuthService(
      usersService as never,
      new PasswordService(),
      {} as never,
      {} as never,
      {} as never,
      new ConfigService({}),
    );

    await expect(
      authService.registerCustomer({
        name: "Test",
        email: "t@example.com",
        phone: "9876543210",
        password: "Password123!",
        confirmPassword: "DifferentPassword123!",
      }),
    ).rejects.toThrow(BadRequestException);
    expect(usersService.registerOrRefreshPendingCustomerWithStatus).not.toHaveBeenCalled();
  });

  it("probes optional session cleanly without throwing when unauthenticated (BUG-19)", async () => {
    const tokenService = new AuthTokenService(
      new JwtService({}),
      new ConfigService({
        auth: {
          jwtAccessSecret: "a".repeat(64),
          jwtRefreshSecret: "b".repeat(64),
          jwtAccessTtlMs: 900_000,
          jwtRefreshTtlMs: 604_800_000,
        },
        cookie: { secure: false, sameSite: "lax" },
      }),
    );
    const authService = new AuthService(
      {} as never,
      new PasswordService(),
      {} as never,
      {} as never,
      tokenService,
      new ConfigService({}),
    );

    await expect(authService.probeOptionalSession(undefined)).resolves.toEqual({
      authenticated: false,
      session: null,
    });
    await expect(authService.probeOptionalSession("invalid.jwt.token")).resolves.toEqual({
      authenticated: false,
      session: null,
    });
  });

  it("scopes access cookie to path '/' so Socket.IO receives it while keeping refresh on '/api/v1/auth' (BUG-21)", () => {
    const tokenService = new AuthTokenService(
      new JwtService({}),
      new ConfigService({
        auth: {
          jwtAccessSecret: "a".repeat(64),
          jwtRefreshSecret: "b".repeat(64),
          jwtAccessTtlMs: 900_000,
          jwtRefreshTtlMs: 604_800_000,
        },
        cookie: { secure: false, sameSite: "lax" },
      }),
    );
    const cookiesSet: Array<{ name: string; options: Record<string, unknown> }> = [];
    const cookiesCleared: Array<{ name: string; options: Record<string, unknown> }> = [];
    const res = {
      cookie: jest.fn((name: string, _val: string, options: Record<string, unknown>) => {
        cookiesSet.push({ name, options });
      }),
      clearCookie: jest.fn((name: string, options: Record<string, unknown>) => {
        cookiesCleared.push({ name, options });
      }),
    };

    tokenService.setSessionCookies(res as never, "acc", "ref");

    expect(cookiesSet.find((c) => c.name === ACCESS_COOKIE_NAME)?.options).toMatchObject({
      path: "/",
      httpOnly: true,
    });
    expect(cookiesSet.find((c) => c.name === REFRESH_COOKIE_NAME)?.options).toMatchObject({
      path: "/api/v1/auth",
      httpOnly: true,
    });

    tokenService.clearSessionCookies(res as never);
    const clearedAccessPaths = cookiesCleared
      .filter((c) => c.name === ACCESS_COOKIE_NAME)
      .map((c) => c.options.path);
    expect(clearedAccessPaths).toEqual(expect.arrayContaining(["/", "/api/v1"]));
  });
});
