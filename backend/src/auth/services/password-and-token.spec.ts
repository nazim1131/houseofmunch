import { InternalServerErrorException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { Role } from "../../common/enums/role.enum";
import { AuthTokenService } from "./auth-token.service";
import { PasswordService } from "./password.service";

describe("PasswordService & AuthTokenService", () => {
  const accessSecret = "a".repeat(64);
  const refreshSecret = "b".repeat(64);

  it("hashes passwords with bcrypt work factor >= 12 and verifies correctly", async () => {
    const passwordService = new PasswordService();
    const hash = await passwordService.hash("StrongOwnerPass123!");

    expect(hash).toMatch(/^\$2[aby]\$12\$/);
    expect(hash).not.toContain("StrongOwnerPass123!");
    await expect(passwordService.verify("StrongOwnerPass123!", hash)).resolves.toBe(true);
    await expect(passwordService.verify("WrongPass123!", hash)).resolves.toBe(false);
    await expect(passwordService.verify("WrongPass123!", undefined)).resolves.toBe(false);
  });

  it("fails closed when JWT secrets are unconfigured or non-distinct", async () => {
    const tokenService = new AuthTokenService(
      new JwtService({}),
      new ConfigService({ auth: { jwtAccessSecret: "", jwtRefreshSecret: "" } }),
    );

    await expect(
      tokenService.signAccessToken({ sub: "u1", role: Role.CUSTOMER, sid: "s1" }),
    ).rejects.toThrow(InternalServerErrorException);

    const sameSecretService = new AuthTokenService(
      new JwtService({}),
      new ConfigService({
        auth: { jwtAccessSecret: accessSecret, jwtRefreshSecret: accessSecret },
      }),
    );

    await expect(
      sameSecretService.signRefreshToken({ sub: "u1", role: Role.CUSTOMER, sid: "s1", fam: "f1" }),
    ).rejects.toThrow(InternalServerErrorException);
  });

  it("validates JWT issuer, audience, secret separation, and token type", async () => {
    const tokenService = new AuthTokenService(
      new JwtService({}),
      new ConfigService({
        auth: {
          jwtAccessSecret: accessSecret,
          jwtRefreshSecret: refreshSecret,
          jwtAccessTtlMs: 900_000,
          jwtRefreshTtlMs: 604_800_000,
        },
        cookie: { secure: false, sameSite: "lax" },
      }),
    );

    const access = await tokenService.signAccessToken({
      sub: "u1",
      role: Role.ADMIN,
      sid: "s1",
    });
    const refresh = await tokenService.signRefreshToken({
      sub: "u1",
      role: Role.ADMIN,
      sid: "s1",
      fam: "f1",
    });

    const decodedAccess = await tokenService.verifyAccessToken(access);
    expect(decodedAccess).toMatchObject({ sub: "u1", role: Role.ADMIN, sid: "s1", typ: "access" });

    // Cross-token misuse must be rejected
    await expect(tokenService.verifyAccessToken(refresh)).rejects.toThrow(UnauthorizedException);
    await expect(tokenService.verifyRefreshToken(access)).rejects.toThrow(UnauthorizedException);
    await expect(tokenService.verifyAccessToken(`${access}tamper`)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
