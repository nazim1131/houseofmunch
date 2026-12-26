import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Post,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { AuthenticatedUser, CurrentUser, Roles } from "../auth/decorators/auth.decorators";
import { JwtAuthGuard, RolesGuard } from "../auth/guards/auth.guards";
import { AuthService } from "../auth/services/auth.service";
import { Role } from "../common/enums/role.enum";
import { FcmProviderService } from "./fcm-provider.service";
import { type DevicePushTokenView, PushTokensService } from "./push-tokens.service";

export class RegisterPushTokenDto {
  @IsString()
  @MinLength(20)
  @MaxLength(512)
  token!: string;

  @IsOptional()
  @IsIn(["android"])
  platform?: "android";

  @IsOptional()
  @IsString()
  @MaxLength(140)
  deviceId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  deviceName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  appVersion?: string;
}

export class RemovePushTokenDto {
  @IsString()
  @MinLength(20)
  @MaxLength(512)
  token!: string;
}

@ApiTags("Owner Mobile Push Tokens")
@ApiBearerAuth("access-token")
@Controller("notifications/push-token")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class PushTokensController {
  constructor(
    private readonly authService: AuthService,
    private readonly pushTokensService: PushTokensService,
    private readonly fcmProvider: FcmProviderService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Register or refresh Owner Android FCM device token" })
  @ApiResponse({ status: 200, description: "Push token registered" })
  async registerToken(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RegisterPushTokenDto,
  ): Promise<DevicePushTokenView> {
    this.authService.assertAuthenticatedOwnerMobileEligible(user);
    return this.pushTokensService.registerOwnerToken({
      userId: user.id,
      token: dto.token,
      platform: dto.platform ?? "android",
      deviceId: dto.deviceId,
      deviceName: dto.deviceName,
      appVersion: dto.appVersion,
    });
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Deactivate Owner Android FCM device token on logout" })
  @ApiResponse({ status: 200, description: "Push token deactivated" })
  async removeToken(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RemovePushTokenDto,
  ): Promise<{ deactivated: boolean }> {
    this.authService.assertAuthenticatedOwnerMobileEligible(user);
    return this.pushTokensService.deactivateOwnerToken(user.id, dto.token);
  }

  @Post("test")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiOperation({ summary: "Send a rate-limited test FCM alert to active Owner devices" })
  @ApiResponse({ status: 200, description: "Test push dispatch summary" })
  async sendTestAlert(@CurrentUser() user: AuthenticatedUser): Promise<{
    sentCount: number;
    failureCount: number;
    invalidTokensDeactivated: number;
  }> {
    this.authService.assertAuthenticatedOwnerMobileEligible(user);
    if (!this.fcmProvider.isConfigured()) {
      throw new ServiceUnavailableException(
        "Firebase Cloud Messaging is not configured on the backend.",
      );
    }

    const tokens = await this.pushTokensService.listActiveOwnerTokens(user.id);
    if (tokens.length === 0) {
      return { sentCount: 0, failureCount: 0, invalidTokensDeactivated: 0 };
    }

    const result = await this.fcmProvider.sendOrderAlert(tokens, {
      type: "TEST_ALERT",
      orderId: "test-alert",
      orderNumber: "TEST-ALERT",
      totalRupees: 0,
      customerName: user.name,
      status: "PENDING_ACCEPTANCE",
    });

    const deactivated =
      result.invalidTokens.length > 0
        ? await this.pushTokensService.deactivateInvalidTokens(result.invalidTokens)
        : 0;

    return {
      sentCount: result.successCount,
      failureCount: result.failureCount,
      invalidTokensDeactivated: deactivated,
    };
  }
}
