import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import {
  AuthenticatedUser,
  CurrentUser,
  Permissions,
  Roles,
} from "../auth/decorators/auth.decorators";
import { JwtAuthGuard, PermissionsGuard, RolesGuard } from "../auth/guards/auth.guards";
import { Permission } from "../common/enums/permission.enum";
import { Role } from "../common/enums/role.enum";
import {
  CancelOrderDto,
  CheckoutQuoteDto,
  CreateCheckoutOrderDto,
  ExtendPrepTimeDto,
  ListOrdersQueryDto,
  UpdateManualDeliveryDto,
  UpdateOrderStatusDto,
} from "./dto/order.dto";
import { OrderLifecycleStatus } from "./enums/order.enum";
import {
  OrderArchiveResult,
  OrdersService,
  OrderView,
  PaginatedOrdersView,
} from "./orders.service";

@ApiTags("Customer Orders & Checkout")
@ApiBearerAuth()
@Controller("orders")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CUSTOMER)
export class CustomerOrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post("quote")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Calculate authoritative server-side checkout quote in paise/INR" })
  @ApiResponse({ status: 400, description: "Empty cart or unavailable/unpriced item." })
  @ApiResponse({ status: 503, description: "Mandatory tax pricing configuration missing." })
  async quote(@CurrentUser() user: AuthenticatedUser, @Body() dto: CheckoutQuoteDto) {
    return this.ordersService.quoteCheckout(user.id, dto.items);
  }

  @Post("checkout")
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiHeader({
    name: "Idempotency-Key",
    required: false,
    description: "Optional idempotency key to prevent duplicate orders on retries",
  })
  @ApiOperation({ summary: "Create PENDING_PAYMENT checkout order with server-calculated totals" })
  @ApiResponse({ status: 201, description: "Order intent created with PENDING_PAYMENT status." })
  @ApiResponse({ status: 400, description: "Invalid cart/items/address." })
  @ApiResponse({ status: 503, description: "Mandatory tax pricing configuration missing." })
  async checkout(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCheckoutOrderDto,
    @Headers("idempotency-key") idempotencyKey?: string,
  ): Promise<OrderView> {
    return this.ordersService.createCheckoutOrder(user.id, dto, idempotencyKey);
  }

  @Get()
  @ApiOperation({ summary: "List authenticated customer's own orders" })
  async listMyOrders(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListOrdersQueryDto,
  ): Promise<PaginatedOrdersView> {
    return this.ordersService.listCustomerOrders(user.id, query);
  }

  @Get("current")
  @ApiOperation({ summary: "Get authenticated customer's latest active order, if any" })
  async getCurrentOrder(@CurrentUser() user: AuthenticatedUser): Promise<OrderView | null> {
    return this.ordersService.getCustomerCurrentOrder(user.id);
  }

  @Get(":idOrNumber")
  @ApiOperation({ summary: "Get details for a customer's own order" })
  @ApiResponse({ status: 404, description: "Order not found." })
  async getMyOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param("idOrNumber") idOrNumber: string,
  ): Promise<OrderView> {
    return this.ordersService.getCustomerOrder(user.id, idOrNumber);
  }

  @Post(":idOrNumber/cancel")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Cancel customer order before preparation starts" })
  @ApiResponse({ status: 409, description: "Order cannot be cancelled after preparation starts." })
  async cancelMyOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param("idOrNumber") idOrNumber: string,
    @Body() dto: CancelOrderDto,
  ): Promise<OrderView> {
    return this.ordersService.cancelCustomerOrder(user.id, idOrNumber, dto.reason);
  }
}

