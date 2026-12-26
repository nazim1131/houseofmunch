import { Controller, Get, Header, Query, Res, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { Permissions, Roles } from "../auth/decorators/auth.decorators";
import { JwtAuthGuard, PermissionsGuard, RolesGuard } from "../auth/guards/auth.guards";
import { Permission } from "../common/enums/permission.enum";
import { Role } from "../common/enums/role.enum";
import { ListProductsQueryDto } from "../products/dto/product.dto";
import type { PaginatedProductsView } from "../products/products.service";
import {
  type AdminAnalyticsView,
  type AdminCustomerAnalyticsView,
  type AdminDashboardView,
  type AdminPaymentsLedgerView,
  DashboardService,
  type ManagerDashboardView,
  type PaginatedCustomerInsightsView,
  type PaginatedDeliveryQueueView,
  type PaginatedManagerCustomersView,
} from "./dashboard.service";
import {
  DashboardDateRangeDto,
  ListAdminPaymentsQueryDto,
  ListCustomerInsightsQueryDto,
  ListOperationalQueueQueryDto,
} from "./dto/dashboard.dto";

@ApiTags("Admin Dashboard & Reports")
@ApiBearerAuth("access-token")
@Controller("admin")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminDashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get("dashboard")
  @ApiOperation({ summary: "Get Admin kitchen, order, revenue, and customer KPIs" })
  @ApiResponse({ status: 200, description: "Admin dashboard metrics" })
  getDashboard(@Query() query: DashboardDateRangeDto): Promise<AdminDashboardView> {
    return this.dashboardService.getAdminDashboard(query);
  }

  @Get("analytics")
  @ApiOperation({ summary: "Get Admin paid-order revenue analytics and category breakdown" })
  @ApiResponse({ status: 200, description: "Admin analytics report" })
  getAnalytics(@Query() query: DashboardDateRangeDto): Promise<AdminAnalyticsView> {
    return this.dashboardService.getAdminAnalytics(query);
  }

  @Get("analytics/customers")
  @ApiOperation({
    summary: "Get Customer Analytics, Repeat Purchase, Ordering Behaviour & Growth Comparison",
  })
  @ApiResponse({ status: 200, description: "Customer analytics and business insights" })
  getCustomerAnalytics(@Query() query: DashboardDateRangeDto): Promise<AdminCustomerAnalyticsView> {
    return this.dashboardService.getAdminCustomerAnalytics(query);
  }

  @Get("analytics/customers/insights")
  @ApiOperation({
    summary: "List paginated privacy-conscious customer purchase summaries (Admin)",
  })
  @ApiResponse({ status: 200, description: "Paginated customer insights" })
  listCustomerInsights(
    @Query() query: ListCustomerInsightsQueryDto,
  ): Promise<PaginatedCustomerInsightsView> {
    return this.dashboardService.getCustomerInsightsList(query);
  }

  @Get("analytics/export")
  @Header("Content-Type", "text/csv; charset=utf-8")
  @ApiOperation({
    summary: "Export Admin analytics report as formula-safe CSV matching applied date range",
  })
  @ApiResponse({ status: 200, description: "CSV report download" })
  async exportAnalyticsCsv(
    @Query() query: DashboardDateRangeDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const { filename, csv } = await this.dashboardService.getAdminAnalyticsCsv(query);
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return csv;
  }

  @Get("payments")
  @ApiOperation({ summary: "List paginated order payment ledger and settlement summary (Admin)" })
  @ApiResponse({ status: 200, description: "Paginated payments ledger" })
  listPayments(@Query() query: ListAdminPaymentsQueryDto): Promise<AdminPaymentsLedgerView> {
    return this.dashboardService.getAdminPaymentsLedger(query);
  }

  @Get("delivery")
  @ApiOperation({ summary: "List active dispatchable orders and manual courier state (Admin)" })
  @ApiResponse({ status: 200, description: "Paginated delivery dispatch queue" })
  listDeliveryQueue(
    @Query() query: ListOperationalQueueQueryDto,
  ): Promise<PaginatedDeliveryQueueView> {
    return this.dashboardService.getDeliveryQueue(query);
  }
}

@ApiTags("Manager Operations")
@ApiBearerAuth("access-token")
@Controller("manager")
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(Role.MANAGER)
@Permissions(Permission.MANAGER_OPERATIONS_READ)
export class ManagerDashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get("dashboard")
  @ApiOperation({ summary: "Get shift kitchen queue metrics (no financial data)" })
  @ApiResponse({ status: 200, description: "Manager operational dashboard" })
  getDashboard(): Promise<ManagerDashboardView> {
    return this.dashboardService.getManagerDashboard();
  }

  @Get("customers")
  @ApiOperation({ summary: "List active order customer support rows (Manager read permission)" })
  @ApiResponse({ status: 200, description: "Active customer support rows" })
  listSupportCustomers(
    @Query() query: ListOperationalQueueQueryDto,
  ): Promise<PaginatedManagerCustomersView> {
    return this.dashboardService.getManagerCustomerSupportQueue(query);
  }

  @Get("delivery")
  @ApiOperation({ summary: "List read-only external handoff delivery queue (Manager)" })
  @ApiResponse({ status: 200, description: "Read-only delivery handoff queue" })
  listDeliveryQueue(
    @Query() query: ListOperationalQueueQueryDto,
  ): Promise<PaginatedDeliveryQueueView> {
    return this.dashboardService.getDeliveryQueue(query);
  }

  @Get("menu/products")
  @ApiOperation({ summary: "Read-only product stock visibility for kitchen shift staff" })
  @ApiResponse({ status: 200, description: "Paginated menu availability list" })
  listMenuProducts(@Query() query: ListProductsQueryDto): Promise<PaginatedProductsView> {
    return this.dashboardService.listManagerProducts(query);
  }
}
