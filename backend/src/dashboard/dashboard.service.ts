import {
  BadRequestException,
  Injectable,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { Category, type CategoryDocument } from "../categories/schemas/category.schema";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../orders/enums/order.enum";
import { OrdersService, type OrderView } from "../orders/orders.service";
import { Order, type OrderDocument } from "../orders/schemas/order.schema";
import { paiseToRupees } from "../pricing/pricing.service";
import { ListProductsQueryDto } from "../products/dto/product.dto";
import { PaginatedProductsView, ProductsService } from "../products/products.service";
import { Product, type ProductDocument } from "../products/schemas/product.schema";
import { SettingsService, type PublicStoreStatusView } from "../settings/settings.service";
import { UsersService } from "../users/users.service";
import type {
  DashboardDateRangeDto,
  ListAdminPaymentsQueryDto,
  ListCustomerInsightsQueryDto,
  ListOperationalQueueQueryDto,
} from "./dto/dashboard.dto";

const ISO_DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const EXCLUDED_REVENUE_STATUSES = [
  OrderLifecycleStatus.PENDING_PAYMENT,
  OrderLifecycleStatus.CANCELLED,
  OrderLifecycleStatus.REJECTED,
] as const;

const ACTIVE_KITCHEN_STATUSES = [
  OrderLifecycleStatus.PENDING_ACCEPTANCE,
  OrderLifecycleStatus.CONFIRMED,
  OrderLifecycleStatus.PREPARING,
  OrderLifecycleStatus.READY,
] as const;

const ACTIVE_SUPPORT_STATUSES = [
  OrderLifecycleStatus.PENDING_PAYMENT,
  OrderLifecycleStatus.PENDING_ACCEPTANCE,
  OrderLifecycleStatus.CONFIRMED,
  OrderLifecycleStatus.PREPARING,
  OrderLifecycleStatus.READY,
] as const;

type AggregateCapableModel<T> = Model<T> & {
  aggregate?: (pipeline: Record<string, unknown>[]) => Promise<Array<Record<string, unknown>>>;
};

export interface OrdersStatusCountsSummary {
  totalOrders: number;
  pendingPaymentCount: number;
  pendingAcceptanceCount?: number;
  confirmedCount: number;
  preparingCount: number;
  readyCount: number;
  completedCount: number;
  cancelledCount: number;
  rejectedCount: number;
  activeKitchenCount: number;
}

export interface RevenueSummaryView {
  currency: "INR";
  paidOrdersCount: number;
  paidRevenuePaise: number;
  paidRevenue: number;
  grossOrderValuePaise: number;
  grossOrderValue: number;
  netCollectedPaise: number;
  netCollected: number;
  averageOrderValuePaise: number;
  averageOrderValue: number;
  refundedOrdersCount: number;
  refundedAmountPaise: number;
  refundedAmount: number;
  refundPendingCount: number;
  refundPendingAmountPaise: number;
  refundPendingAmount: number;
  failedPaymentsCount: number;
  pendingPaymentsCount: number;
}

export interface MenuInventorySummaryView {
  totalCategories: number;
  activeCategories: number;
  totalProducts: number;
  availableProducts: number;
  unavailableProducts: number;
  approvedPriceProducts: number;
}

export interface PopularItemStat {
  productId: string;
  name: string;
  quantitySold: number;
  revenuePaise: number;
  revenue: number;
}

export interface AdminDashboardView {
  range: { from: string | null; to: string | null };
  store: PublicStoreStatusView;
  ordersSummary: OrdersStatusCountsSummary;
  revenueSummary: RevenueSummaryView;
  menuSummary: MenuInventorySummaryView;
  customerSummary: {
    totalCustomers: number;
    activeCustomers: number;
    pendingVerificationCustomers: number;
    disabledCustomers: number;
  };
  popularItems: PopularItemStat[];
  recentOrders: OrderView[];
}

export interface AdminAnalyticsView {
  range: { from: string | null; to: string | null };
  summary: OrdersStatusCountsSummary & RevenueSummaryView;
  categoryBreakdown: Array<{
    categoryName: string;
    ordersCount: number;
    quantitySold: number;
    revenuePaise: number;
    revenue: number;
    sharePercent: number;
  }>;
  topProducts: PopularItemStat[];
  topProductsByRevenue: PopularItemStat[];
  dailySeries: Array<{
    date: string;
    paidOrderCount: number;
    revenuePaise: number;
    revenue: number;
  }>;
  hourlySeries: Array<{
    hour: string;
    paidOrderCount: number;
    revenuePaise: number;
    revenue: number;
  }>;
}

export interface CustomerInsightRow {
  customerId: string;
  name: string;
  paidOrdersCount: number;
  totalSpentPaise: number;
  totalSpent: number;
  lastOrderAt?: string;
}

export interface PaginatedCustomerInsightsView {
  items: CustomerInsightRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminCustomerAnalyticsView {
  range: {
    from: string | null;
    to: string | null;
    previousFrom: string | null;
    previousTo: string | null;
  };
  customerOverview: {
    totalRegisteredCustomers: number;
    newCustomersInPeriod: number;
    newBuyingCustomers: number;
    returningCustomers: number;
    customersWithPaidOrders: number;
    customersWithNoPaidOrders: number;
    unlinkedPaidOrdersCount: number;
  };
  repeatPurchase: {
    repeatCustomerRatePercent: number;
    customersWith2PlusOrders: number;
    customersWith3PlusOrders: number;
    customersWith5PlusOrders: number;
    averagePaidOrdersPerCustomer: number;
    returningCustomerRevenuePaise: number;
    returningCustomerRevenue: number;
  };
  orderingBehaviour: {
    peakHours: Array<{
      hour: string;
      orderCount: number;
      revenuePaise: number;
      revenue: number;
    }>;
    weekdayBreakdown: Array<{
      weekday: string;
      weekdayIndex: number;
      orderCount: number;
      revenuePaise: number;
      revenue: number;
    }>;
    avgHoursBetweenPurchases: number | null;
    newCustomerOrdersCount: number;
    returningCustomerOrdersCount: number;
    newCustomerRevenuePaise: number;
    newCustomerRevenue: number;
    returningCustomerRevenuePaise: number;
    returningCustomerRevenue: number;
  };
  growthComparison: {
    hasPreviousPeriod: boolean;
    current: {
      revenuePaise: number;
      revenue: number;
      ordersCount: number;
      buyingCustomersCount: number;
      newCustomersCount: number;
    };
    previous: {
      revenuePaise: number;
      revenue: number;
      ordersCount: number;
      buyingCustomersCount: number;
      newCustomersCount: number;
    } | null;
    revenueGrowthPercent: number | null;
    ordersGrowthPercent: number | null;
    customersGrowthPercent: number | null;
    newCustomersGrowthPercent: number | null;
  };
}

export interface AdminPaymentLedgerRow {
  orderId: string;
  orderNumber: string;
  customerName: string;
  currency: "INR";
  totalPaise: number;
  total: number;
  orderStatus: OrderLifecycleStatus;
  paymentStatus: OrderPaymentStatus;
  paymentMethod?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpayRefundId?: string;
  refundAmountPaise?: number;
  refundStatus?: string;
  paymentFailureReason?: string;
  createdAt?: string;
}

export interface AdminPaymentsLedgerView {
  summary: RevenueSummaryView;
  items: AdminPaymentLedgerRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ManagerDashboardView {
  store: PublicStoreStatusView;
  queueSummary: {
    pendingAcceptanceCount?: number;
    confirmedCount: number;
    preparingCount: number;
    readyCount: number;
    completedCount: number;
    activeKitchenCount: number;
  };
  menuSummary: {
    availableProducts: number;
    unavailableProducts: number;
  };
  activeOrders: OrderView[];
}

export interface ManagerCustomerSupportRow {
  orderNumber: string;
  orderStatus: OrderLifecycleStatus;
  customerName: string;
  customerPhone: string;
  deliveryArea: string;
  deliveryInstructions?: string;
  createdAt?: string;
}

export interface PaginatedManagerCustomersView {
  items: ManagerCustomerSupportRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface DeliveryQueueRow {
  orderId: string;
  orderNumber: string;
  orderStatus: OrderLifecycleStatus;
  customerName: string;
  customerPhone: string;
  address: string;
  landmark: string;
  deliveryInstructions?: string;
  manualDispatch: {
    booked: boolean;
    partnerLabel?: string;
    trackingReference?: string;
    notes?: string;
    updatedAt?: string;
  };
  createdAt?: string;
}

export interface PaginatedDeliveryQueueView {
  items: DeliveryQueueRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class DashboardService {
  constructor(
    @Optional()
    @InjectModel(Order.name)
    private readonly orderModel: AggregateCapableModel<OrderDocument> | null,
    @Optional()
    @InjectModel(Product.name)
    private readonly productModel: AggregateCapableModel<ProductDocument> | null,
    @Optional()
    @InjectModel(Category.name)
    private readonly categoryModel: AggregateCapableModel<CategoryDocument> | null,
    private readonly usersService: UsersService,
    private readonly settingsService: SettingsService,
    private readonly ordersService: OrdersService,
    private readonly productsService: ProductsService,
  ) {}

  private requireOrderModel(): AggregateCapableModel<OrderDocument> {
    if (!this.orderModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.orderModel;
  }

  private parseDateRange(query: DashboardDateRangeDto): {
    fromDate: Date | null;
    toDate: Date | null;
    fromIso: string | null;
    toIso: string | null;
    matchFilter: Record<string, unknown>;
  } {
    let fromDate: Date | null = null;
    let toDate: Date | null = null;

    if (query.from?.trim()) {
      const raw = query.from.trim();
      fromDate = ISO_DATE_ONLY_RE.test(raw) ? new Date(`${raw}T00:00:00.000Z`) : new Date(raw);
      if (Number.isNaN(fromDate.getTime())) {
        throw new BadRequestException("Invalid 'from' date parameter.");
      }
    }

    if (query.to?.trim()) {
      const raw = query.to.trim();
      toDate = ISO_DATE_ONLY_RE.test(raw) ? new Date(`${raw}T23:59:59.999Z`) : new Date(raw);
      if (Number.isNaN(toDate.getTime())) {
        throw new BadRequestException("Invalid 'to' date parameter.");
      }
    }

    if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
      throw new BadRequestException("Choose a valid date range with 'from' on or before 'to'.");
    }

    const matchFilter: Record<string, unknown> = {};
    if (fromDate || toDate) {
      matchFilter.createdAt = {
        ...(fromDate ? { $gte: fromDate } : {}),
        ...(toDate ? { $lt: new Date(toDate.getTime() + 1) } : {}),
      };
    }

    return {
      fromDate,
      toDate,
      fromIso: fromDate ? fromDate.toISOString() : null,
      toIso: toDate ? toDate.toISOString() : null,
      matchFilter,
    };
  }

  private isValidPaidRevenueOrder(order: Pick<OrderDocument, "status" | "paymentStatus">): boolean {
    return (
      order.paymentStatus === OrderPaymentStatus.PAID &&
      !EXCLUDED_REVENUE_STATUSES.includes(
        order.status as (typeof EXCLUDED_REVENUE_STATUSES)[number],
      )
    );
  }

  private emptyStatusCounts(): OrdersStatusCountsSummary {
    return {
      totalOrders: 0,
      pendingPaymentCount: 0,
      pendingAcceptanceCount: 0,
      confirmedCount: 0,
      preparingCount: 0,
      readyCount: 0,
      completedCount: 0,
      cancelledCount: 0,
      rejectedCount: 0,
      activeKitchenCount: 0,
    };
  }

  private emptyRevenueSummary(): RevenueSummaryView {
    return {
      currency: "INR",
      paidOrdersCount: 0,
      paidRevenuePaise: 0,
      paidRevenue: 0,
      grossOrderValuePaise: 0,
      grossOrderValue: 0,
      netCollectedPaise: 0,
      netCollected: 0,
      averageOrderValuePaise: 0,
      averageOrderValue: 0,
      refundedOrdersCount: 0,
      refundedAmountPaise: 0,
      refundedAmount: 0,
      refundPendingCount: 0,
      refundPendingAmountPaise: 0,
      refundPendingAmount: 0,
      failedPaymentsCount: 0,
      pendingPaymentsCount: 0,
    };
  }

  private async aggregateOrderMetrics(matchFilter: Record<string, unknown>): Promise<{
    ordersSummary: OrdersStatusCountsSummary;
    revenueSummary: RevenueSummaryView;
  }> {
    const model = this.requireOrderModel();
    const ordersSummary = this.emptyStatusCounts();
    const revenueSummary = this.emptyRevenueSummary();

    if (typeof model.aggregate === "function") {
      const stageMatch = Object.keys(matchFilter).length > 0 ? [{ $match: matchFilter }] : [];

      const [statusRows, revenueRows, refundRows] = await Promise.all([
        model.aggregate([...stageMatch, { $group: { _id: "$status", count: { $sum: 1 } } }]),
        model.aggregate([
          ...stageMatch,
          {
            $match: {
              paymentStatus: OrderPaymentStatus.PAID,
              status: { $nin: [...EXCLUDED_REVENUE_STATUSES] },
            },
          },
          {
            $group: {
              _id: null,
              paidOrdersCount: { $sum: 1 },
              paidRevenuePaise: { $sum: "$totalPaise" },
            },
          },
        ]),
        model.aggregate([
          ...stageMatch,
          {
            $group: {
              _id: "$paymentStatus",
              count: { $sum: 1 },
              totalOrderPaise: { $sum: "$totalPaise" },
              refundedAmountPaise: { $sum: { $ifNull: ["$refundAmountPaise", "$totalPaise"] } },
            },
          },
        ]),
      ]);

      for (const row of statusRows) {
        const count = Number(row.count ?? 0);
        ordersSummary.totalOrders += count;
        if (row._id === OrderLifecycleStatus.PENDING_PAYMENT)
          ordersSummary.pendingPaymentCount = count;
        if (row._id === OrderLifecycleStatus.PENDING_ACCEPTANCE)
          ordersSummary.pendingAcceptanceCount = count;
        if (row._id === OrderLifecycleStatus.CONFIRMED) ordersSummary.confirmedCount = count;
        if (row._id === OrderLifecycleStatus.PREPARING) ordersSummary.preparingCount = count;
        if (row._id === OrderLifecycleStatus.READY) ordersSummary.readyCount = count;
        if (row._id === OrderLifecycleStatus.COMPLETED) ordersSummary.completedCount = count;
        if (row._id === OrderLifecycleStatus.CANCELLED) ordersSummary.cancelledCount = count;
        if (row._id === OrderLifecycleStatus.REJECTED) ordersSummary.rejectedCount = count;
      }

      ordersSummary.activeKitchenCount =
        (ordersSummary.pendingAcceptanceCount ?? 0) +
        ordersSummary.confirmedCount +
        ordersSummary.preparingCount +
        ordersSummary.readyCount;

      const rev = revenueRows[0];
      if (rev) {
        revenueSummary.paidOrdersCount = Number(rev.paidOrdersCount ?? 0);
        revenueSummary.paidRevenuePaise = Number(rev.paidRevenuePaise ?? 0);
      }

      let grossCollectedPaise = 0;
      for (const row of refundRows) {
        if (
          row._id === OrderPaymentStatus.PAID ||
          row._id === OrderPaymentStatus.REFUND_PENDING ||
          row._id === OrderPaymentStatus.REFUNDED
        ) {
          grossCollectedPaise += Number(row.totalOrderPaise ?? 0);
        }
        if (row._id === OrderPaymentStatus.REFUNDED) {
          revenueSummary.refundedOrdersCount = Number(row.count ?? 0);
          revenueSummary.refundedAmountPaise = Number(row.refundedAmountPaise ?? 0);
        }
        if (row._id === OrderPaymentStatus.REFUND_PENDING) {
          revenueSummary.refundPendingCount = Number(row.count ?? 0);
          revenueSummary.refundPendingAmountPaise = Number(row.refundedAmountPaise ?? 0);
        }
        if (row._id === OrderPaymentStatus.FAILED) {
          revenueSummary.failedPaymentsCount = Number(row.count ?? 0);
        }
        if (row._id === OrderPaymentStatus.PENDING) {
          revenueSummary.pendingPaymentsCount = Number(row.count ?? 0);
        }
      }
      revenueSummary.grossOrderValuePaise = grossCollectedPaise;
    } else {
      const docs = await model.find(matchFilter).exec();
      let grossCollectedPaise = 0;
      for (const order of docs) {
        ordersSummary.totalOrders += 1;
        if (order.status === OrderLifecycleStatus.PENDING_PAYMENT) {
          ordersSummary.pendingPaymentCount += 1;
        } else if (order.status === OrderLifecycleStatus.PENDING_ACCEPTANCE) {
          ordersSummary.pendingAcceptanceCount = (ordersSummary.pendingAcceptanceCount ?? 0) + 1;
        } else if (order.status === OrderLifecycleStatus.CONFIRMED) {
          ordersSummary.confirmedCount += 1;
        } else if (order.status === OrderLifecycleStatus.PREPARING) {
          ordersSummary.preparingCount += 1;
        } else if (order.status === OrderLifecycleStatus.READY) {
          ordersSummary.readyCount += 1;
        } else if (order.status === OrderLifecycleStatus.COMPLETED) {
          ordersSummary.completedCount += 1;
        } else if (order.status === OrderLifecycleStatus.CANCELLED) {
          ordersSummary.cancelledCount += 1;
        } else if (order.status === OrderLifecycleStatus.REJECTED) {
          ordersSummary.rejectedCount += 1;
        }

        if (
          order.paymentStatus === OrderPaymentStatus.PAID ||
          order.paymentStatus === OrderPaymentStatus.REFUND_PENDING ||
          order.paymentStatus === OrderPaymentStatus.REFUNDED
        ) {
          grossCollectedPaise += Number(order.totalPaise ?? 0);
        }
        if (this.isValidPaidRevenueOrder(order)) {
          revenueSummary.paidOrdersCount += 1;
          revenueSummary.paidRevenuePaise += Number(order.totalPaise ?? 0);
        }
        if (order.paymentStatus === OrderPaymentStatus.REFUNDED) {
          revenueSummary.refundedOrdersCount += 1;
          revenueSummary.refundedAmountPaise += Number(
            order.refundAmountPaise ?? order.totalPaise ?? 0,
          );
        } else if (order.paymentStatus === OrderPaymentStatus.REFUND_PENDING) {
          revenueSummary.refundPendingCount += 1;
          revenueSummary.refundPendingAmountPaise += Number(
            order.refundAmountPaise ?? order.totalPaise ?? 0,
          );
        } else if (order.paymentStatus === OrderPaymentStatus.FAILED) {
          revenueSummary.failedPaymentsCount += 1;
        } else if (order.paymentStatus === OrderPaymentStatus.PENDING) {
          revenueSummary.pendingPaymentsCount += 1;
        }
      }
      revenueSummary.grossOrderValuePaise = grossCollectedPaise;

      ordersSummary.activeKitchenCount =
        (ordersSummary.pendingAcceptanceCount ?? 0) +
        ordersSummary.confirmedCount +
        ordersSummary.preparingCount +
        ordersSummary.readyCount;
    }

    revenueSummary.paidRevenue = paiseToRupees(revenueSummary.paidRevenuePaise);
    revenueSummary.refundedAmount = paiseToRupees(revenueSummary.refundedAmountPaise);
    revenueSummary.refundPendingAmount = paiseToRupees(revenueSummary.refundPendingAmountPaise);
    revenueSummary.grossOrderValue = paiseToRupees(revenueSummary.grossOrderValuePaise);
    revenueSummary.netCollectedPaise = Math.max(
      0,
      revenueSummary.grossOrderValuePaise - revenueSummary.refundedAmountPaise,
    );
    revenueSummary.netCollected = paiseToRupees(revenueSummary.netCollectedPaise);
    revenueSummary.averageOrderValuePaise =
      revenueSummary.paidOrdersCount > 0
        ? Math.round(revenueSummary.paidRevenuePaise / revenueSummary.paidOrdersCount)
        : 0;
    revenueSummary.averageOrderValue = paiseToRupees(revenueSummary.averageOrderValuePaise);

    return { ordersSummary, revenueSummary };
  }

  private async aggregateMenuSummary(): Promise<MenuInventorySummaryView> {
    const summary: MenuInventorySummaryView = {
      totalCategories: 0,
      activeCategories: 0,
      totalProducts: 0,
      availableProducts: 0,
      unavailableProducts: 0,
      approvedPriceProducts: 0,
    };

    if (this.categoryModel) {
      if (typeof this.categoryModel.aggregate === "function") {
        const rows = await this.categoryModel.aggregate([
          { $group: { _id: "$active", count: { $sum: 1 } } },
        ]);
        for (const row of rows) {
          const count = Number(row.count ?? 0);
          summary.totalCategories += count;
          if (row._id === true) summary.activeCategories = count;
        }
      } else {
        const cats = await this.categoryModel.find().exec();
        for (const cat of cats) {
          summary.totalCategories += 1;
          if (cat.active) summary.activeCategories += 1;
        }
      }
    }

    if (this.productModel) {
      if (typeof this.productModel.aggregate === "function") {
        const rows = await this.productModel.aggregate([
          {
            $group: {
              _id: null,
              totalProducts: { $sum: 1 },
              availableProducts: {
                $sum: { $cond: [{ $eq: ["$available", true] }, 1, 0] },
              },
              approvedPriceProducts: {
                $sum: {
                  $cond: [
                    {
                      $and: [{ $eq: ["$priceApproved", true] }, { $ne: ["$price", null] }],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ]);
        const row = rows[0];
        if (row) {
          summary.totalProducts = Number(row.totalProducts ?? 0);
          summary.availableProducts = Number(row.availableProducts ?? 0);
          summary.unavailableProducts = summary.totalProducts - summary.availableProducts;
          summary.approvedPriceProducts = Number(row.approvedPriceProducts ?? 0);
        }
      } else {
        const prods = await this.productModel.find().exec();
        for (const prod of prods) {
          summary.totalProducts += 1;
          if (prod.available) summary.availableProducts += 1;
          else summary.unavailableProducts += 1;
          if (prod.priceApproved === true && prod.price !== null) {
            summary.approvedPriceProducts += 1;
          }
        }
      }
    }

    return summary;
  }

  private async aggregatePopularItems(
    matchFilter: Record<string, unknown>,
    limit = 5,
    sortBy: "quantity" | "revenue" = "quantity",
  ): Promise<PopularItemStat[]> {
    const model = this.requireOrderModel();
    const paidMatch = {
      ...matchFilter,
      paymentStatus: OrderPaymentStatus.PAID,
      status: { $nin: [...EXCLUDED_REVENUE_STATUSES] },
    };

    if (typeof model.aggregate === "function") {
      const sortStage =
        sortBy === "revenue"
          ? { revenuePaise: -1, quantitySold: -1 }
          : { quantitySold: -1, revenuePaise: -1 };
      const rows = await model.aggregate([
        { $match: paidMatch },
        { $unwind: "$items" },
        {
          $group: {
            _id: "$items.name",
            productId: { $first: "$items.productId" },
            quantitySold: { $sum: "$items.quantity" },
            revenuePaise: { $sum: "$items.lineTotalPaise" },
          },
        },
        { $sort: sortStage },
        { $limit: limit },
      ]);

      return rows.map((row) => {
        const revenuePaise = Number(row.revenuePaise ?? 0);
        return {
          productId: String(row.productId ?? ""),
          name: String(row._id ?? "Unknown Item"),
          quantitySold: Number(row.quantitySold ?? 0),
          revenuePaise,
          revenue: paiseToRupees(revenuePaise),
        };
      });
    }

    const docs = await model.find(paidMatch).exec();
    const map = new Map<
      string,
      { productId: string; quantitySold: number; revenuePaise: number }
    >();

    for (const order of docs) {
      for (const item of order.items ?? []) {
        const existing = map.get(item.name) ?? {
          productId: item.productId,
          quantitySold: 0,
          revenuePaise: 0,
        };
        existing.quantitySold += Number(item.quantity ?? 0);
        existing.revenuePaise += Number(item.lineTotalPaise ?? 0);
        map.set(item.name, existing);
      }
    }

    return Array.from(map.entries())
      .map(([name, val]) => ({
        productId: val.productId,
        name,
        quantitySold: val.quantitySold,
        revenuePaise: val.revenuePaise,
        revenue: paiseToRupees(val.revenuePaise),
      }))
      .sort((a, b) =>
        sortBy === "revenue"
          ? b.revenuePaise - a.revenuePaise || b.quantitySold - a.quantitySold
          : b.quantitySold - a.quantitySold || b.revenuePaise - a.revenuePaise,
      )
      .slice(0, limit);
  }

  async getAdminDashboard(query: DashboardDateRangeDto): Promise<AdminDashboardView> {
    const { matchFilter, fromIso, toIso } = this.parseDateRange(query);
    const operationalFilter = { ...matchFilter, isArchived: { $ne: true } };
    const model = this.requireOrderModel();

    const [store, orderMetrics, menuSummary, customerSummary, popularItems, recentDocs] =
      await Promise.all([
        this.settingsService.getPublicStatus(),
        this.aggregateOrderMetrics(operationalFilter),
        this.aggregateMenuSummary(),
        this.usersService.getCustomerStatusSummary(),
        this.aggregatePopularItems(operationalFilter, 5),
        model.find(operationalFilter).sort({ createdAt: -1 }).exec(),
      ]);

    return {
      range: { from: fromIso, to: toIso },
      store,
      ordersSummary: orderMetrics.ordersSummary,
      revenueSummary: orderMetrics.revenueSummary,
      menuSummary,
      customerSummary,
      popularItems,
      recentOrders: recentDocs.slice(0, 5).map((doc) => this.ordersService.toView(doc)),
    };
  }

  async getAdminAnalytics(query: DashboardDateRangeDto): Promise<AdminAnalyticsView> {
    const { matchFilter, fromIso, toIso } = this.parseDateRange(query);
    const operationalFilter = { ...matchFilter, isArchived: { $ne: true } };
    const model = this.requireOrderModel();

    const [{ ordersSummary, revenueSummary }, topProducts, topProductsByRevenue, paidDocs] =
      await Promise.all([
        this.aggregateOrderMetrics(operationalFilter),
        this.aggregatePopularItems(operationalFilter, 10, "quantity"),
        this.aggregatePopularItems(operationalFilter, 10, "revenue"),
        model
          .find({
            ...operationalFilter,
            paymentStatus: OrderPaymentStatus.PAID,
            status: { $nin: [...EXCLUDED_REVENUE_STATUSES] },
          })
          .sort({ createdAt: 1 })
          .exec(),
      ]);

    const productCategoryById = new Map<string, string>();
    const productCategoryBySlug = new Map<string, string>();
    if (this.productModel && this.categoryModel) {
      const [cats, prods] = await Promise.all([
        this.categoryModel.find().exec(),
        this.productModel.find().exec(),
      ]);
      const catNames = new Map<string, string>();
      for (const cat of cats) {
        catNames.set(String(cat._id), cat.name);
      }
      for (const prod of prods) {
        const catName = catNames.get(String(prod.categoryId)) ?? "Uncategorized";
        productCategoryById.set(String(prod._id), catName);
        if (prod.slug) productCategoryBySlug.set(prod.slug, catName);
      }
    }

    const categoryStats = new Map<
      string,
      { orders: Set<string>; quantitySold: number; revenuePaise: number }
    >();
    const dailyStats = new Map<string, { paidOrderCount: number; revenuePaise: number }>();
    const hourlyStats = new Map<string, { paidOrderCount: number; revenuePaise: number }>();

    const istDateFmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const istHourFmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      hour12: false,
    });

    let totalLineRevenuePaise = 0;

    for (const order of paidDocs) {
      const createdDate = order.createdAt ? new Date(order.createdAt) : null;
      const dateKey = createdDate ? istDateFmt.format(createdDate) : "unknown";
      const dayEntry = dailyStats.get(dateKey) ?? { paidOrderCount: 0, revenuePaise: 0 };
      dayEntry.paidOrderCount += 1;
      dayEntry.revenuePaise += Number(order.totalPaise ?? 0);
      dailyStats.set(dateKey, dayEntry);

      if (createdDate) {
        const hourNum = istHourFmt.format(createdDate).padStart(2, "0");
        const hourKey = `${hourNum === "24" ? "00" : hourNum}:00`;
        const hourEntry = hourlyStats.get(hourKey) ?? { paidOrderCount: 0, revenuePaise: 0 };
        hourEntry.paidOrderCount += 1;
        hourEntry.revenuePaise += Number(order.totalPaise ?? 0);
        hourlyStats.set(hourKey, hourEntry);
      }

      for (const item of order.items ?? []) {
        const catName =
          productCategoryById.get(item.productId) ??
          productCategoryBySlug.get(item.productSlug) ??
          "Other";
        const catEntry = categoryStats.get(catName) ?? {
          orders: new Set<string>(),
          quantitySold: 0,
          revenuePaise: 0,
        };
        catEntry.orders.add(String(order._id));
        catEntry.quantitySold += Number(item.quantity ?? 0);
        const linePaise = Number(item.lineTotalPaise ?? 0);
        catEntry.revenuePaise += linePaise;
        totalLineRevenuePaise += linePaise;
        categoryStats.set(catName, catEntry);
      }
    }

    const categoryBreakdown = Array.from(categoryStats.entries())
      .map(([categoryName, val]) => ({
        categoryName,
        ordersCount: val.orders.size,
        quantitySold: val.quantitySold,
        revenuePaise: val.revenuePaise,
        revenue: paiseToRupees(val.revenuePaise),
        sharePercent:
          totalLineRevenuePaise > 0
            ? Math.round((val.revenuePaise / totalLineRevenuePaise) * 100)
            : 0,
      }))
      .sort((a, b) => b.revenuePaise - a.revenuePaise);

    const dailySeries = Array.from(dailyStats.entries())
      .map(([date, val]) => ({
        date,
        paidOrderCount: val.paidOrderCount,
        revenuePaise: val.revenuePaise,
        revenue: paiseToRupees(val.revenuePaise),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const hourlySeries = Array.from(hourlyStats.entries())
      .map(([hour, val]) => ({
        hour,
        paidOrderCount: val.paidOrderCount,
        revenuePaise: val.revenuePaise,
        revenue: paiseToRupees(val.revenuePaise),
      }))
      .sort((a, b) => a.hour.localeCompare(b.hour));

    return {
      range: { from: fromIso, to: toIso },
      summary: { ...ordersSummary, ...revenueSummary },
      categoryBreakdown,
      topProducts,
      topProductsByRevenue,
      dailySeries,
      hourlySeries,
    };
  }

  async getAdminPaymentsLedger(query: ListAdminPaymentsQueryDto): Promise<AdminPaymentsLedgerView> {
    const model = this.requireOrderModel();
    const { matchFilter } = this.parseDateRange({ from: query.from, to: query.to });
    const operationalFilter = { ...matchFilter, isArchived: { $ne: true } };
    const { revenueSummary } = await this.aggregateOrderMetrics(operationalFilter);

    const filter: Record<string, unknown> = { ...operationalFilter };
    if (query.paymentStatus) {
      filter.paymentStatus = query.paymentStatus;
    }

    const docs = await model.find(filter).sort({ createdAt: -1 }).exec();
    const search = query.search?.trim().replace(/^#/, "").toLowerCase() ?? "";

    const filtered = search
      ? docs.filter((order) => {
          const haystack =
            `${order.orderNumber} ${order.customer?.name ?? ""} ${order.razorpayOrderId ?? ""} ${order.razorpayPaymentId ?? ""} ${order.razorpayRefundId ?? ""}`.toLowerCase();
          return haystack.includes(search);
        })
      : docs;

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const total = filtered.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    const start = (page - 1) * limit;

    const items: AdminPaymentLedgerRow[] = filtered.slice(start, start + limit).map((doc) => ({
      orderId: String(doc._id),
      orderNumber: doc.orderNumber,
      customerName: doc.customer?.name ?? "",
      currency: "INR",
      totalPaise: doc.totalPaise,
      total: doc.total,
      orderStatus: doc.status,
      paymentStatus: doc.paymentStatus,
      ...(doc.paymentMethod ? { paymentMethod: doc.paymentMethod } : {}),
      ...(doc.razorpayOrderId ? { razorpayOrderId: doc.razorpayOrderId } : {}),
      ...(doc.razorpayPaymentId ? { razorpayPaymentId: doc.razorpayPaymentId } : {}),
      ...(doc.razorpayRefundId ? { razorpayRefundId: doc.razorpayRefundId } : {}),
      ...(doc.refundAmountPaise !== undefined ? { refundAmountPaise: doc.refundAmountPaise } : {}),
      ...(doc.refundStatus ? { refundStatus: doc.refundStatus } : {}),
      ...(doc.paymentFailureReason ? { paymentFailureReason: doc.paymentFailureReason } : {}),
      ...(doc.createdAt ? { createdAt: new Date(doc.createdAt).toISOString() } : {}),
    }));

    return {
      summary: revenueSummary,
      items,
      total,
      page,
      limit,
      totalPages,
    };
  }

  async getDeliveryQueue(query: ListOperationalQueueQueryDto): Promise<PaginatedDeliveryQueueView> {
    const model = this.requireOrderModel();
    const docs = await model
      .find({ status: { $in: [...ACTIVE_KITCHEN_STATUSES] }, isArchived: { $ne: true } })
      .sort({ createdAt: -1 })
      .exec();

    const search = query.search?.trim().replace(/^#/, "").toLowerCase() ?? "";
    const filtered = search
      ? docs.filter((order) => {
          const haystack =
            `${order.orderNumber} ${order.customer?.name ?? ""} ${order.delivery?.address ?? ""} ${order.delivery?.landmark ?? ""}`.toLowerCase();
          return haystack.includes(search);
        })
      : docs;

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const total = filtered.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    const start = (page - 1) * limit;

    return {
      items: filtered.slice(start, start + limit).map((doc) => ({
        orderId: String(doc._id),
        orderNumber: doc.orderNumber,
        orderStatus: doc.status,
        customerName: doc.customer?.name ?? "",
        customerPhone: doc.delivery?.contact ?? doc.customer?.phone ?? "",
        address: doc.delivery?.address ?? "",
        landmark: doc.delivery?.landmark ?? "",
        ...(doc.delivery?.deliveryInstructions
          ? { deliveryInstructions: doc.delivery.deliveryInstructions }
          : {}),
        manualDispatch: {
          booked: Boolean(doc.manualDispatch?.booked),
          ...(doc.manualDispatch?.partnerLabel
            ? { partnerLabel: doc.manualDispatch.partnerLabel }
            : {}),
          ...(doc.manualDispatch?.trackingReference
            ? { trackingReference: doc.manualDispatch.trackingReference }
            : {}),
          ...(doc.manualDispatch?.notes ? { notes: doc.manualDispatch.notes } : {}),
          ...(doc.manualDispatch?.updatedAt
            ? { updatedAt: new Date(doc.manualDispatch.updatedAt).toISOString() }
            : {}),
        },
        ...(doc.createdAt ? { createdAt: new Date(doc.createdAt).toISOString() } : {}),
      })),
      total,
      page,
      limit,
      totalPages,
    };
  }

  async getManagerDashboard(): Promise<ManagerDashboardView> {
    const model = this.requireOrderModel();
    const [store, orderMetrics, menuSummary, activeDocs] = await Promise.all([
      this.settingsService.getPublicStatus(),
      this.aggregateOrderMetrics({ isArchived: { $ne: true } }),
      this.aggregateMenuSummary(),
      model
        .find({ status: { $in: [...ACTIVE_KITCHEN_STATUSES] }, isArchived: { $ne: true } })
        .sort({ createdAt: -1 })
        .exec(),
    ]);

    return {
      store,
      queueSummary: {
        pendingAcceptanceCount: orderMetrics.ordersSummary.pendingAcceptanceCount ?? 0,
        confirmedCount: orderMetrics.ordersSummary.confirmedCount,
        preparingCount: orderMetrics.ordersSummary.preparingCount,
        readyCount: orderMetrics.ordersSummary.readyCount,
        completedCount: orderMetrics.ordersSummary.completedCount,
        activeKitchenCount: orderMetrics.ordersSummary.activeKitchenCount,
      },
      menuSummary: {
        availableProducts: menuSummary.availableProducts,
        unavailableProducts: menuSummary.unavailableProducts,
      },
      activeOrders: activeDocs.slice(0, 10).map((doc) => this.ordersService.toView(doc)),
    };
  }

  async getManagerCustomerSupportQueue(
    query: ListOperationalQueueQueryDto,
  ): Promise<PaginatedManagerCustomersView> {
    const model = this.requireOrderModel();
    const docs = await model
      .find({ status: { $in: [...ACTIVE_SUPPORT_STATUSES] }, isArchived: { $ne: true } })
      .sort({ createdAt: -1 })
      .exec();

    const search = query.search?.trim().replace(/^#/, "").toLowerCase() ?? "";
    const filtered = search
      ? docs.filter((order) => {
          const area = order.delivery?.landmark || order.delivery?.address || "";
          const haystack =
            `${order.orderNumber} ${order.customer?.name ?? ""} ${order.delivery?.contact ?? order.customer?.phone ?? ""} ${area}`.toLowerCase();
          return haystack.includes(search);
        })
      : docs;

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const total = filtered.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    const start = (page - 1) * limit;

    return {
      items: filtered.slice(start, start + limit).map((doc) => ({
        orderNumber: doc.orderNumber,
        orderStatus: doc.status,
        customerName: doc.customer?.name ?? "",
        customerPhone: doc.delivery?.contact ?? doc.customer?.phone ?? "",
        deliveryArea: doc.delivery?.landmark?.trim() || doc.delivery?.address || "",
        ...(doc.delivery?.deliveryInstructions
          ? { deliveryInstructions: doc.delivery.deliveryInstructions }
          : {}),
        ...(doc.createdAt ? { createdAt: new Date(doc.createdAt).toISOString() } : {}),
      })),
      total,
      page,
      limit,
      totalPages,
    };
  }

  async listManagerProducts(query: ListProductsQueryDto): Promise<PaginatedProductsView> {
    return this.productsService.listAdmin(query);
  }

  async getAdminAnalyticsCsv(query: DashboardDateRangeDto): Promise<{
    filename: string;
    csv: string;
  }> {
    const analytics = await this.getAdminAnalytics(query);
    const escapeCsvCell = (raw: string | number | null | undefined): string => {
      if (raw === null || raw === undefined) return "";
      if (typeof raw === "number") {
        return Number.isFinite(raw) ? String(raw) : "0";
      }
      const normalized = raw.replace(/\r?\n/g, " ").trim();
      const safe = /^[=+\-@\t\r]/.test(normalized) ? `'${normalized}` : normalized;
      if (/[",]/.test(safe) || safe !== normalized) {
        return `"${safe.replace(/"/g, '""')}"`;
      }
      return safe;
    };

    const row = (cells: Array<string | number | null | undefined>) =>
      cells.map(escapeCsvCell).join(",");

    const lines: string[] = [
      row(["Section", "Metric / Name", "Orders Count", "Units / Share", "INR Amount"]),
      row([
        "Summary",
        `Date Range (${analytics.range.from ?? "All"} to ${analytics.range.to ?? "All"})`,
        analytics.summary.totalOrders,
        `${analytics.summary.paidOrdersCount} paid`,
        analytics.summary.paidRevenue,
      ]),
      row([
        "Summary",
        "Average Paid Order Value (INR)",
        analytics.summary.paidOrdersCount,
        "-",
        analytics.summary.averageOrderValue,
      ]),
      row([
        "Summary",
        "Refunded Orders (INR)",
        analytics.summary.refundedOrdersCount,
        `${analytics.summary.refundPendingCount} pending`,
        analytics.summary.refundedAmount,
      ]),
    ];

    for (const cat of analytics.categoryBreakdown) {
      lines.push(
        row([
          "Category Performance",
          cat.categoryName,
          cat.ordersCount,
          `${cat.sharePercent}%`,
          cat.revenue,
        ]),
      );
    }

    for (const prod of analytics.topProducts) {
      lines.push(
        row(["Best-Selling Products", prod.name, "-", `${prod.quantitySold} units`, prod.revenue]),
      );
    }

    for (const day of analytics.dailySeries) {
      lines.push(row(["Daily Revenue", day.date, day.paidOrderCount, "-", day.revenue]));
    }

    const fromLabel = analytics.range.from ?? "all";
    const toLabel = analytics.range.to ?? "present";
    return {
      filename: `house-of-munch-analytics-${fromLabel}-to-${toLabel}.csv`.replace(
        /[^a-zA-Z0-9._-]/g,
        "-",
      ),
      csv: `${lines.join("\r\n")}\r\n`,
    };
  }

  private getCustomerIdSafe(order: OrderDocument): string | null {
    const raw = (order as unknown as { customerId?: unknown }).customerId;
    if (!raw) return null;
    const str = String(raw).trim();
    return str.length > 0 ? str : null;
  }

  private calcGrowthPercent(current: number, previous: number): number | null {
    if (previous <= 0) return null;
    return Math.round(((current - previous) / previous) * 1000) / 10;
  }

  async getAdminCustomerAnalytics(
    query: DashboardDateRangeDto,
  ): Promise<AdminCustomerAnalyticsView> {
    const model = this.requireOrderModel();
    const { fromDate, toDate, fromIso, toIso, matchFilter } = this.parseDateRange(query);

    let prevFromDate: Date | null = null;
    let prevToDate: Date | null = null;
    if (fromDate && toDate) {
      const durationMs = toDate.getTime() - fromDate.getTime() + 1;
      prevToDate = new Date(fromDate.getTime() - 1);
      prevFromDate = new Date(prevToDate.getTime() - durationMs + 1);
    }

    const basePaidFilter: Record<string, unknown> = {
      isArchived: { $ne: true },
      paymentStatus: OrderPaymentStatus.PAID,
      status: { $nin: [...EXCLUDED_REVENUE_STATUSES] },
    };

    const [allPaidDocs, customerSummary, customerTimeline] = await Promise.all([
      model.find(basePaidFilter).sort({ createdAt: 1 }).exec(),
      this.usersService.getCustomerStatusSummary(),
      typeof (
        this.usersService as unknown as {
          listCustomerRegistrationTimeline?: () => Promise<
            Array<{ id: string; name: string; createdAt?: Date }>
          >;
        }
      ).listCustomerRegistrationTimeline === "function"
        ? (
            this.usersService as unknown as {
              listCustomerRegistrationTimeline: () => Promise<
                Array<{ id: string; name: string; createdAt?: Date }>
              >;
            }
          ).listCustomerRegistrationTimeline()
        : Promise.resolve([]),
    ]);

    const firstPaidOrderAtByCustomer = new Map<string, number>();
    const lifetimePaidCustomers = new Set<string>();
    for (const order of allPaidDocs) {
      const cid = this.getCustomerIdSafe(order);
      if (!cid) continue;
      lifetimePaidCustomers.add(cid);
      const ts = order.createdAt ? new Date(order.createdAt).getTime() : 0;
      const prev = firstPaidOrderAtByCustomer.get(cid);
      if (prev === undefined || ts < prev) {
        firstPaidOrderAtByCustomer.set(cid, ts);
      }
    }

    const periodDocs =
      matchFilter.createdAt !== undefined
        ? allPaidDocs.filter((order) => {
            const ts = order.createdAt ? new Date(order.createdAt).getTime() : 0;
            if (fromDate && ts < fromDate.getTime()) return false;
            if (toDate && ts > toDate.getTime()) return false;
            return true;
          })
        : allPaidDocs;

    const istHourFmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      hour12: false,
    });
    const istWeekdayFmt = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
    });
    const weekdayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const weekdayMap = new Map<string, { orderCount: number; revenuePaise: number }>(
      weekdayNames.map((w) => [w, { orderCount: 0, revenuePaise: 0 }]),
    );
    const hourMap = new Map<string, { orderCount: number; revenuePaise: number }>();

    const periodOrdersByCustomer = new Map<string, number[]>();
    let unlinkedPaidOrdersCount = 0;
    let newCustomerOrdersCount = 0;
    let returningCustomerOrdersCount = 0;
    let newCustomerRevenuePaise = 0;
    let returningCustomerRevenuePaise = 0;
    let currentRevenuePaise = 0;
    const newBuyingCustomerIds = new Set<string>();
    const returningBuyingCustomerIds = new Set<string>();

    for (const order of periodDocs) {
      const orderPaise = Number(order.totalPaise ?? 0);
      currentRevenuePaise += orderPaise;

      if (order.createdAt) {
        const dt = new Date(order.createdAt);
        const hRaw = istHourFmt.format(dt).padStart(2, "0");
        const hourKey = `${hRaw === "24" ? "00" : hRaw}:00`;
        const hEntry = hourMap.get(hourKey) ?? { orderCount: 0, revenuePaise: 0 };
        hEntry.orderCount += 1;
        hEntry.revenuePaise += orderPaise;
        hourMap.set(hourKey, hEntry);

        const wd = istWeekdayFmt.format(dt);
        const wEntry = weekdayMap.get(wd);
        if (wEntry) {
          wEntry.orderCount += 1;
          wEntry.revenuePaise += orderPaise;
        }
      }

      const cid = this.getCustomerIdSafe(order);
      if (!cid) {
        unlinkedPaidOrdersCount += 1;
        continue;
      }

      const ts = order.createdAt ? new Date(order.createdAt).getTime() : 0;
      const list = periodOrdersByCustomer.get(cid) ?? [];
      list.push(ts);
      periodOrdersByCustomer.set(cid, list);

      const firstTs = firstPaidOrderAtByCustomer.get(cid) ?? ts;
      const isReturning = fromDate ? firstTs < fromDate.getTime() : firstTs < ts;
      if (isReturning) {
        returningBuyingCustomerIds.add(cid);
        returningCustomerOrdersCount += 1;
        returningCustomerRevenuePaise += orderPaise;
      } else {
        newBuyingCustomerIds.add(cid);
        newCustomerOrdersCount += 1;
        newCustomerRevenuePaise += orderPaise;
      }
    }

    const customersWithPaidOrders = periodOrdersByCustomer.size;
    let customersWith2PlusOrders = 0;
    let customersWith3PlusOrders = 0;
    let customersWith5PlusOrders = 0;
    let totalLinkedOrders = 0;
    let totalIntervalHours = 0;
    let intervalCount = 0;

    for (const timestamps of periodOrdersByCustomer.values()) {
      const count = timestamps.length;
      totalLinkedOrders += count;
      if (count >= 2) customersWith2PlusOrders += 1;
      if (count >= 3) customersWith3PlusOrders += 1;
      if (count >= 5) customersWith5PlusOrders += 1;

      if (count >= 2) {
        const sorted = [...timestamps].sort((a, b) => a - b);
        for (let i = 1; i < sorted.length; i++) {
          totalIntervalHours += (sorted[i] - sorted[i - 1]) / 3_600_000;
          intervalCount += 1;
        }
      }
    }

    const newCustomersInPeriod = customerTimeline.filter((c) => {
      if (!c.createdAt) return !fromDate && !toDate;
      const ts = new Date(c.createdAt).getTime();
      if (fromDate && ts < fromDate.getTime()) return false;
      if (toDate && ts > toDate.getTime()) return false;
      return true;
    }).length;

    const customersWithNoPaidOrders = Math.max(
      0,
      customerSummary.totalCustomers - lifetimePaidCustomers.size,
    );

    const repeatCustomerRatePercent =
      customersWithPaidOrders > 0
        ? Math.round((customersWith2PlusOrders / customersWithPaidOrders) * 1000) / 10
        : 0;
    const averagePaidOrdersPerCustomer =
      customersWithPaidOrders > 0
        ? Math.round((totalLinkedOrders / customersWithPaidOrders) * 100) / 100
        : 0;
    const avgHoursBetweenPurchases =
      intervalCount > 0 ? Math.round((totalIntervalHours / intervalCount) * 10) / 10 : null;

    const peakHours = Array.from(hourMap.entries())
      .map(([hour, val]) => ({
        hour,
        orderCount: val.orderCount,
        revenuePaise: val.revenuePaise,
        revenue: paiseToRupees(val.revenuePaise),
      }))
      .sort((a, b) => b.orderCount - a.orderCount || b.revenuePaise - a.revenuePaise);

    const weekdayBreakdown = weekdayNames.map((weekday, weekdayIndex) => {
      const val = weekdayMap.get(weekday) ?? { orderCount: 0, revenuePaise: 0 };
      return {
        weekday,
        weekdayIndex,
        orderCount: val.orderCount,
        revenuePaise: val.revenuePaise,
        revenue: paiseToRupees(val.revenuePaise),
      };
    });

    let previousBlock: AdminCustomerAnalyticsView["growthComparison"]["previous"] = null;
    if (prevFromDate && prevToDate) {
      let prevRevPaise = 0;
      let prevOrders = 0;
      const prevCustomers = new Set<string>();
      for (const order of allPaidDocs) {
        const ts = order.createdAt ? new Date(order.createdAt).getTime() : 0;
        if (ts >= prevFromDate.getTime() && ts <= prevToDate.getTime()) {
          prevOrders += 1;
          prevRevPaise += Number(order.totalPaise ?? 0);
          const cid = this.getCustomerIdSafe(order);
          if (cid) prevCustomers.add(cid);
        }
      }
      const prevNewCustomers = customerTimeline.filter((c) => {
        if (!c.createdAt) return false;
        const ts = new Date(c.createdAt).getTime();
        return ts >= prevFromDate.getTime() && ts <= prevToDate.getTime();
      }).length;
      previousBlock = {
        revenuePaise: prevRevPaise,
        revenue: paiseToRupees(prevRevPaise),
        ordersCount: prevOrders,
        buyingCustomersCount: prevCustomers.size,
        newCustomersCount: prevNewCustomers,
      };
    }

    return {
      range: {
        from: fromIso,
        to: toIso,
        previousFrom: prevFromDate ? prevFromDate.toISOString() : null,
        previousTo: prevToDate ? prevToDate.toISOString() : null,
      },
      customerOverview: {
        totalRegisteredCustomers: customerSummary.totalCustomers,
        newCustomersInPeriod,
        newBuyingCustomers: newBuyingCustomerIds.size,
        returningCustomers: returningBuyingCustomerIds.size,
        customersWithPaidOrders,
        customersWithNoPaidOrders,
        unlinkedPaidOrdersCount,
      },
      repeatPurchase: {
        repeatCustomerRatePercent,
        customersWith2PlusOrders,
        customersWith3PlusOrders,
        customersWith5PlusOrders,
        averagePaidOrdersPerCustomer,
        returningCustomerRevenuePaise,
        returningCustomerRevenue: paiseToRupees(returningCustomerRevenuePaise),
      },
      orderingBehaviour: {
        peakHours,
        weekdayBreakdown,
        avgHoursBetweenPurchases,
        newCustomerOrdersCount,
        returningCustomerOrdersCount,
        newCustomerRevenuePaise,
        newCustomerRevenue: paiseToRupees(newCustomerRevenuePaise),
        returningCustomerRevenuePaise,
        returningCustomerRevenue: paiseToRupees(returningCustomerRevenuePaise),
      },
      growthComparison: {
        hasPreviousPeriod: Boolean(previousBlock),
        current: {
          revenuePaise: currentRevenuePaise,
          revenue: paiseToRupees(currentRevenuePaise),
          ordersCount: periodDocs.length,
          buyingCustomersCount: customersWithPaidOrders,
          newCustomersCount: newCustomersInPeriod,
        },
        previous: previousBlock,
        revenueGrowthPercent: previousBlock
          ? this.calcGrowthPercent(currentRevenuePaise, previousBlock.revenuePaise)
          : null,
        ordersGrowthPercent: previousBlock
          ? this.calcGrowthPercent(periodDocs.length, previousBlock.ordersCount)
          : null,
        customersGrowthPercent: previousBlock
          ? this.calcGrowthPercent(customersWithPaidOrders, previousBlock.buyingCustomersCount)
          : null,
        newCustomersGrowthPercent: previousBlock
          ? this.calcGrowthPercent(newCustomersInPeriod, previousBlock.newCustomersCount)
          : null,
      },
    };
  }

  async getCustomerInsightsList(
    query: ListCustomerInsightsQueryDto,
  ): Promise<PaginatedCustomerInsightsView> {
    const model = this.requireOrderModel();
    const { matchFilter } = this.parseDateRange({ from: query.from, to: query.to });

    const paidDocs = await model
      .find({
        ...matchFilter,
        isArchived: { $ne: true },
        paymentStatus: OrderPaymentStatus.PAID,
        status: { $nin: [...EXCLUDED_REVENUE_STATUSES] },
      })
      .sort({ createdAt: -1 })
      .exec();

    const byCustomer = new Map<
      string,
      {
        customerId: string;
        name: string;
        paidOrdersCount: number;
        totalSpentPaise: number;
        lastOrderAtMs: number;
      }
    >();

    for (const order of paidDocs) {
      const cid = this.getCustomerIdSafe(order);
      if (!cid) continue;
      const ts = order.createdAt ? new Date(order.createdAt).getTime() : 0;
      const existing = byCustomer.get(cid);
      if (existing) {
        existing.paidOrdersCount += 1;
        existing.totalSpentPaise += Number(order.totalPaise ?? 0);
        if (ts > existing.lastOrderAtMs) {
          existing.lastOrderAtMs = ts;
          if (order.customer?.name) existing.name = order.customer.name;
        }
      } else {
        byCustomer.set(cid, {
          customerId: cid,
          name: order.customer?.name?.trim() || "Customer",
          paidOrdersCount: 1,
          totalSpentPaise: Number(order.totalPaise ?? 0),
          lastOrderAtMs: ts,
        });
      }
    }

    const sortBy = query.sortBy ?? "spending";
    const allRows = Array.from(byCustomer.values()).sort((a, b) => {
      if (sortBy === "frequency") {
        return b.paidOrdersCount - a.paidOrdersCount || b.totalSpentPaise - a.totalSpentPaise;
      }
      if (sortBy === "recent") {
        return b.lastOrderAtMs - a.lastOrderAtMs || b.totalSpentPaise - a.totalSpentPaise;
      }
      return b.totalSpentPaise - a.totalSpentPaise || b.paidOrdersCount - a.paidOrdersCount;
    });

    const page = query.page ?? 1;
    const limit = query.limit ?? 15;
    const total = allRows.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    const start = (page - 1) * limit;

    return {
      items: allRows.slice(start, start + limit).map((row) => ({
        customerId: row.customerId,
        name: row.name,
        paidOrdersCount: row.paidOrdersCount,
        totalSpentPaise: row.totalSpentPaise,
        totalSpent: paiseToRupees(row.totalSpentPaise),
        ...(row.lastOrderAtMs > 0
          ? { lastOrderAt: new Date(row.lastOrderAtMs).toISOString() }
          : {}),
      })),
      total,
      page,
      limit,
      totalPages,
    };
  }
}
