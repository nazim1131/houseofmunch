import { BadRequestException, NotFoundException, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Model, Types } from "mongoose";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import { AddOnGroupDocument } from "../addons/schemas/addon-group.schema";
import { AddOnOptionDocument } from "../addons/schemas/addon-option.schema";
import { AuthenticatedUser } from "../auth/decorators/auth.decorators";
import { CartService } from "../cart/cart.service";
import { CartDocument } from "../cart/schemas/cart.schema";
import { CategoryDocument } from "../categories/schemas/category.schema";
import { AccountStatus, Role } from "../common/enums/role.enum";
import { DashboardService } from "../dashboard/dashboard.service";
import { PricingService } from "../pricing/pricing.service";
import { ProductDocument } from "../products/schemas/product.schema";
import { SettingsService } from "../settings/settings.service";
import { StoreSettingsDocument } from "../settings/schemas/store-settings.schema";
import { UserDocument } from "../users/schemas/user.schema";
import { UsersService } from "../users/users.service";
import { ListOrdersQueryDto } from "./dto/order.dto";
import { OrderLifecycleStatus, OrderPaymentStatus } from "./enums/order.enum";
import { OrdersService } from "./orders.service";
import { OrderAuditLogDocument } from "./schemas/order-audit-log.schema";
import { OrderDocument } from "./schemas/order.schema";

