import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DEFAULT_ROLE_PERMISSIONS, Permission } from "../../common/enums/permission.enum";
import {
  AccountStatus,
  AppArea,
  Role,
  roleToAppArea,
  roleToDisplayLabel,
} from "../../common/enums/role.enum";
import { type SavedAddressRecord, UserDocument } from "../../users/schemas/user.schema";
import { UsersService } from "../../users/users.service";
import {
  ChangeStaffPasswordDto,
  CreateSavedAddressDto,
  CustomerRegisterDto,
  ResetPasswordDto,
  UpdateNotificationPreferencesDto,
  UpdateSavedAddressDto,
} from "../dto/auth.dto";
import {
  AccountDeletionService,
  type AccountDeletionRequestView,
} from "./account-deletion.service";
import { AuthTokenService } from "./auth-token.service";
import { OtpService } from "./otp.service";
import { PasswordService } from "./password.service";
import { IssuedTokens, SessionService } from "./session.service";

export interface NotificationPreferencesView {
  smsOptIn: boolean;
  whatsappOptIn: boolean;
  smsProviderConfigured: boolean;
  whatsappProviderConfigured: boolean;
  emailNotificationsActive: boolean;
  updatedAt?: string;
}

export interface SessionView {
  id: string;
  name: string;
  email: string;
  phone: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  role: AppArea;
  roleLabel: string;
  permissions: string[];
}

export const PASSWORD_RESET_ELIGIBLE_ROLES = new Set<Role>([Role.CUSTOMER, Role.ADMIN]);

function serializeSession(user: UserDocument): SessionView {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email ?? "",
    phone: user.phone ?? "",
    emailVerified: Boolean(user.emailVerified),
    phoneVerified: Boolean(user.phoneVerified),
    role: roleToAppArea(user.role),
    roleLabel: roleToDisplayLabel(user.role),
    permissions: [...(user.permissions ?? [])],
  };
}