@ApiTags("Admin Orders")
@ApiBearerAuth()
@Controller("admin/orders")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminOrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @ApiOperation({ summary: "List all orders for Admin with status/search/pagination" })
  async listOrders(@Query() query: ListOrdersQueryDto): Promise<PaginatedOrdersView> {
    return this.ordersService.listStaffOrders(query, { allowArchived: true });
  }

  @Get(":idOrNumber")
  @ApiOperation({ summary: "Get full order details for Admin" })
  async getOrder(@Param("idOrNumber") idOrNumber: string): Promise<OrderView> {
    return this.ordersService.getStaffOrder(idOrNumber);
  }

  @Delete(":orderId")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Soft delete (archive) an order from the active Admin list while retaining records",
  })
  @ApiResponse({ status: 200, description: "Order archived successfully." })
  @ApiResponse({ status: 400, description: "Invalid order ID." })
  @ApiResponse({ status: 404, description: "Order not found." })
  async archiveOrder(
    @Param("orderId") orderId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrderArchiveResult> {
    return this.ordersService.archiveOrder(orderId, actor);
  }

  @Post(":orderId/restore")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Restore an archived order back to the active Admin list" })
  @ApiResponse({ status: 200, description: "Order restored successfully." })
  @ApiResponse({ status: 400, description: "Invalid order ID." })
  @ApiResponse({ status: 404, description: "Order not found." })
  async restoreOrder(
    @Param("orderId") orderId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrderArchiveResult> {
    return this.ordersService.restoreOrder(orderId, actor);
  }

  @Patch(":idOrNumber/status")
  @ApiOperation({ summary: "Update order lifecycle state (validated state machine)" })
  async updateStatus(
    @Param("idOrNumber") idOrNumber: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrderView> {
    return this.ordersService.transitionOrderStatus(idOrNumber, dto, actor);
  }

  @Patch(":idOrNumber/prep-time")
  @ApiOperation({ summary: "Extend order preparation time (+1..10 minutes max)" })
  async extendPrepTime(
    @Param("idOrNumber") idOrNumber: string,
    @Body() dto: ExtendPrepTimeDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrderView> {
    return this.ordersService.extendPrepTime(idOrNumber, dto.addMinutes, actor);
  }

  @Post(":idOrNumber/cancel")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Cancel eligible order before preparation starts (Admin)" })
  async cancelOrder(
    @Param("idOrNumber") idOrNumber: string,
    @Body() dto: CancelOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrderView> {
    return this.ordersService.transitionOrderStatus(
      idOrNumber,
      { status: OrderLifecycleStatus.CANCELLED, reason: dto.reason },
      actor,
    );
  }

  @Patch(":idOrNumber/delivery")
  @ApiOperation({
    summary: "Record manual external delivery dispatch booking details (Admin only)",
  })
  async updateManualDelivery(
    @Param("idOrNumber") idOrNumber: string,
    @Body() dto: UpdateManualDeliveryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrderView> {
    return this.ordersService.updateManualDelivery(idOrNumber, dto, actor);
  }
}

@ApiTags("Manager Orders")
@ApiBearerAuth()
@Controller("manager/orders")
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(Role.MANAGER)
export class ManagerOrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @Permissions(Permission.MANAGER_OPERATIONS_READ)
  @ApiOperation({ summary: "List kitchen orders queue (Manager read permission)" })
  async listOrders(@Query() query: ListOrdersQueryDto): Promise<PaginatedOrdersView> {
    return this.ordersService.listStaffOrders(
      { ...query, archived: false },
      { allowArchived: false },
    );
  }

  @Get(":idOrNumber")
  @Permissions(Permission.MANAGER_OPERATIONS_READ)
  @ApiOperation({ summary: "Get order details for kitchen operations (Manager read permission)" })
  async getOrder(@Param("idOrNumber") idOrNumber: string): Promise<OrderView> {
    return this.ordersService.getStaffOrder(idOrNumber, { excludeArchived: true });
  }

  @Patch(":idOrNumber/status")
  @Permissions(Permission.MANAGER_ORDERS_MANAGE)
  @ApiOperation({ summary: "Advance kitchen prep status or reject unstarted order (Manager)" })
  async updateStatus(
    @Param("idOrNumber") idOrNumber: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrderView> {
    if (
      dto.status === OrderLifecycleStatus.CANCELLED ||
      dto.status === OrderLifecycleStatus.REJECTED
    ) {
      throw new BadRequestException(
        "Managers cannot cancel or reject orders; only Admin controls order cancellation and rejection.",
      );
    }
    return this.ordersService.transitionOrderStatus(idOrNumber, dto, actor, {
      excludeArchived: true,
    });
  }

  @Patch(":idOrNumber/prep-time")
  @Permissions(Permission.MANAGER_ORDERS_MANAGE)
  @ApiOperation({ summary: "Extend kitchen prep time up to +10 minutes (Manager)" })
  async extendPrepTime(
    @Param("idOrNumber") idOrNumber: string,
    @Body() dto: ExtendPrepTimeDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrderView> {
    return this.ordersService.extendPrepTime(idOrNumber, dto.addMinutes, actor, {
      excludeArchived: true,
    });
  }
}