describe("OrdersService — Soft Delete / Archive & Restore", () => {
  let orderModel: InMemoryModel;
  let orderAuditLogModel: InMemoryModel;
  let cartModel: InMemoryModel;
  let userModel: InMemoryModel;
  let productModel: InMemoryModel;
  let categoryModel: InMemoryModel;
  let groupModel: InMemoryModel;
  let optionModel: InMemoryModel;
  let settingsModel: InMemoryModel;

  let ordersService: OrdersService;
  let dashboardService: DashboardService;
  let customerId: string;

  const adminActor: AuthenticatedUser = {
    id: new Types.ObjectId().toHexString(),
    name: "Owner Admin",
    role: Role.ADMIN,
    permissions: [],
    sessionId: "sid-admin",
  };

  async function seedOrder(overrides: Record<string, unknown> = {}) {
    return orderModel.create({
      orderNumber: `HOM-${Math.floor(100000 + Math.random() * 899999)}`,
      customerId: new Types.ObjectId(customerId),
      customer: {
        name: "Test Customer",
        email: "testcust@example.in",
        phone: "+919876543210",
      },
      delivery: {
        address: "42 Park Street, Prayagraj",
        landmark: "Near Central Mall",
        contact: "+919876543210",
      },
      manualDispatch: { booked: false },
      items: [
        {
          productId: new Types.ObjectId().toHexString(),
          productSlug: "aloo-tikki-burger",
          name: "Aloo Tikki Burger",
          veg: true,
          quantity: 2,
          unitBasePricePaise: 10900,
          unitAddOnsPricePaise: 0,
          unitPricePaise: 10900,
          lineTotalPaise: 21800,
          unitPrice: 109,
          lineTotal: 218,
          note: "",
          addOns: [],
        },
      ],
      currency: "INR",
      itemsSubtotalPaise: 21800,
      addOnsSubtotalPaise: 0,
      subtotalPaise: 21800,
      deliveryFeePaise: 0,
      taxTotalPaise: 1090,
      totalPaise: 22890,
      itemsSubtotal: 218,
      addOnsSubtotal: 0,
      subtotal: 218,
      deliveryFee: 0,
      taxTotal: 10.9,
      total: 228.9,
      taxLines: [],
      orderNotes: "",
      prepMinutes: 20,
      prepExtensionMinutes: 0,
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      razorpayOrderId: "order_test_123",
      razorpayPaymentId: "pay_test_456",
      razorpayRefundId: "rfnd_test_789",
      refundAmountPaise: 22890,
      refundStatus: "processed",
      statusHistory: [
        {
          status: OrderLifecycleStatus.PENDING_PAYMENT,
          changedAt: new Date("2026-12-16T10:00:00.000Z"),
          actorId: customerId,
          actorRole: "CUSTOMER",
        },
        {
          status: OrderLifecycleStatus.COMPLETED,
          changedAt: new Date("2026-12-16T10:25:00.000Z"),
          actorId: adminActor.id,
          actorRole: "ADMIN",
        },
      ],
      isArchived: false,
      ...overrides,
    });
  }

  beforeEach(async () => {
    orderModel = new InMemoryModel(["orderNumber"]);
    orderAuditLogModel = new InMemoryModel();
    cartModel = new InMemoryModel(["customerId"]);
    userModel = new InMemoryModel(["email", "phone"]);
    productModel = new InMemoryModel(["slug"]);
    categoryModel = new InMemoryModel(["slug", "nameNormalized"]);
    groupModel = new InMemoryModel();
    optionModel = new InMemoryModel();
    settingsModel = new InMemoryModel(["key"]);

    const configService = {
      get: (key: string) => {
        if (key === "pricing.taxRateBps") return 500;
        if (key === "pricing.taxRatePercent") return 5;
        if (key === "pricing.taxLabel") return "GST";
        if (key === "pricing.taxShortLabel") return "GST";
        return undefined;
      },
    } as unknown as ConfigService;

    const pricingService = new PricingService(configService);
    const usersService = new UsersService(userModel as unknown as Model<UserDocument>);
    const settingsService = new SettingsService(
      settingsModel as unknown as Model<StoreSettingsDocument>,
      pricingService,
    );
    const cartService = new CartService(
      cartModel as unknown as Model<CartDocument>,
      productModel as unknown as Model<ProductDocument>,
      categoryModel as unknown as Model<CategoryDocument>,
      groupModel as unknown as Model<AddOnGroupDocument>,
      optionModel as unknown as Model<AddOnOptionDocument>,
      pricingService,
    );
    ordersService = new OrdersService(
      orderModel as unknown as Model<OrderDocument>,
      cartService,
      pricingService,
      usersService,
      undefined,
      undefined,
      settingsService,
      orderAuditLogModel as unknown as Model<OrderAuditLogDocument>,
    );
    dashboardService = new DashboardService(
      orderModel as never,
      productModel as never,
      categoryModel as never,
      usersService,
      settingsService,
      ordersService,
      {
        listAdmin: async () => ({ items: [], total: 0, page: 1, limit: 20, totalPages: 0 }),
      } as never,
    );

    const cust = await userModel.create({
      name: "Test Customer",
      email: "testcust@example.in",
      phone: "+919876543210",
      role: Role.CUSTOMER,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
    });
    customerId = String(cust._id);
  });

  it("archives an order cleanly while retaining MongoDB document, payment, refund, and history records and creating an audit log", async () => {
    const order = await seedOrder({ orderNumber: "HOM-ARCHIVE1" });
    const orderId = String(order._id);

    const res = await ordersService.archiveOrder(orderId, adminActor);
    expect(res.archived).toBe(true);
    expect(res.alreadyArchived).toBe(false);
    expect(res.order.isArchived).toBe(true);
    expect(res.order.archivedBy).toBe(adminActor.id);
    expect(res.order.archivedAt).toBeDefined();

    // Disappears from normal Admin list and Manager operational list
    const activeAdmin = await ordersService.listStaffOrders({}, { allowArchived: true });
    expect(activeAdmin.items).toHaveLength(0);

    const managerList = await ordersService.listStaffOrders(
      { archived: true },
      { allowArchived: false },
    );
    expect(managerList.items).toHaveLength(0);

    await expect(ordersService.getStaffOrder(orderId, { excludeArchived: true })).rejects.toThrow(
      NotFoundException,
    );

    // Document & financial/history records remain preserved in DB
    const stored = (await orderModel
      .findOne({ _id: orderId })
      .exec()) as unknown as OrderDocument | null;
    expect(stored).not.toBeNull();
    expect(stored!.isArchived).toBe(true);
    expect(stored!.status).toBe(OrderLifecycleStatus.COMPLETED);
    expect(stored!.paymentStatus).toBe(OrderPaymentStatus.PAID);
    expect(stored!.razorpayOrderId).toBe("order_test_123");
    expect(stored!.razorpayPaymentId).toBe("pay_test_456");
    expect(stored!.razorpayRefundId).toBe("rfnd_test_789");
    expect(stored!.refundAmountPaise).toBe(22890);
    expect(stored!.refundStatus).toBe("processed");
    expect(stored!.statusHistory).toHaveLength(2);

    // Admin can still view archived list & original details
    const archivedAdmin = await ordersService.listStaffOrders(
      { archived: true },
      { allowArchived: true },
    );
    expect(archivedAdmin.items).toHaveLength(1);
    expect(archivedAdmin.items[0]!.orderNumber).toBe("HOM-ARCHIVE1");

    const adminDetail = await ordersService.getStaffOrder(orderId);
    expect(adminDetail.orderNumber).toBe("HOM-ARCHIVE1");
    expect(adminDetail.isArchived).toBe(true);

    // Customer historical order view remains preserved
    const custOrders = await ordersService.listCustomerOrders(customerId, {});
    expect(custOrders.items).toHaveLength(1);

    // Audit log recorded
    const logs = await ordersService.listOrderAuditLogs(orderId);
    expect(logs).toHaveLength(1);
    expect(logs[0]!.action).toBe("ARCHIVE");
    expect(logs[0]!.actorId).toBe(adminActor.id);
    expect(logs[0]!.orderNumber).toBe("HOM-ARCHIVE1");
  });

  it("validates ObjectIds, returns NotFound for missing IDs, and handles repeated archive requests idempotently", async () => {
    await expect(ordersService.archiveOrder("invalid-object-id", adminActor)).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      ordersService.archiveOrder(new Types.ObjectId().toHexString(), adminActor),
    ).rejects.toThrow(NotFoundException);

    const order = await seedOrder({ orderNumber: "HOM-IDEMP1" });
    const orderId = String(order._id);

    const first = await ordersService.archiveOrder(orderId, adminActor);
    expect(first.alreadyArchived).toBe(false);

    const second = await ordersService.archiveOrder(orderId, adminActor);
    expect(second.archived).toBe(true);
    expect(second.alreadyArchived).toBe(true);
    expect(second.order.archivedAt).toBe(first.order.archivedAt);

    // Only 1 ARCHIVE audit entry recorded
    const logs = await ordersService.listOrderAuditLogs(orderId);
    expect(logs).toHaveLength(1);
  });

  it("restores archived orders back to the active list with RESTORE audit log and updates dashboard counts", async () => {
    const activeOrder = await seedOrder({
      orderNumber: "HOM-KEEP1",
      status: OrderLifecycleStatus.PREPARING,
    });
    const archivedTarget = await seedOrder({
      orderNumber: "HOM-TEST2",
      status: OrderLifecycleStatus.COMPLETED,
    });
    const targetId = String(archivedTarget._id);

    await ordersService.archiveOrder(targetId, adminActor);

    // Dashboard excludes archived order from counts
    const adminDashWhileArchived = await dashboardService.getAdminDashboard({});
    expect(adminDashWhileArchived.ordersSummary.totalOrders).toBe(1);
    expect(adminDashWhileArchived.ordersSummary.completedCount).toBe(0);
    expect(adminDashWhileArchived.recentOrders.map((o) => o.orderNumber)).toEqual(["HOM-KEEP1"]);

    const mgrDashWhileArchived = await dashboardService.getManagerDashboard();
    expect(mgrDashWhileArchived.queueSummary.completedCount).toBe(0);
    expect(mgrDashWhileArchived.activeOrders.map((o) => o.orderNumber)).toEqual([
      activeOrder.orderNumber,
    ]);

    // Restore order
    const restored = await ordersService.restoreOrder(targetId, adminActor);
    expect(restored.archived).toBe(false);
    expect(restored.alreadyRestored).toBe(false);
    expect(restored.order.isArchived).toBe(false);
    expect(restored.order.archivedAt).toBeUndefined();

    // Appears back in normal Admin list and dashboard counts
    const activeAdmin = await ordersService.listStaffOrders({}, { allowArchived: true });
    expect(activeAdmin.items).toHaveLength(2);

    const adminDashAfterRestore = await dashboardService.getAdminDashboard({});
    expect(adminDashAfterRestore.ordersSummary.totalOrders).toBe(2);
    expect(adminDashAfterRestore.ordersSummary.completedCount).toBe(1);

    // Audit log contains RESTORE & ARCHIVE
    const logs = await ordersService.listOrderAuditLogs(targetId);
    expect(logs.map((l) => l.action)).toEqual(expect.arrayContaining(["ARCHIVE", "RESTORE"]));
  });

  it("transforms archived='false' to false under Nest ValidationPipe enableImplicitConversion and returns COMPLETED, REJECTED, and CANCELLED history tabs accurately", async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    });

    const completedDto = (await pipe.transform(
      { status: "COMPLETED", archived: "false", page: "1", limit: "20" },
      { type: "query", metatype: ListOrdersQueryDto },
    )) as ListOrdersQueryDto;
    expect(completedDto.archived).toBe(false);
    expect(completedDto.status).toBe(OrderLifecycleStatus.COMPLETED);
    expect(completedDto.page).toBe(1);

    const archivedDto = (await pipe.transform(
      { archived: "true", page: "1", limit: "20" },
      { type: "query", metatype: ListOrdersQueryDto },
    )) as ListOrdersQueryDto;
    expect(archivedDto.archived).toBe(true);

    await expect(
      pipe.transform({ archived: "not-a-bool" }, { type: "query", metatype: ListOrdersQueryDto }),
    ).rejects.toThrow(BadRequestException);

    // Seed 4 COMPLETED, 3 REJECTED, 1 CANCELLED, plus 1 archived COMPLETED order
    for (let i = 1; i <= 4; i++) {
      await seedOrder({
        orderNumber: `HOM-CMP-${i}`,
        status: OrderLifecycleStatus.COMPLETED,
        customer: { name: i === 2 ? "Zoya Khan" : "Aarav Verma", phone: "+919800000001" },
      });
    }
    for (let i = 1; i <= 3; i++) {
      await seedOrder({
        orderNumber: `HOM-REJ-${i}`,
        status: OrderLifecycleStatus.REJECTED,
      });
    }
    await seedOrder({
      orderNumber: "HOM-CAN-1",
      status: OrderLifecycleStatus.CANCELLED,
    });
    const archivedCompleted = await seedOrder({
      orderNumber: "HOM-ARC-CMP",
      status: OrderLifecycleStatus.COMPLETED,
    });
    await ordersService.archiveOrder(String(archivedCompleted._id), adminActor);

    // 1. COMPLETED tab returns only the 4 non-archived COMPLETED orders
    const completedRes = await ordersService.listStaffOrders(completedDto, { allowArchived: true });
    expect(completedRes.total).toBe(4);
    expect(completedRes.items.every((o) => o.status === OrderLifecycleStatus.COMPLETED)).toBe(true);
    expect(completedRes.items.some((o) => o.orderNumber === "HOM-ARC-CMP")).toBe(false);

    // 2. REJECTED tab returns only the 3 REJECTED orders
    const rejectedDto = (await pipe.transform(
      { status: "REJECTED", archived: "false", page: "1", limit: "20" },
      { type: "query", metatype: ListOrdersQueryDto },
    )) as ListOrdersQueryDto;
    const rejectedRes = await ordersService.listStaffOrders(rejectedDto, { allowArchived: true });
    expect(rejectedRes.total).toBe(3);
    expect(rejectedRes.items.every((o) => o.status === OrderLifecycleStatus.REJECTED)).toBe(true);

    // 3. CANCELLED tab returns only the 1 CANCELLED order
    const cancelledDto = (await pipe.transform(
      { status: "CANCELLED", archived: "false", page: "1", limit: "20" },
      { type: "query", metatype: ListOrdersQueryDto },
    )) as ListOrdersQueryDto;
    const cancelledRes = await ordersService.listStaffOrders(cancelledDto, { allowArchived: true });
    expect(cancelledRes.total).toBe(1);
    expect(cancelledRes.items[0].orderNumber).toBe("HOM-CAN-1");

    // 4. Archived tab returns only the archived order
    const archivedRes = await ordersService.listStaffOrders(archivedDto, { allowArchived: true });
    expect(archivedRes.total).toBe(1);
    expect(archivedRes.items[0].orderNumber).toBe("HOM-ARC-CMP");

    // 5. Search & pagination within COMPLETED status filter
    const searchDto = (await pipe.transform(
      { status: "COMPLETED", archived: "false", search: "Zoya", page: "1", limit: "10" },
      { type: "query", metatype: ListOrdersQueryDto },
    )) as ListOrdersQueryDto;
    const searchRes = await ordersService.listStaffOrders(searchDto, { allowArchived: true });
    expect(searchRes.total).toBe(1);
    expect(searchRes.items[0].orderNumber).toBe("HOM-CMP-2");

    const pagedDto = (await pipe.transform(
      { status: "COMPLETED", archived: "false", page: "2", limit: "2" },
      { type: "query", metatype: ListOrdersQueryDto },
    )) as ListOrdersQueryDto;
    const pagedRes = await ordersService.listStaffOrders(pagedDto, { allowArchived: true });
    expect(pagedRes.total).toBe(4);
    expect(pagedRes.totalPages).toBe(2);
    expect(pagedRes.items).toHaveLength(2);
  });
});