function maskEmailForAudit(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.indexOf("@");
  if (at <= 1) return "***";
  return `${trimmed[0]}***${trimmed.slice(at)}`;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly passwordService: PasswordService,
    private readonly otpService: OtpService,
    private readonly sessionService: SessionService,
    private readonly tokenService: AuthTokenService,
    @Optional()
    private readonly configService?: ConfigService,
    @Optional()
    private readonly accountDeletionService?: AccountDeletionService,
  ) {}

  async registerCustomer(dto: CustomerRegisterDto): Promise<{ message: string; email: string }> {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException("Passwords do not match.");
    }

    this.otpService.assertEmailConfigured();
    const passwordHash = await this.passwordService.hash(dto.password);
    const { user, createdNew } = await this.usersService.registerOrRefreshPendingCustomerWithStatus(
      {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        passwordHash,
      },
    );

    try {
      await this.otpService.issueOtp(user.email!, user.name, "EMAIL_VERIFY");
    } catch (error) {
      if (createdNew) {
        await this.usersService.deletePendingUnverifiedById(String(user._id));
      }
      throw error;
    }
    return {
      message: "Verification OTP sent to your email address.",
      email: user.email!,
    };
  }

  async requestCustomerEmailOtp(email: string): Promise<{ message: string }> {
    this.otpService.assertEmailConfigured();
    const existing = await this.usersService.findByEmail(email);

    if (
      !existing ||
      existing.role !== Role.CUSTOMER ||
      existing.status !== AccountStatus.PENDING_VERIFICATION ||
      existing.emailVerified
    ) {
      return {
        message: "If your email address requires verification, a new OTP has been sent.",
      };
    }

    await this.otpService.issueOtp(existing.email!, existing.name, "EMAIL_VERIFY");
    return {
      message: "If your email address requires verification, a new OTP has been sent.",
    };
  }

  async verifyCustomerEmailOtp(
    email: string,
    code: string,
  ): Promise<{ session: SessionView; tokens: IssuedTokens }> {
    await this.otpService.verifyOtp(email, code, "EMAIL_VERIFY");

    const existing = await this.usersService.findByEmail(email);
    if (!existing || existing.role !== Role.CUSTOMER) {
      throw new UnauthorizedException("Customer account not found.");
    }

    if (existing.status === AccountStatus.DISABLED) {
      throw new ForbiddenException("This customer account is disabled.");
    }

    const activeUser = await this.usersService.markEmailVerifiedAndLogin(String(existing._id));
    if (!activeUser) {
      throw new UnauthorizedException("Unable to verify customer account.");
    }

    const tokens = await this.sessionService.createSession(activeUser);
    return {
      session: serializeSession(activeUser),
      tokens,
    };
  }

  async loginCustomer(
    email: string,
    password: string,
  ): Promise<{ session: SessionView; tokens: IssuedTokens }> {
    const user = await this.usersService.findByEmailWithPassword(email);
    const passwordMatches = await this.passwordService.verify(password, user?.passwordHash);

    if (!user || !passwordMatches || user.role !== Role.CUSTOMER) {
      this.logger.warn(
        `[SecurityAudit:LOGIN_FAILED] area=customer account=${maskEmailForAudit(email)}`,
      );
      throw new UnauthorizedException("Invalid email or password.");
    }

    if (!user.emailVerified || user.status === AccountStatus.PENDING_VERIFICATION) {
      this.logger.warn(
        `[SecurityAudit:LOGIN_BLOCKED] area=customer reason=unverified account=${maskEmailForAudit(email)}`,
      );
      throw new ForbiddenException("Please verify your email address via OTP before signing in.");
    }

    if (user.status !== AccountStatus.ACTIVE) {
      this.logger.warn(
        `[SecurityAudit:LOGIN_BLOCKED] area=customer reason=disabled account=${maskEmailForAudit(email)}`,
      );
      throw new ForbiddenException("This account is disabled.");
    }

    await this.usersService.updateLastLogin(String(user._id));
    const tokens = await this.sessionService.createSession(user);

    return {
      session: serializeSession(user),
      tokens,
    };
  }

  async requestCustomerPasswordReset(
    email: string,
  ): Promise<{ message: string; cooldownSeconds: number }> {
    this.otpService.assertEmailConfigured();
    const existing = await this.usersService.findByEmail(email);

    if (
      existing &&
      PASSWORD_RESET_ELIGIBLE_ROLES.has(existing.role) &&
      existing.emailVerified &&
      existing.status === AccountStatus.ACTIVE &&
      existing.email
    ) {
      await this.otpService.issueOtp(existing.email, existing.name, "PASSWORD_RESET");
    }

    const cooldownSeconds = this.configService?.get<number>("auth.otpResendCooldownSeconds") ?? 60;
    return {
      message:
        "If a verified account exists with this email address, a password reset code has been sent.",
      cooldownSeconds,
    };
  }

  async resetCustomerPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException("Passwords do not match.");
    }

    await this.otpService.verifyOtp(dto.email, dto.code, "PASSWORD_RESET");

    const user = await this.usersService.findByEmail(dto.email);
    if (
      !user ||
      !PASSWORD_RESET_ELIGIBLE_ROLES.has(user.role) ||
      !user.emailVerified ||
      user.status !== AccountStatus.ACTIVE
    ) {
      throw new ForbiddenException("This account is not eligible for password recovery.");
    }

    const passwordHash = await this.passwordService.hash(dto.newPassword);
    await this.usersService.updatePasswordHash(String(user._id), passwordHash);
    await this.sessionService.revokeAllUserSessions(String(user._id), "PASSWORD_RESET");

    return {
      message: "Password reset successful. Please sign in with your new password.",
    };
  }

  async loginStaff(
    email: string,
    password: string,
    expectedRole: Role.ADMIN | Role.MANAGER,
  ): Promise<{ session: SessionView; tokens: IssuedTokens }> {
    const user = await this.usersService.findByEmailWithPassword(email);
    const passwordMatches = await this.passwordService.verify(password, user?.passwordHash);

    if (!user || !passwordMatches || user.role !== expectedRole) {
      this.logger.warn(
        `[SecurityAudit:LOGIN_FAILED] area=${expectedRole.toLowerCase()} account=${maskEmailForAudit(email)}`,
      );
      throw new UnauthorizedException("Invalid email or password.");
    }

    if (user.status !== AccountStatus.ACTIVE) {
      this.logger.warn(
        `[SecurityAudit:LOGIN_BLOCKED] area=${expectedRole.toLowerCase()} reason=disabled account=${maskEmailForAudit(email)}`,
      );
      throw new ForbiddenException("This account is disabled.");
    }

    await this.usersService.updateLastLogin(String(user._id));
    const tokens = await this.sessionService.createSession(user);

    return {
      session: serializeSession(user),
      tokens,
    };
  }

  /**
   * Enforces Owner-only access for the native Android app without altering the User schema.
   * - Always requires Role.ADMIN and all three full Owner permissions.
   * - In production (`NODE_ENV=production`), `MOBILE_OWNER_ADMIN_ID` is MANDATORY and must
   *   match the authenticated user's MongoDB `_id` (never falls back to permission-only checks).
   * - In non-production environments, if `MOBILE_OWNER_ADMIN_ID` is set, it must also match `_id`.
   */
  /**
   * Public wrapper for controllers/guards to verify an already-authenticated user
   * satisfies Owner mobile eligibility (Role.ADMIN, full Owner permissions, and MOBILE_OWNER_ADMIN_ID).
   */
  assertAuthenticatedOwnerMobileEligible(user: {
    id: string;
    name: string;
    role: Role;
    permissions?: string[];
  }): void {
    this.assertOwnerMobileEligible({
      id: user.id,
      name: user.name,
      email: "",
      phone: "",
      emailVerified: true,
      phoneVerified: true,
      role:
        user.role === Role.ADMIN ? "admin" : user.role === Role.MANAGER ? "manager" : "customer",
      roleLabel: "Owner Account",
      permissions: user.permissions ?? [],
    });
  }

  private assertOwnerMobileEligible(session: SessionView): void {
    if (session.role !== "admin") {
      throw new ForbiddenException("Owner mobile access is restricted to the Owner Admin.");
    }
    const requiredOwnerPerms = DEFAULT_ROLE_PERMISSIONS[Role.ADMIN];
    const granted = new Set(session.permissions ?? []);
    const hasAllOwnerPermissions = requiredOwnerPerms.every((perm: Permission) =>
      granted.has(perm),
    );
    if (!hasAllOwnerPermissions) {
      throw new ForbiddenException("Owner mobile access requires full Owner Admin privileges.");
    }

    const nodeEnv = (
      process.env.NODE_ENV ??
      this.configService?.get<string>("nodeEnv") ??
      "development"
    )
      .trim()
      .toLowerCase();
    const pinnedOwnerId = (
      process.env.MOBILE_OWNER_ADMIN_ID ??
      this.configService?.get<string>("MOBILE_OWNER_ADMIN_ID") ??
      ""
    ).trim();

    if (nodeEnv === "production" && !pinnedOwnerId) {
      throw new ForbiddenException(
        "Owner mobile access is not configured on the server (MOBILE_OWNER_ADMIN_ID required).",
      );
    }

    if (pinnedOwnerId && session.id !== pinnedOwnerId) {
      throw new ForbiddenException("Owner mobile access is restricted to the designated Owner.");
    }
  }

  async loginOwnerMobile(
    email: string,
    password: string,
  ): Promise<{
    session: SessionView;
    accessToken: string;
    refreshToken: string;
    expiresInSeconds: number;
  }> {
    const normalizedEmail = email.trim().toLowerCase();
    const { session, tokens } = await this.loginStaff(normalizedEmail, password, Role.ADMIN);
    try {
      this.assertOwnerMobileEligible(session);
    } catch (error) {
      await this.sessionService.revokeSession(tokens.sessionId, "MOBILE_NON_OWNER_DENIED");
      throw error;
    }

    return {
      session,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresInSeconds: Math.max(60, Math.floor(this.tokenService.getAccessTtlMs() / 1000)),
    };
  }

  async refreshMobile(rawRefreshToken: string): Promise<{
    session: SessionView;
    accessToken: string;
    refreshToken: string;
    expiresInSeconds: number;
  }> {
    const { session, tokens } = await this.refresh(rawRefreshToken);
    try {
      this.assertOwnerMobileEligible(session);
    } catch (error) {
      await this.sessionService.revokeSession(tokens.sessionId, "MOBILE_NON_OWNER_DENIED");
      throw error;
    }

    return {
      session,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresInSeconds: Math.max(60, Math.floor(this.tokenService.getAccessTtlMs() / 1000)),
    };
  }

  async logoutMobile(rawRefreshToken?: string, sessionIdFromAccess?: string): Promise<void> {
    await this.logout(rawRefreshToken, sessionIdFromAccess);
  }

  async refresh(rawRefreshToken: string | undefined): Promise<{
    session: SessionView;
    tokens: IssuedTokens;
  }> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException("Refresh token missing.");
    }

    const { user, tokens } = await this.sessionService.rotateRefreshToken(rawRefreshToken);
    return {
      session: serializeSession(user),
      tokens,
    };
  }

  async logout(rawRefreshToken?: string, sessionIdFromAccess?: string): Promise<void> {
    if (sessionIdFromAccess) {
      await this.sessionService.revokeSession(sessionIdFromAccess, "LOGOUT");
    }

    if (rawRefreshToken) {
      try {
        const payload = await this.tokenService.verifyRefreshToken(rawRefreshToken);
        await this.sessionService.revokeSession(payload.sid, "LOGOUT");
      } catch {
        // Ignore invalid/expired refresh cookies during logout.
      }
    }
  }

  async getSessionForUser(userId: string): Promise<SessionView> {
    const user = await this.usersService.findById(userId);
    if (!user || user.status !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException("Account is unavailable.");
    }
    return serializeSession(user);
  }

  async probeOptionalSession(
    rawAccessToken?: string,
    rawRefreshToken?: string,
  ): Promise<{
    authenticated: boolean;
    session: SessionView | null;
    tokens?: IssuedTokens;
    clearCookies?: boolean;
  }> {
    if (rawAccessToken) {
      try {
        const payload = await this.tokenService.verifyAccessToken(rawAccessToken);
        const active = await this.sessionService.isSessionActive(payload.sid);
        if (active) {
          const user = await this.usersService.findById(payload.sub);
          if (user && user.status === AccountStatus.ACTIVE) {
            return { authenticated: true, session: serializeSession(user) };
          }
        }
      } catch {
        // Fall through to refresh cookie check when access token is expired or invalid.
      }
    }

    if (rawRefreshToken) {
      try {
        const { session, tokens } = await this.refresh(rawRefreshToken);
        return { authenticated: true, session, tokens };
      } catch {
        return { authenticated: false, session: null, clearCookies: true };
      }
    }

    return { authenticated: false, session: null };
  }

  async updateUserProfile(userId: string, rawName: string): Promise<SessionView> {
    const name = rawName.trim();
    if (!name) {
      throw new BadRequestException("Full name must not be empty.");
    }

    const existing = await this.usersService.findById(userId);
    if (!existing || existing.status !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException("Account is unavailable.");
    }

    const updated = await this.usersService.updateProfileName(userId, name);
    if (!updated) {
      throw new UnauthorizedException("Account is unavailable.");
    }

    return serializeSession(updated);
  }

  async requestCustomerAccountDeletion(
    userId: string,
    reason?: string,
  ): Promise<{ message: string; request: AccountDeletionRequestView }> {
    if (!this.accountDeletionService) {
      throw new ForbiddenException("Account deletion request service is unavailable.");
    }
    return this.accountDeletionService.submitDeletionRequest(userId, reason);
  }

  async getCustomerAccountDeletionRequest(
    userId: string,
  ): Promise<{ request: AccountDeletionRequestView | null }> {
    if (!this.accountDeletionService) {
      return { request: null };
    }
    const request = await this.accountDeletionService.getCustomerLatestDeletionRequest(userId);
    return { request };
  }

  async changeStaffPassword(
    userId: string,
    dto: ChangeStaffPasswordDto,
  ): Promise<{ message: string }> {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException("New password and confirmation do not match.");
    }
    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException("New password must differ from current password.");
    }

    const user = await this.usersService.findByIdWithPassword(userId);
    if (!user || user.status !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException("Account is unavailable.");
    }
    if (user.role !== Role.ADMIN && user.role !== Role.MANAGER) {
      throw new ForbiddenException("Staff password updates are restricted to Admin and Manager.");
    }

    const validCurrent = await this.passwordService.verify(dto.currentPassword, user.passwordHash);
    if (!validCurrent) {
      throw new UnauthorizedException("Current password is incorrect.");
    }

    const nextHash = await this.passwordService.hash(dto.newPassword);
    await this.usersService.updatePasswordHash(userId, nextHash);
    await this.sessionService.revokeAllUserSessions(userId, "PASSWORD_CHANGED", user.role);

    return {
      message:
        "Password updated and active sessions revoked. Please sign in with your new password.",
    };
  }

  async listCustomerAddresses(userId: string): Promise<SavedAddressRecord[]> {
    return this.usersService.listCustomerAddresses(userId);
  }

  async createCustomerAddress(
    userId: string,
    dto: CreateSavedAddressDto,
  ): Promise<SavedAddressRecord[]> {
    return this.usersService.createCustomerAddress(userId, dto);
  }

  async updateCustomerAddress(
    userId: string,
    addressId: string,
    dto: UpdateSavedAddressDto,
  ): Promise<SavedAddressRecord[]> {
    return this.usersService.updateCustomerAddress(userId, addressId, dto);
  }

  async deleteCustomerAddress(userId: string, addressId: string): Promise<SavedAddressRecord[]> {
    return this.usersService.deleteCustomerAddress(userId, addressId);
  }

  private buildNotificationPreferencesView(prefs: {
    smsOptIn: boolean;
    whatsappOptIn: boolean;
    updatedAt?: Date;
  }): NotificationPreferencesView {
    const smsProvider = (this.configService?.get<string>("sms.provider") ?? "").trim();
    const smsApiKey = (this.configService?.get<string>("sms.apiKey") ?? "").trim();
    const whatsappProvider = (this.configService?.get<string>("whatsapp.provider") ?? "").trim();
    const whatsappApiKey = (this.configService?.get<string>("whatsapp.apiKey") ?? "").trim();
    const whatsappPhoneId = (
      this.configService?.get<string>("whatsapp.phoneNumberId") ?? ""
    ).trim();

    return {
      smsOptIn: Boolean(prefs.smsOptIn),
      whatsappOptIn: Boolean(prefs.whatsappOptIn),
      smsProviderConfigured: smsProvider.length > 0 && smsApiKey.length > 0,
      whatsappProviderConfigured:
        whatsappProvider.length > 0 && whatsappApiKey.length > 0 && whatsappPhoneId.length > 0,
      emailNotificationsActive: Boolean(
        (this.configService?.get<string>("email.brevoApiKey") ?? "").trim() &&
        (this.configService?.get<string>("email.brevoSenderEmail") ?? "").trim(),
      ),
      ...(prefs.updatedAt ? { updatedAt: prefs.updatedAt.toISOString() } : {}),
    };
  }

  async getCustomerNotificationPreferences(userId: string): Promise<NotificationPreferencesView> {
    const prefs = await this.usersService.getCustomerNotificationPreferences(userId);
    return this.buildNotificationPreferencesView(prefs);
  }

  async updateCustomerNotificationPreferences(
    userId: string,
    dto: UpdateNotificationPreferencesDto,
  ): Promise<NotificationPreferencesView> {
    const prefs = await this.usersService.updateCustomerNotificationPreferences(userId, dto);
    return this.buildNotificationPreferencesView(prefs);
  }
}
