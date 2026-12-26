import { BadRequestException } from "@nestjs/common";
import { Types } from "mongoose";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../orders/enums/order.enum";
import { DashboardService } from "./dashboard.service";

describe("DashboardService", () => {
  let orderModel: InMemoryModel;
  let productModel: InMemoryModel;
  let categoryModel: InMemoryModel;
  let usersService: { getCustomerStatusSummary: jest.Mock };
  let settingsService: { getPublicStatus: jest.Mock };
  let ordersService: { toView: jest.Mock };
  let productsService: { listAdmin: jest.Mock };
  let service: DashboardService;

  beforeEach(() => {
    orderModel = new InMemoryModel(["orderNumber"]);
    productModel = new InMemoryModel(["slug"]);
    categoryModel = new InMemoryModel(["slug"]);
    usersService = {
      getCustomerStatusSummary: jest.fn().mockResolvedValue({
        totalCustomers: 4,
        activeCustomers: 3,
        pendingVerificationCustomers: 1,
        disabledCustomers: 0,
      }),
    };
    settingsService = {
      getPublicStatus: jest.fn().mockResolvedValue({
        storeOpen: true,
        businessName: "House Of Munch",
        openingTime: "11:00 AM",
        closingTime: "11:30 PM",
        deliveryMode: "EXTERNAL_PARTNER",
        taxConfigured: true,
      }),
    };
    ordersService = {
      toView: jest.fn((doc) => ({
        _id: String(doc._id),
        id: doc.orderNumber,
        orderNumber: doc.orderNumber,
        status: doc.status,
        paymentStatus: doc.paymentStatus,
        totalPaise: doc.totalPaise,
      })),
    };
    productsService = {
      listAdmin: jest
        .fn()
        .mockResolvedValue({ items: [], total: 0, page: 1, limit: 20, totalPages: 0 }),
    };

    service = new DashboardService(
      orderModel as never,
      productModel as never,
      categoryModel as never,
      usersService as never,
      settingsService as never,
      ordersService as never,
      productsService as never,
    );
  });

  it("excludes unpaid, failed, cancelled, and refunded orders from revenue and popular stats", async () => {
    const cat = await categoryModel.create({
      name: "Pizza",
      slug: "pizza",
      active: true,
    });
    const prod = await productModel.create({
      categoryId: cat._id,
      slug: "margherita",
      name: "Margherita Pizza",
      price: 200,
      priceApproved: true,
      available: true,
    });
    await productModel.create({
      categoryId: cat._id,
      slug: "garlic-bread",
      name: "Garlic Bread",
      price: null,
      priceApproved: false,
      available: false,
    });

    const customerId = new Types.ObjectId();
    const baseItem = {
      productId: String(prod._id),
      productSlug: "margherita",
      name: "Margherita Pizza",
      veg: true,
      quantity: 2,
      unitBasePricePaise: 20000,
      unitAddOnsPricePaise: 0,
      unitPricePaise: 20000,
      lineTotalPaise: 40000,
      unitPrice: 200,
      lineTotal: 400,
      note: "",
      addOns: [],
    };

    // Paid & Completed -> COUNTS (42000 paise)
    await orderModel.create({
      orderNumber: "HOM-1001",
      customerId,
      customer: { name: "A", email: "a@x.com", phone: "+919800000001" },
      delivery: { address: "Addr 1", landmark: "Gate 1", contact: "+919800000001" },
      manualDispatch: { booked: false },
      items: [baseItem],
      currency: "INR",
      totalPaise: 42000,
      total: 420,
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
    });

    // Pending payment / unpaid -> MUST NOT COUNT in revenue
    await orderModel.create({
      orderNumber: "HOM-1002",
      customerId,
      customer: { name: "B", email: "b@x.com", phone: "+919800000002" },
      delivery: { address: "Addr 2", landmark: "Gate 2", contact: "+919800000002" },
      manualDispatch: { booked: false },
      items: [{ ...baseItem, quantity: 5, lineTotalPaise: 100000, lineTotal: 1000 }],
      currency: "INR",
      totalPaise: 105000,
      total: 1050,
      status: OrderLifecycleStatus.PENDING_PAYMENT,
      paymentStatus: OrderPaymentStatus.FAILED,
    });

    // Cancelled + Refunded -> MUST NOT COUNT in revenue, tracks refund separately
    await orderModel.create({
      orderNumber: "HOM-1003",
      customerId,
      customer: { name: "C", email: "c@x.com", phone: "+919800000003" },
      delivery: { address: "Addr 3", landmark: "Gate 3", contact: "+919800000003" },
      manualDispatch: { booked: false },
      items: [baseItem],
      currency: "INR",
      totalPaise: 42000,
      total: 420,
      refundAmountPaise: 42000,
      status: OrderLifecycleStatus.CANCELLED,
      paymentStatus: OrderPaymentStatus.REFUNDED,
    });

    // Paid + Preparing -> COUNTS (21000 paise)
    await orderModel.create({
      orderNumber: "HOM-1004",
      customerId,
      customer: { name: "D", email: "d@x.com", phone: "+919800000004" },
      delivery: { address: "Addr 4", landmark: "Gate 4", contact: "+919800000004" },
      manualDispatch: { booked: false },
      items: [{ ...baseItem, quantity: 1, lineTotalPaise: 20000, lineTotal: 200 }],
      currency: "INR",
      totalPaise: 21000,
      total: 210,
      status: OrderLifecycleStatus.PREPARING,
      paymentStatus: OrderPaymentStatus.PAID,
    });

    const dash = await service.getAdminDashboard({});
    expect(dash.ordersSummary.totalOrders).toBe(4);
    expect(dash.ordersSummary.completedCount).toBe(1);
    expect(dash.ordersSummary.preparingCount).toBe(1);
    expect(dash.ordersSummary.cancelledCount).toBe(1);
    expect(dash.ordersSummary.pendingPaymentCount).toBe(1);

    expect(dash.revenueSummary.paidOrdersCount).toBe(2);
    expect(dash.revenueSummary.paidRevenuePaise).toBe(63000);
    expect(dash.revenueSummary.paidRevenue).toBe(630);
    expect(dash.revenueSummary.averageOrderValuePaise).toBe(31500);
    expect(dash.revenueSummary.failedPaymentsCount).toBe(1);
    expect(dash.revenueSummary.refundedOrdersCount).toBe(1);
    expect(dash.revenueSummary.refundedAmountPaise).toBe(42000);

    expect(dash.popularItems).toEqual([
      expect.objectContaining({
        name: "Margherita Pizza",
        quantitySold: 3,
        revenuePaise: 60000,
      }),
    ]);

    expect(dash.menuSummary).toEqual({
      totalCategories: 1,
      activeCategories: 1,
      totalProducts: 2,
      availableProducts: 1,
      unavailableProducts: 1,
      approvedPriceProducts: 1,
    });

    const analytics = await service.getAdminAnalytics({});
    expect(analytics.summary.paidRevenuePaise).toBe(63000);
    expect(analytics.categoryBreakdown).toEqual([
      expect.objectContaining({
        categoryName: "Pizza",
        ordersCount: 2,
        revenuePaise: 60000,
        sharePercent: 100,
      }),
    ]);

    // Manager dashboard exposes operational queue & stock without revenue data
    const mgr = await service.getManagerDashboard();
    expect(mgr.queueSummary.preparingCount).toBe(1);
    expect(mgr.queueSummary.completedCount).toBe(1);
    expect((mgr as unknown as Record<string, unknown>).revenueSummary).toBeUndefined();
  });

  it("rejects reversed analytics date ranges cleanly", async () => {
    await expect(
      service.getAdminAnalytics({ from: "2026-12-31", to: "2026-12-01" }),
    ).rejects.toThrow(BadRequestException);
  });

  it("uses MongoDB aggregate pipelines when Mongoose aggregate is available", async () => {
    const aggregateMock = jest
      .fn()
      .mockResolvedValueOnce([{ _id: OrderLifecycleStatus.COMPLETED, count: 2 }])
      .mockResolvedValueOnce([{ _id: null, paidOrdersCount: 2, paidRevenuePaise: 50000 }])
      .mockResolvedValueOnce([
        {
          _id: OrderPaymentStatus.PAID,
          count: 2,
          totalOrderPaise: 50000,
          refundedAmountPaise: 0,
        },
      ])
      .mockResolvedValueOnce([
        { _id: "Margherita Pizza", productId: "p1", quantitySold: 2, revenuePaise: 50000 },
      ]);

    const findMock = jest.fn().mockReturnValue({
      sort: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue([]),
      }),
    });

    const mongoService = new DashboardService(
      { aggregate: aggregateMock, find: findMock } as never,
      null,
      null,
      usersService as never,
      settingsService as never,
      ordersService as never,
      productsService as never,
    );

    const dash = await mongoService.getAdminDashboard({});
    expect(aggregateMock).toHaveBeenCalledTimes(4);
    expect(dash.revenueSummary.paidRevenuePaise).toBe(50000);
    expect(dash.popularItems[0]?.name).toBe("Margherita Pizza");
  });

  it("computes Asia/Kolkata dailySeries, hourlySeries, grossOrderValue, netCollected, pendingPaymentsCount, and date-filtered payments ledger", async () => {
    const istEveningUtc = new Date("2026-12-23T19:00:00.000Z"); // 2026-12-24 00:30 IST
    const earlierIstUtc = new Date("2026-12-22T08:00:00.000Z"); // 2026-12-22 13:30 IST

    const o1 = await orderModel.create({
      orderNumber: "HOM-IST-1",
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      totalPaise: 25000,
      total: 250,
      items: [],
    });
    o1.createdAt = istEveningUtc;

    const o2 = await orderModel.create({
      orderNumber: "HOM-IST-2",
      status: OrderLifecycleStatus.PENDING_PAYMENT,
      paymentStatus: OrderPaymentStatus.PENDING,
      totalPaise: 15000,
      total: 150,
      items: [],
    });
    o2.createdAt = istEveningUtc;

    const o3 = await orderModel.create({
      orderNumber: "HOM-IST-3",
      status: OrderLifecycleStatus.CANCELLED,
      paymentStatus: OrderPaymentStatus.REFUNDED,
      totalPaise: 10000,
      total: 100,
      refundAmountPaise: 10000,
      items: [],
    });
    o3.createdAt = earlierIstUtc;

    const analytics = await service.getAdminAnalytics({});
    expect(analytics.dailySeries).toEqual([
      { date: "2026-12-24", paidOrderCount: 1, revenuePaise: 25000, revenue: 250 },
    ]);
    expect(analytics.hourlySeries).toEqual([
      { hour: "00:00", paidOrderCount: 1, revenuePaise: 25000, revenue: 250 },
    ]);
    expect(analytics.summary.grossOrderValuePaise).toBe(35000);
    expect(analytics.summary.netCollectedPaise).toBe(25000);
    expect(analytics.summary.pendingPaymentsCount).toBe(1);

    const ledgerFiltered = await service.getAdminPaymentsLedger({
      from: "2026-12-23T18:30:00.000Z",
      to: "2026-12-24T18:29:59.999Z",
    });
    expect(ledgerFiltered.total).toBe(2);
    expect(ledgerFiltered.items.map((i) => i.orderNumber)).toEqual(
      expect.arrayContaining(["HOM-IST-1", "HOM-IST-2"]),
    );
  });

  it("accurately computes all 6 financial scenarios (PAID, REFUND_PENDING, REFUNDED, FAILED, cancelled PAID, archived) and true topProductsByRevenue", async () => {
    // Scenario 1: Successful payment, no refund (₹500)
    await orderModel.create({
      orderNumber: "HOM-FIN-1",
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      totalPaise: 50000,
      total: 500,
      items: [],
    });
    // Scenario 2: Successful payment, refund initiated but pending (₹300)
    await orderModel.create({
      orderNumber: "HOM-FIN-2",
      status: OrderLifecycleStatus.REJECTED,
      paymentStatus: OrderPaymentStatus.REFUND_PENDING,
      totalPaise: 30000,
      total: 300,
      refundAmountPaise: 30000,
      items: [],
    });
    // Scenario 3: Successful payment, refund completed (₹200)
    await orderModel.create({
      orderNumber: "HOM-FIN-3",
      status: OrderLifecycleStatus.CANCELLED,
      paymentStatus: OrderPaymentStatus.REFUNDED,
      totalPaise: 20000,
      total: 200,
      refundAmountPaise: 20000,
      items: [],
    });
    // Scenario 4: Failed payment (₹400 - NOT collected)
    await orderModel.create({
      orderNumber: "HOM-FIN-4",
      status: OrderLifecycleStatus.PENDING_PAYMENT,
      paymentStatus: OrderPaymentStatus.FAILED,
      totalPaise: 40000,
      total: 400,
      items: [],
    });
    // Scenario 5: Cancelled order with PAID status (₹250 - collected, excluded from active sales)
    await orderModel.create({
      orderNumber: "HOM-FIN-5",
      status: OrderLifecycleStatus.CANCELLED,
      paymentStatus: OrderPaymentStatus.PAID,
      totalPaise: 25000,
      total: 250,
      items: [],
    });
    // Scenario 6: Archived order (₹999 - excluded from operational reporting)
    await orderModel.create({
      orderNumber: "HOM-FIN-6",
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      totalPaise: 99900,
      total: 999,
      isArchived: true,
      items: [],
    });

    const analytics = await service.getAdminAnalytics({});
    // Gross collected = 500 + 300 (REFUND_PENDING) + 200 (REFUNDED) + 250 (cancelled PAID) = 1250
    expect(analytics.summary.grossOrderValuePaise).toBe(125000);
    // Completed refunds = 200
    expect(analytics.summary.refundedAmountPaise).toBe(20000);
    // Pending refunds = 300
    expect(analytics.summary.refundPendingCount).toBe(1);
    expect(analytics.summary.refundPendingAmountPaise).toBe(30000);
    // Net retained = Gross (1250) - Completed refunds (200) = 1050
    expect(analytics.summary.netCollectedPaise).toBe(105000);
    // Active paid order count = 1 (only HOM-FIN-1)
    expect(analytics.summary.paidOrdersCount).toBe(1);
    expect(analytics.summary.paidRevenuePaise).toBe(50000);

    // topProductsByRevenue ranks high-revenue items outside top-10 by quantity
    const items = [
      ...Array.from({ length: 11 }, (_, idx) => ({
        productId: `cheap-${idx}`,
        productSlug: `cheap-${idx}`,
        name: `Cheap Item ${idx}`,
        quantity: 5,
        lineTotalPaise: 5000,
      })),
      {
        productId: "premium-platter",
        productSlug: "premium-platter",
        name: "Premium Party Platter",
        quantity: 1,
        lineTotalPaise: 150000,
      },
    ];
    await orderModel.create({
      orderNumber: "HOM-FIN-TOP",
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      totalPaise: 205000,
      total: 2050,
      items,
    });

    const analyticsWithProducts = await service.getAdminAnalytics({});
    expect(analyticsWithProducts.topProducts.some((p) => p.name === "Premium Party Platter")).toBe(
      false,
    );
    expect(analyticsWithProducts.topProductsByRevenue[0]).toEqual(
      expect.objectContaining({
        name: "Premium Party Platter",
        quantitySold: 1,
        revenuePaise: 150000,
      }),
    );
  });

  it("computes customer overview, repeat purchases, IST ordering behaviour, growth comparison, category quantitySold, and paginated privacy-safe insights", async () => {
    const custA = new Types.ObjectId();
    const custB = new Types.ObjectId();

    (
      usersService as unknown as {
        listCustomerRegistrationTimeline: () => Promise<
          Array<{ id: string; name: string; createdAt?: Date }>
        >;
      }
    ).listCustomerRegistrationTimeline = jest.fn().mockResolvedValue([
      { id: String(custA), name: "Aarav", createdAt: new Date("2026-12-01T10:00:00.000Z") },
      { id: String(custB), name: "Priya", createdAt: new Date("2026-12-20T10:00:00.000Z") },
    ]);

    // Prior-period order for custA (makes custA a Returning customer in Dec 20-23)
    const prevOrder = await orderModel.create({
      orderNumber: "HOM-PREV-A1",
      customerId: custA,
      customer: { name: "Aarav", email: "a@example.com", phone: "+919900000001" },
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      totalPaise: 20000,
      total: 200,
      items: [],
    });
    prevOrder.createdAt = new Date("2026-12-17T10:00:00.000Z");

    // Current period (Dec 20..23 IST): custA places 2 more paid orders (returning), custB places 1 paid order (new)
    const currA1 = await orderModel.create({
      orderNumber: "HOM-CURR-A1",
      customerId: custA,
      customer: { name: "Aarav", email: "a@example.com", phone: "+919900000001" },
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      totalPaise: 30000,
      total: 300,
      items: [],
    });
    currA1.createdAt = new Date("2026-12-21T09:00:00.000Z"); // 14:30 IST

    const currA2 = await orderModel.create({
      orderNumber: "HOM-CURR-A2",
      customerId: custA,
      customer: { name: "Aarav", email: "a@example.com", phone: "+919900000001" },
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      totalPaise: 50000,
      total: 500,
      items: [],
    });
    currA2.createdAt = new Date("2026-12-21T15:00:00.000Z"); // 20:30 IST (6 hrs later)

    const currB1 = await orderModel.create({
      orderNumber: "HOM-CURR-B1",
      customerId: custB,
      customer: { name: "Priya", email: "b@example.com", phone: "+919900000002" },
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      totalPaise: 40000,
      total: 400,
      items: [],
    });
    currB1.createdAt = new Date("2026-12-22T09:00:00.000Z");

    // Fully refunded order for custB should be excluded from successful purchases
    const refB = await orderModel.create({
      orderNumber: "HOM-REF-B",
      customerId: custB,
      customer: { name: "Priya", email: "b@example.com", phone: "+919900000002" },
      status: OrderLifecycleStatus.CANCELLED,
      paymentStatus: OrderPaymentStatus.REFUNDED,
      totalPaise: 10000,
      total: 100,
      items: [],
    });
    refB.createdAt = new Date("2026-12-22T10:00:00.000Z");

    // Missing customerId paid order should not crash and increments unlinkedPaidOrdersCount
    const unlinked = await orderModel.create({
      orderNumber: "HOM-UNLINKED",
      status: OrderLifecycleStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      totalPaise: 10000,
      total: 100,
      items: [],
    });
    unlinked.createdAt = new Date("2026-12-22T11:00:00.000Z");

    const res = await service.getAdminCustomerAnalytics({
      from: "2026-12-19T18:30:00.000Z",
      to: "2026-12-23T18:29:59.999Z",
    });

    expect(res.customerOverview.newBuyingCustomers).toBe(1); // custB
    expect(res.customerOverview.returningCustomers).toBe(1); // custA
    expect(res.customerOverview.customersWithPaidOrders).toBe(2);
    expect(res.customerOverview.unlinkedPaidOrdersCount).toBe(1);
    expect(res.customerOverview.newCustomersInPeriod).toBe(1); // custB registered Dec 20

    expect(res.repeatPurchase.customersWith2PlusOrders).toBe(1); // custA has 2 in period
    expect(res.repeatPurchase.repeatCustomerRatePercent).toBe(50);
    expect(res.repeatPurchase.returningCustomerRevenuePaise).toBe(80000);

    expect(res.orderingBehaviour.avgHoursBetweenPurchases).toBe(6);
    expect(res.orderingBehaviour.newCustomerOrdersCount).toBe(1);
    expect(res.orderingBehaviour.returningCustomerOrdersCount).toBe(2);
    expect(res.orderingBehaviour.peakHours.length).toBeGreaterThan(0);
    expect(res.orderingBehaviour.weekdayBreakdown).toHaveLength(7);

    // Growth comparison: current revenue 130000 vs prev 20000 (+550%), newCustomers prev=0 -> null
    expect(res.growthComparison.current.revenuePaise).toBe(130000);
    expect(res.growthComparison.previous?.revenuePaise).toBe(20000);
    expect(res.growthComparison.revenueGrowthPercent).toBe(550);
    expect(res.growthComparison.newCustomersGrowthPercent).toBeNull();

    // Paginated customer insights (privacy-safe)
    const page1 = await service.getCustomerInsightsList({
      from: "2026-12-19T18:30:00.000Z",
      to: "2026-12-23T18:29:59.999Z",
      sortBy: "spending",
      page: 1,
      limit: 1,
    });
    expect(page1.total).toBe(2);
    expect(page1.totalPages).toBe(2);
    expect(page1.items[0]?.name).toBe("Aarav");
    expect(page1.items[0]?.totalSpentPaise).toBe(80000);
    expect((page1.items[0] as unknown as Record<string, unknown>).email).toBeUndefined();
    expect((page1.items[0] as unknown as Record<string, unknown>).phone).toBeUndefined();
  });
});
