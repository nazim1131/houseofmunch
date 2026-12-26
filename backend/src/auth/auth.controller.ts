import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Request, Response } from "express";
import { Permission } from "../common/enums/permission.enum";
import { Role } from "../common/enums/role.enum";
import type { SavedAddressRecord } from "../users/schemas/user.schema";
import { AuthenticatedUser, CurrentUser, Permissions, Roles } from "./decorators/auth.decorators";
import {
  ChangeStaffPasswordDto,
  CreateSavedAddressDto,
  CustomerEmailOtpRequestDto,
  CustomerEmailOtpVerifyDto,
  CustomerLoginDto,
  CustomerRegisterDto,
  ForgotPasswordDto,
  MobileLogoutDto,
  MobileRefreshDto,
  ResetPasswordDto,
  StaffLoginDto,
  SubmitAccountDeletionRequestDto,
  UpdateNotificationPreferencesDto,
  UpdateProfileDto,
  UpdateSavedAddressDto,
} from "./dto/auth.dto";
import { JwtAuthGuard, PermissionsGuard, RolesGuard } from "./guards/auth.guards";
import {
  ACCESS_COOKIE_NAME,
  AuthTokenService,
  REFRESH_COOKIE_NAME,
} from "./services/auth-token.service";
import {
  AuthService,
  type NotificationPreferencesView,
  SessionView,
} from "./services/auth.service";

