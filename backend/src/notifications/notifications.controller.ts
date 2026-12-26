import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { AuthenticatedUser, CurrentUser } from "../auth/decorators/auth.decorators";
import { JwtAuthGuard } from "../auth/guards/auth.guards";
import {
  InAppNotificationsService,
  type InAppNotificationView,
  type PaginatedInAppNotificationsView,
} from "./in-app-notifications.service";

class ListNotificationsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  filter?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

class MarkNotificationReadDto {
  @IsOptional()
  @IsBoolean()
  read?: boolean;
}

@ApiTags("In-App Notifications")
@ApiBearerAuth("access-token")
@Controller("notifications")
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly inAppNotificationsService: InAppNotificationsService) {}

  @Get()
  @ApiOperation({ summary: "List role- and ownership-scoped persistent notifications" })
  @ApiResponse({ status: 200, description: "Paginated notification list with unread count" })
  listNotifications(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListNotificationsQueryDto,
  ): Promise<PaginatedInAppNotificationsView> {
    return this.inAppNotificationsService.listForUser(user, query);
  }

  @Get("unread-count")
  @ApiOperation({ summary: "Get unread in-app notification count for current user" })
  getUnreadCount(@CurrentUser() user: AuthenticatedUser): Promise<{ unreadCount: number }> {
    return this.inAppNotificationsService.getUnreadCount(user);
  }

  @Patch(":id/read")
  @ApiOperation({ summary: "Mark an owned/visible in-app notification read or unread" })
  markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: MarkNotificationReadDto,
  ): Promise<{ notification: InAppNotificationView; unreadCount: number }> {
    return this.inAppNotificationsService.markRead(user, id, dto?.read ?? true);
  }

  @Post("read-all")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Mark all visible notifications read for the current user" })
  markAllRead(@CurrentUser() user: AuthenticatedUser): Promise<{ unreadCount: number }> {
    return this.inAppNotificationsService.markAllRead(user);
  }
}
