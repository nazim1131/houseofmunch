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
  Query,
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
import { ListOrdersQueryDto } from "../orders/dto/order.dto";
import type { PaginatedOrdersView } from "../orders/orders.service";
import {
  type AdminCustomerDetailView,
  type AdminCustomerSummaryView,
  AdminCustomersService,
  type PaginatedAdminCustomersView,
} from "./admin-customers.service";
import {
  ListAdminCustomersQueryDto,
  ListDeletionRequestsQueryDto,
  RejectDeletionRequestDto,
  UpdateCustomerStatusDto,
} from "./dto/admin-customers.dto";

@ApiTags("Admin Customers")
@ApiBearerAuth("access-token")
@Controller("admin/customers")
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(Role.ADMIN)
export class AdminCustomersController {
  constructor(private readonly adminCustomersService: AdminCustomersService) {}

  @Get()
  @ApiOperation({ summary: "List customers with search, filters, and aggregated spending (Admin)" })
  @ApiResponse({ status: 200, description: "Paginated customer list" })
  listCustomers(@Query() query: ListAdminCustomersQueryDto): Promise<PaginatedAdminCustomersView> {
    return this.adminCustomersService.listCustomers(query);
  }

  @Get("deletion-requests")
  @Permissions(Permission.ADMIN_SECURITY_MANAGE)
  @ApiOperation({ summary: "List customer account deletion requests (Owner Admin)" })
  @ApiResponse({ status: 200, description: "Deletion requests with pending count" })
  listDeletionRequests(@Query() query: ListDeletionRequestsQueryDto) {
    return this.adminCustomersService.listDeletionRequests(query);
  }

  @Post("deletion-requests/:requestId/approve")
  @HttpCode(HttpStatus.OK)
  @Permissions(Permission.ADMIN_SECURITY_MANAGE)
  @ApiOperation({
    summary:
      "Approve a pending deletion request, permanently remove customer identity, and release email/mobile (Owner Admin)",
  })
  approveDeletionRequest(
    @Param("requestId") requestId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminCustomersService.approveDeletionRequest(requestId, actor);
  }

  @Post("deletion-requests/:requestId/reject")
  @HttpCode(HttpStatus.OK)
  @Permissions(Permission.ADMIN_SECURITY_MANAGE)
  @ApiOperation({ summary: "Reject a pending account deletion request (Owner Admin)" })
  rejectDeletionRequest(
    @Param("requestId") requestId: string,
    @Body() dto: RejectDeletionRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminCustomersService.rejectDeletionRequest(requestId, dto, actor);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get customer details and recent order summary (Admin)" })
  @ApiResponse({ status: 404, description: "Customer not found." })
  getCustomer(@Param("id") id: string): Promise<AdminCustomerDetailView> {
    return this.adminCustomersService.getCustomerDetail(id);
  }

  @Get(":id/orders")
  @ApiOperation({ summary: "Get paginated order history for a customer (Admin)" })
  @ApiResponse({ status: 404, description: "Customer not found." })
  listCustomerOrders(
    @Param("id") id: string,
    @Query() query: ListOrdersQueryDto,
  ): Promise<PaginatedOrdersView> {
    return this.adminCustomersService.listCustomerOrders(id, query);
  }

  @Patch(":id/status")
  @Permissions(Permission.ADMIN_SECURITY_MANAGE)
  @ApiOperation({ summary: "Activate or disable a customer account (Admin)" })
  @ApiResponse({ status: 200, description: "Updated customer account status" })
  updateCustomerStatus(
    @Param("id") id: string,
    @Body() dto: UpdateCustomerStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AdminCustomerSummaryView> {
    return this.adminCustomersService.updateCustomerStatus(id, dto, actor);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  @Permissions(Permission.ADMIN_SECURITY_MANAGE)
  @ApiOperation({
    summary:
      "Directly delete a customer account, revoke sessions, anonymize financial order PII, and release email/mobile (Owner Admin)",
  })
  deleteCustomer(@Param("id") id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.adminCustomersService.deleteCustomer(id, actor);
  }
}
