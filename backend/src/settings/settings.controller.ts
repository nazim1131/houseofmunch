import { Body, Controller, Get, Header, Patch, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  AuthenticatedUser,
  CurrentUser,
  Permissions,
  Roles,
} from "../auth/decorators/auth.decorators";
import { JwtAuthGuard, PermissionsGuard, RolesGuard } from "../auth/guards/auth.guards";
import { Permission } from "../common/enums/permission.enum";
import { Role } from "../common/enums/role.enum";
import { UpdateStoreSettingsDto } from "./dto/settings.dto";
import {
  type PublicStoreStatusView,
  SettingsService,
  type StoreSettingsView,
} from "./settings.service";
import { StoreAvailabilityService, type StoreAvailabilityView } from "./store-availability.service";

@ApiTags("Public Store Settings")
@Controller("settings")
export class PublicSettingsController {
  constructor(
    private readonly settingsService: SettingsService,
    private readonly storeAvailabilityService: StoreAvailabilityService,
  ) {}

  @Get("public")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Get public store operating status, contact, address, and schedule" })
  @ApiResponse({ status: 200, description: "Public store status" })
  getPublicStatus(): Promise<PublicStoreStatusView> {
    return this.settingsService.getPublicStatus();
  }

  @Get("availability")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Get authoritative real-time store availability and next boundary" })
  @ApiResponse({ status: 200, description: "Store availability state" })
  getAvailability(): Promise<StoreAvailabilityView> {
    return this.storeAvailabilityService.getAvailability();
  }
}

@ApiTags("Admin Store Settings")
@ApiBearerAuth("access-token")
@Controller("admin/settings")
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(Role.ADMIN)
@Permissions(Permission.ADMIN_SETTINGS_MANAGE)
export class AdminSettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @ApiOperation({ summary: "Get store operating, tax, and schedule settings (Admin)" })
  @ApiResponse({ status: 200, description: "Store settings details" })
  getSettings(): Promise<StoreSettingsView> {
    return this.settingsService.getAdminSettings();
  }

  @Patch()
  @ApiOperation({ summary: "Update store operating, schedule, and tax settings (Admin)" })
  @ApiResponse({ status: 200, description: "Updated store settings" })
  updateSettings(
    @Body() dto: UpdateStoreSettingsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<StoreSettingsView> {
    return this.settingsService.updateAdminSettings(dto, actor);
  }
}