@ApiTags("Auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly tokenService: AuthTokenService,
  ) {}

  @Post("customer/register")
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: "Register customer account and send verification OTP via email" })
  @ApiResponse({ status: 201, description: "Pending account created and email OTP sent." })
  @ApiResponse({ status: 400, description: "Validation failed or passwords mismatch." })
  @ApiResponse({ status: 409, description: "Email or mobile number already registered." })
  @ApiResponse({ status: 429, description: "Too many OTP requests / cooldown active." })
  @ApiResponse({ status: 503, description: "Email provider unavailable." })
  async registerCustomer(
    @Body() dto: CustomerRegisterDto,
  ): Promise<{ message: string; email: string }> {
    return this.authService.registerCustomer(dto);
  }

  @Post("customer/otp/request")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: "Resend customer email verification OTP" })
  @ApiResponse({ status: 200, description: "Generic confirmation without account enumeration." })
  @ApiResponse({ status: 429, description: "Cooldown or rate limit exceeded." })
  @ApiResponse({ status: 503, description: "Email provider unavailable." })
  async requestCustomerEmailOtp(
    @Body() dto: CustomerEmailOtpRequestDto,
  ): Promise<{ message: string }> {
    return this.authService.requestCustomerEmailOtp(dto.email);
  }

  @Post("customer/otp/verify")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: "Verify customer email OTP, activate account, and issue cookies" })
  @ApiResponse({ status: 200, description: "Customer email verified and session issued." })
  @ApiResponse({ status: 401, description: "Invalid, expired, or replayed OTP." })
  @ApiResponse({ status: 429, description: "Maximum OTP verification attempts exceeded." })
  async verifyCustomerEmailOtp(
    @Body() dto: CustomerEmailOtpVerifyDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionView> {
    const { session, tokens } = await this.authService.verifyCustomerEmailOtp(dto.email, dto.code);
    this.tokenService.setSessionCookies(res, tokens.accessToken, tokens.refreshToken);
    return session;
  }

  @Post("customer/login")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: "Authenticate verified customer via email and password" })
  @ApiResponse({ status: 200, description: "Customer signed in with HttpOnly session cookies." })
  @ApiResponse({ status: 401, description: "Invalid email or password." })
  @ApiResponse({ status: 403, description: "Email unverified or account disabled." })
  async loginCustomer(
    @Body() dto: CustomerLoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionView> {
    const { session, tokens } = await this.authService.loginCustomer(dto.email, dto.password);
    this.tokenService.setSessionCookies(res, tokens.accessToken, tokens.refreshToken);
    return session;
  }

  @Post("customer/password/forgot")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: "Request a customer password reset OTP via email" })
  @ApiResponse({ status: 200, description: "Generic confirmation without account enumeration." })
  @ApiResponse({ status: 429, description: "Cooldown or rate limit exceeded." })
  @ApiResponse({ status: 503, description: "Email provider unavailable." })
  async forgotCustomerPassword(
    @Body() dto: ForgotPasswordDto,
  ): Promise<{ message: string; cooldownSeconds: number }> {
    return this.authService.requestCustomerPasswordReset(dto.email);
  }

  @Post("customer/password/reset")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: "Verify reset code, update password, and revoke active sessions" })
  @ApiResponse({ status: 200, description: "Password reset and existing sessions revoked." })
  @ApiResponse({ status: 400, description: "Validation failed or passwords mismatch." })
  @ApiResponse({ status: 401, description: "Invalid or expired reset code." })
  @ApiResponse({ status: 403, description: "Unverified or disabled account." })
  async resetCustomerPassword(@Body() dto: ResetPasswordDto): Promise<{ message: string }> {
    return this.authService.resetCustomerPassword(dto);
  }

  @Post("admin/login")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: "Authenticate Owner Admin via email and password" })
  async loginAdmin(
    @Body() dto: StaffLoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionView> {
    const { session, tokens } = await this.authService.loginStaff(
      dto.email,
      dto.password,
      Role.ADMIN,
    );
    this.tokenService.setSessionCookies(res, tokens.accessToken, tokens.refreshToken);
    return session;
  }

  @Post("admin/mobile/login")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary:
      "Authenticate Owner Admin for the native Android app (returns JSON tokens, no cookies)",
  })
  @ApiResponse({ status: 200, description: "Owner session and JWT token pair returned as JSON." })
  @ApiResponse({ status: 401, description: "Invalid email or password." })
  @ApiResponse({ status: 403, description: "Account disabled or not authorized as Owner." })
  async loginAdminMobile(@Body() dto: StaffLoginDto): Promise<{
    session: SessionView;
    accessToken: string;
    refreshToken: string;
    expiresInSeconds: number;
  }> {
    return this.authService.loginOwnerMobile(dto.email, dto.password);
  }

  @Post("mobile/refresh")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: "Rotate Owner mobile refresh token and issue a new JSON token pair (no cookies)",
  })
  @ApiResponse({ status: 200, description: "Rotated Owner session and JWT token pair." })
  @ApiResponse({ status: 401, description: "Invalid, expired, revoked, or reused refresh token." })
  @ApiResponse({ status: 403, description: "Account not authorized as Owner." })
  async refreshMobile(@Body() dto: MobileRefreshDto): Promise<{
    session: SessionView;
    accessToken: string;
    refreshToken: string;
    expiresInSeconds: number;
  }> {
    return this.authService.refreshMobile(dto.refreshToken);
  }

  @Post("mobile/logout")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Revoke Owner mobile refresh session without touching web cookies" })
  async logoutMobile(
    @Req() req: Request,
    @Body() dto?: MobileLogoutDto,
  ): Promise<{ message: string }> {
    let sessionIdFromAccess: string | undefined;
    const authHeader = req.headers.authorization;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      if (token) {
        try {
          const verified = await this.tokenService.verifyAccessToken(token);
          sessionIdFromAccess = verified.sid;
        } catch {
          // Proceed with refresh token revocation even if access token is expired.
        }
      }
    }

    await this.authService.logoutMobile(dto?.refreshToken, sessionIdFromAccess);
    return { message: "Signed out successfully." };
  }

  @Post("manager/login")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: "Authenticate Shift Manager via email and password" })
  async loginManager(
    @Body() dto: StaffLoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionView> {
    const { session, tokens } = await this.authService.loginStaff(
      dto.email,
      dto.password,
      Role.MANAGER,
    );
    this.tokenService.setSessionCookies(res, tokens.accessToken, tokens.refreshToken);
    return session;
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: "Rotate refresh token cookie and issue fresh session cookies" })
  async refresh(
    @Req() req: Request & { cookies?: Record<string, string | undefined> },
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionView> {
    const refreshCookie = req.cookies?.[REFRESH_COOKIE_NAME];
    try {
      const { session, tokens } = await this.authService.refresh(refreshCookie);
      this.tokenService.setSessionCookies(res, tokens.accessToken, tokens.refreshToken);
      return session;
    } catch (error) {
      this.tokenService.clearSessionCookies(res);
      throw error;
    }
  }

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Revoke current session and clear HttpOnly cookies" })
  async logout(
    @Req() req: Request & { cookies?: Record<string, string | undefined> },
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ message: string }> {
    const accessCookie = req.cookies?.[ACCESS_COOKIE_NAME];
    const refreshCookie = req.cookies?.[REFRESH_COOKIE_NAME];
    let sessionIdFromAccess: string | undefined;

    if (accessCookie) {
      try {
        const verified = await this.tokenService.verifyAccessToken(accessCookie);
        sessionIdFromAccess = verified.sid;
      } catch {
        // Proceed with refresh token revocation & cookie clearing.
      }
    }

    await this.authService.logout(refreshCookie, sessionIdFromAccess);
    this.tokenService.clearSessionCookies(res);
    return { message: "Signed out successfully." };
  }

  @Get("session")
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ApiOperation({ summary: "Check optional authenticated session without returning HTTP 401" })
  async getOptionalSession(
    @Req() req: Request & { cookies?: Record<string, string | undefined> },
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ authenticated: boolean; session: SessionView | null }> {
    const result = await this.authService.probeOptionalSession(
      req.cookies?.[ACCESS_COOKIE_NAME],
      req.cookies?.[REFRESH_COOKIE_NAME],
    );
    if (result.tokens) {
      this.tokenService.setSessionCookies(
        res,
        result.tokens.accessToken,
        result.tokens.refreshToken,
      );
    } else if (result.clearCookies) {
      this.tokenService.clearSessionCookies(res);
    }
    return { authenticated: result.authenticated, session: result.session };
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Return currently authenticated user session" })
  async getMe(@CurrentUser() user: AuthenticatedUser): Promise<SessionView> {
    return this.authService.getSessionForUser(user.id);
  }

  @Patch("me")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update currently authenticated user profile" })
  @ApiResponse({ status: 200, description: "Updated authenticated user session returned." })
  @ApiResponse({ status: 400, description: "Invalid profile payload." })
  @ApiResponse({ status: 401, description: "Authentication required." })
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ): Promise<SessionView> {
    return this.authService.updateUserProfile(user.id, dto.name);
  }

  @Get("account/delete-request")
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(Role.CUSTOMER)
  @Permissions(Permission.CUSTOMER_ACCOUNT_DELETE)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get authenticated customer's latest account deletion request status" })
  async getCustomerDeletionRequest(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getCustomerAccountDeletionRequest(user.id);
  }

  @Post("account/delete-request")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(Role.CUSTOMER)
  @Permissions(Permission.CUSTOMER_ACCOUNT_DELETE)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Submit a persistent account deletion request for Owner Admin approval",
  })
  async deleteCustomerAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto?: SubmitAccountDeletionRequestDto,
  ) {
    return this.authService.requestCustomerAccountDeletion(user.id, dto?.reason);
  }

  @Post("staff/password/change")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Change password for authenticated Admin or Manager and revoke existing sessions",
  })
  async changeStaffPassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangeStaffPasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ message: string }> {
    const result = await this.authService.changeStaffPassword(user.id, dto);
    this.tokenService.clearSessionCookies(res);
    return result;
  }

  @Get("me/addresses")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: "List customer's persisted delivery addresses" })
  async listMyAddresses(@CurrentUser() user: AuthenticatedUser): Promise<SavedAddressRecord[]> {
    return this.authService.listCustomerAddresses(user.id);
  }

  @Post("me/addresses")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Save a new delivery address to the customer profile" })
  async createMyAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSavedAddressDto,
  ): Promise<SavedAddressRecord[]> {
    return this.authService.createCustomerAddress(user.id, dto);
  }

  @Patch("me/addresses/:addressId")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update an owned customer saved delivery address" })
  async updateMyAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Param("addressId") addressId: string,
    @Body() dto: UpdateSavedAddressDto,
  ): Promise<SavedAddressRecord[]> {
    return this.authService.updateCustomerAddress(user.id, addressId, dto);
  }

  @Delete("me/addresses/:addressId")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Delete an owned customer saved delivery address" })
  async deleteMyAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Param("addressId") addressId: string,
  ): Promise<SavedAddressRecord[]> {
    return this.authService.deleteCustomerAddress(user.id, addressId);
  }

  @Get("me/notification-preferences")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get customer's persisted notification consent preferences" })
  async getNotificationPreferences(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<NotificationPreferencesView> {
    return this.authService.getCustomerNotificationPreferences(user.id);
  }

  @Patch("me/notification-preferences")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update customer's SMS and WhatsApp opt-in consent preferences" })
  async updateNotificationPreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateNotificationPreferencesDto,
  ): Promise<NotificationPreferencesView> {
    return this.authService.updateCustomerNotificationPreferences(user.id, dto);
  }
}
