import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Permission } from "../common/enums/permission.enum";
import { Role } from "../common/enums/role.enum";
import { AuthenticatedUser, CurrentUser, Permissions, Roles } from "./decorators/auth.decorators";
import { JwtAuthGuard, PermissionsGuard, RolesGuard } from "./guards/auth.guards";

/**
 * RBAC enforcement verification endpoints demonstrating strict backend separation
 * across CUSTOMER, MANAGER, and ADMIN roles & permissions.
 */
@ApiTags("RBAC")
@ApiBearerAuth()
@Controller("auth/rbac")
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class RbacDemoController {
  @Get("customer")
  @Roles(Role.CUSTOMER)
  @Permissions(Permission.CUSTOMER_PROFILE_READ)
  @ApiOperation({ summary: "Customer-only authorization check" })
  getCustomerArea(@CurrentUser() user: AuthenticatedUser) {
    return { area: "customer", userId: user.id, role: user.role };
  }

  @Get("manager")
  @Roles(Role.MANAGER)
  @Permissions(Permission.MANAGER_OPERATIONS_READ)
  @ApiOperation({ summary: "Manager-only operational authorization check" })
  getManagerArea(@CurrentUser() user: AuthenticatedUser) {
    return { area: "manager", userId: user.id, role: user.role };
  }

  @Get("admin")
  @Roles(Role.ADMIN)
  @Permissions(Permission.ADMIN_SECURITY_MANAGE)
  @ApiOperation({ summary: "Admin-only owner security authorization check" })
  getAdminArea(@CurrentUser() user: AuthenticatedUser) {
    return { area: "admin", userId: user.id, role: user.role };
  }
}
