import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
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
import { AdminService, ProvisionedStaffView } from "./admin.service";
import { ProvisionStaffDto, UpdateAccountStatusDto } from "./dto/provision-staff.dto";

@ApiTags("Admin Staff Provisioning")
@ApiBearerAuth()
@Controller("admin/staff")
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(Role.ADMIN)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get()
  @Permissions(Permission.ADMIN_SECURITY_MANAGE)
  @ApiOperation({ summary: "List provisioned ADMIN and MANAGER accounts (Admin only)" })
  @ApiResponse({ status: 200, description: "Sanitized staff accounts list." })
  async listStaff(): Promise<ProvisionedStaffView[]> {
    return this.adminService.listStaff();
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Permissions(Permission.ADMIN_STAFF_PROVISION)
  @ApiOperation({ summary: "Provision a new ADMIN or MANAGER account (Admin only)" })
  @ApiResponse({ status: 201, description: "Staff account provisioned securely." })
  @ApiResponse({ status: 403, description: "Forbidden for non-Admin users." })
  async provisionStaff(@Body() dto: ProvisionStaffDto): Promise<ProvisionedStaffView> {
    return this.adminService.provisionStaff(dto);
  }

  @Patch(":id/status")
  @HttpCode(HttpStatus.OK)
  @Permissions(Permission.ADMIN_SECURITY_MANAGE)
  @ApiOperation({ summary: "Enable or disable an existing account (Admin only)" })
  async updateStaffStatus(
    @Param("id") id: string,
    @Body() dto: UpdateAccountStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ProvisionedStaffView> {
    return this.adminService.updateStaffStatus(id, actor.id, dto.status);
  }
}
