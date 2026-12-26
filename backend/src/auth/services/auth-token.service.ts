import { Injectable, InternalServerErrorException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { CookieOptions, Response } from "express";
import { Role } from "../../common/enums/role.enum";
import { CookieSameSite } from "../../config/env.validation";

export const ACCESS_COOKIE_NAME = "hom_access";
export const REFRESH_COOKIE_NAME = "hom_refresh";

export const JWT_ISSUER = "house-of-munch-api";
export const JWT_AUDIENCE = "house-of-munch-clients";

export interface AccessTokenPayload {
  sub: string;
  role: Role;
  sid: string;
  typ: "access";
}

export interface RefreshTokenPayload {
  sub: string;
  role: Role;
  sid: string;
  fam: string;
  typ: "refresh";
}

@Injectable()
export class AuthTokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private requireAccessSecret(): string {
    const secret = (this.configService.get<string>("auth.jwtAccessSecret") ?? "").trim();
    if (secret.length < 32) {
      throw new InternalServerErrorException("JWT access secret is not properly configured.");
    }
    return secret;
  }

  private requireRefreshSecret(): string {
    const access = this.requireAccessSecret();
    const secret = (this.configService.get<string>("auth.jwtRefreshSecret") ?? "").trim();
    if (secret.length < 32 || secret === access) {
      throw new InternalServerErrorException("JWT refresh secret is not properly configured.");
    }
    return secret;
  }

  getAccessTtlMs(): number {
    return this.configService.get<number>("auth.jwtAccessTtlMs") ?? 15 * 60_000;
  }

  getRefreshTtlMs(): number {
    return this.configService.get<number>("auth.jwtRefreshTtlMs") ?? 7 * 86_400_000;
  }

  async signAccessToken(payload: Omit<AccessTokenPayload, "typ">): Promise<string> {
    const secret = this.requireAccessSecret();
    return this.jwtService.signAsync(
      { ...payload, typ: "access" },
      {
        secret,
        expiresIn: Math.max(60, Math.floor(this.getAccessTtlMs() / 1000)),
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      },
    );
  }

  async signRefreshToken(payload: Omit<RefreshTokenPayload, "typ">): Promise<string> {
    const secret = this.requireRefreshSecret();
    return this.jwtService.signAsync(
      { ...payload, typ: "refresh" },
      {
        secret,
        expiresIn: Math.max(60, Math.floor(this.getRefreshTtlMs() / 1000)),
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      },
    );
  }

  async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    const secret = this.requireAccessSecret();
    try {
      const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret,
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      if (!payload || payload.typ !== "access" || !payload.sub || !payload.sid || !payload.role) {
        throw new UnauthorizedException("Invalid access token.");
      }
      return payload;
    } catch {
      throw new UnauthorizedException("Access token is invalid or expired.");
    }
  }

  async verifyRefreshToken(token: string): Promise<RefreshTokenPayload> {
    const secret = this.requireRefreshSecret();
    try {
      const payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(token, {
        secret,
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      if (
        !payload ||
        payload.typ !== "refresh" ||
        !payload.sub ||
        !payload.sid ||
        !payload.fam ||
        !payload.role
      ) {
        throw new UnauthorizedException("Invalid refresh token.");
      }
      return payload;
    } catch {
      throw new UnauthorizedException("Refresh token is invalid or expired.");
    }
  }

  private baseCookieOptions(path: string, maxAge?: number): CookieOptions {
    const secure = this.configService.get<boolean>("cookie.secure") ?? false;
    const sameSite = this.configService.get<CookieSameSite>("cookie.sameSite") ?? "lax";
    const domain = this.configService.get<string | undefined>("cookie.domain");

    return {
      httpOnly: true,
      secure,
      sameSite,
      path,
      ...(domain ? { domain } : {}),
      ...(maxAge !== undefined ? { maxAge } : {}),
    };
  }

  setSessionCookies(res: Response, accessToken: string, refreshToken: string): void {
    // Access cookie is scoped to "/" so HttpOnly auth works on both /api/v1/* REST and /socket.io/* realtime handshakes.
    res.cookie(ACCESS_COOKIE_NAME, accessToken, this.baseCookieOptions("/", this.getAccessTtlMs()));
    res.cookie(
      REFRESH_COOKIE_NAME,
      refreshToken,
      this.baseCookieOptions("/api/v1/auth", this.getRefreshTtlMs()),
    );
  }

  clearSessionCookies(res: Response): void {
    res.clearCookie(ACCESS_COOKIE_NAME, this.baseCookieOptions("/"));
    res.clearCookie(ACCESS_COOKIE_NAME, this.baseCookieOptions("/api/v1"));
    res.clearCookie(REFRESH_COOKIE_NAME, this.baseCookieOptions("/api/v1/auth"));
  }
}
