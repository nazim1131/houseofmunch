import { Injectable, Logger, NotFoundException, Optional } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import type { AuthenticatedUser } from "../auth/decorators/auth.decorators";
import {
  AccountDeletionService,
  type AccountDeletionRequestView,
  type DeletionExecutionSummary,
  type PaginatedDeletionRequestsView,
} from "../auth/services/account-deletion.service";
import { SessionService } from "../auth/services/session.service";
import { AccountStatus } from "../common/enums/role.enum";
import { OrderLifecycleStatus, OrderPaymentStatus } from "../orders/enums/order.enum";
import type { ListOrdersQueryDto } from "../orders/dto/order.dto";
import { OrdersService, type OrderView, type PaginatedOrdersView } from "../orders/orders.service";
import { Order, type OrderDocument } from "../orders/schemas/order.schema";
import { paiseToRupees } from "../pricing/pricing.service";
import type { UserDocument } from "../users/schemas/user.schema";
import { UsersService } from "../users/users.service";
import type {
  ListAdminCustomersQueryDto,
  ListDeletionRequestsQueryDto,
  RejectDeletionRequestDto,
  UpdateCustomerStatusDto,
} from "./dto/admin-customers.dto";

export interface AdminCustomerSummaryView {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: AccountStatus;
  emailVerified: boolean;
  phoneVerified: boolean;
  ordersCount: number;
  paidOrdersCount: number;
  totalSpendPaise: number;
  totalSpend: number;
  currency: "INR";
  lastOrderNumber?: string;
  lastOrderAt?: string;
  createdAt?: string;
  lastLoginAt?: string;
}

export interface PaginatedAdminCustomersView {
  items: AdminCustomerSummaryView[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminCustomerDetailView {
  customer: AdminCustomerSummaryView;
  recentOrders: OrderView[];
}

interface CustomerOrderStats {
  ordersCount: number;
  paidOrdersCount: number;
  totalSpendPaise: number;
  lastOrderNumber?: string;
  lastOrderAt?: Date;
}

const EXCLUDED_REVENUE_ORDER_STATUSES = [
  OrderLifecycleStatus.PENDING_PAYMENT,
  OrderLifecycleStatus.CANCELLED,
  OrderLifecycleStatus.REJECTED,
] as const;

@Injectable()
export class AdminCustomersService {
  private readonly logger = new Logger(AdminCustomersService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly sessionService: SessionService,
    private readonly ordersService: OrdersService,
    @Optional()
    @InjectModel(Order.name)
    private readonly orderModel: Model<OrderDocument> | null,
    @Optional()
    private readonly accountDeletionService?: AccountDeletionService,
  ) {}

  private async getStatsByCustomerIds(
    customerIds: string[],
  ): Promise<Map<string, CustomerOrderStats>> {
    const map = new Map<string, CustomerOrderStats>();
    if (!this.orderModel || customerIds.length === 0) {
      return map;
    }

    const modelWithAggregate = this.orderModel as Model<OrderDocument> & {
      aggregate?: (pipeline: Record<string, unknown>[]) => Promise<
        Array<{
          _id: unknown;
          ordersCount: number;
          paidOrdersCount: number;
          totalSpendPaise: number;
          lastOrderNumber?: string;
          lastOrderAt?: Date;
        }>
      >;
    };

    const objectIds = customerIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));

    if (typeof modelWithAggregate.aggregate === "function" && objectIds.length > 0) {
      const aggregated = await modelWithAggregate.aggregate([
        { $match: { customerId: { $in: objectIds } } },
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: "$customerId",
            ordersCount: { $sum: 1 },
            paidOrdersCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$paymentStatus", OrderPaymentStatus.PAID] },
                      { $not: [{ $in: ["$status", [...EXCLUDED_REVENUE_ORDER_STATUSES]] }] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            totalSpendPaise: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$paymentStatus", OrderPaymentStatus.PAID] },
                      { $not: [{ $in: ["$status", [...EXCLUDED_REVENUE_ORDER_STATUSES]] }] },
                    ],
                  },
                  "$totalPaise",
                  0,
                ],
              },
            },
            lastOrderNumber: { $first: "$orderNumber" },
            lastOrderAt: { $first: "$createdAt" },
          },
        },
      ]);

      for (const row of aggregated) {
        map.set(String(row._id), {
          ordersCount: Number(row.ordersCount ?? 0),
          paidOrdersCount: Number(row.paidOrdersCount ?? 0),
          totalSpendPaise: Number(row.totalSpendPaise ?? 0),
          ...(row.lastOrderNumber ? { lastOrderNumber: String(row.lastOrderNumber) } : {}),
          ...(row.lastOrderAt ? { lastOrderAt: new Date(row.lastOrderAt) } : {}),
        });
      }
      return map;
    }

    const idSet = new Set(customerIds);
    const docs = await this.orderModel.find().sort({ createdAt: -1 }).exec();
    for (const order of docs) {
      const cid = String(order.customerId);
      if (!idSet.has(cid)) continue;
      const entry = map.get(cid) ?? {
        ordersCount: 0,
        paidOrdersCount: 0,
        totalSpendPaise: 0,
      };
      entry.ordersCount += 1;
      const isValidPaidRevenue =
        order.paymentStatus === OrderPaymentStatus.PAID &&
        !EXCLUDED_REVENUE_ORDER_STATUSES.includes(
          order.status as (typeof EXCLUDED_REVENUE_ORDER_STATUSES)[number],
        );
      if (isValidPaidRevenue) {
        entry.paidOrdersCount += 1;
        entry.totalSpendPaise += Number(order.totalPaise ?? 0);
      }
      if (!entry.lastOrderNumber && order.orderNumber) {
        entry.lastOrderNumber = order.orderNumber;
        entry.lastOrderAt = order.createdAt ? new Date(order.createdAt) : undefined;
      }
      map.set(cid, entry);
    }

    return map;
  }

  private toCustomerSummary(
    user: UserDocument,
    stats?: CustomerOrderStats,
  ): AdminCustomerSummaryView {
    const totalSpendPaise = stats?.totalSpendPaise ?? 0;
    return {
      id: String(user._id),
      name: user.name,
      email: user.email ?? "",
      phone: user.phone ?? "",
      status: user.status,
      emailVerified: Boolean(user.emailVerified),
      phoneVerified: Boolean(user.phoneVerified),
      ordersCount: stats?.ordersCount ?? 0,
      paidOrdersCount: stats?.paidOrdersCount ?? 0,
      totalSpendPaise,
      totalSpend: paiseToRupees(totalSpendPaise),
      currency: "INR",
      ...(stats?.lastOrderNumber ? { lastOrderNumber: stats.lastOrderNumber } : {}),
      ...(stats?.lastOrderAt ? { lastOrderAt: stats.lastOrderAt.toISOString() } : {}),
      ...(user.createdAt ? { createdAt: new Date(user.createdAt).toISOString() } : {}),
      ...(user.lastLoginAt ? { lastLoginAt: new Date(user.lastLoginAt).toISOString() } : {}),
    };
  }

  async listCustomers(query: ListAdminCustomersQueryDto): Promise<PaginatedAdminCustomersView> {
    const customers = await this.usersService.listCustomers(query.status);
    const search = query.search?.trim().toLowerCase() ?? "";

    const matchedUsers = search
      ? customers.filter((user) => {
          const haystack = `${user.name} ${user.email ?? ""} ${user.phone ?? ""}`.toLowerCase();
          return haystack.includes(search);
        })
      : customers;

    const statsMap = await this.getStatsByCustomerIds(matchedUsers.map((u) => String(u._id)));

    const summaries = matchedUsers
      .map((user) => this.toCustomerSummary(user, statsMap.get(String(user._id))))
      .filter((summary) => {
        if (query.orderBucket === "10_plus") return summary.ordersCount >= 10;
        if (query.orderBucket === "under_10") return summary.ordersCount < 10;
        return true;
      });

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const total = summaries.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    const start = (page - 1) * limit;

    return {
      items: summaries.slice(start, start + limit),
      total,
      page,
      limit,
      totalPages,
    };
  }

  async getCustomerDetail(customerId: string): Promise<AdminCustomerDetailView> {
    const user = await this.usersService.findCustomerById(customerId);
    if (!user) {
      throw new NotFoundException("Customer not found.");
    }

    const statsMap = await this.getStatsByCustomerIds([String(user._id)]);
    const recentOrders = await this.ordersService.listCustomerOrders(String(user._id), {
      page: 1,
      limit: 10,
    });

    return {
      customer: this.toCustomerSummary(user, statsMap.get(String(user._id))),
      recentOrders: recentOrders.items,
    };
  }

  async listCustomerOrders(
    customerId: string,
    query: ListOrdersQueryDto,
  ): Promise<PaginatedOrdersView> {
    const user = await this.usersService.findCustomerById(customerId);
    if (!user) {
      throw new NotFoundException("Customer not found.");
    }
    return this.ordersService.listCustomerOrders(String(user._id), query);
  }

  async updateCustomerStatus(
    customerId: string,
    dto: UpdateCustomerStatusDto,
    actor: AuthenticatedUser,
  ): Promise<AdminCustomerSummaryView> {
    const existing = await this.usersService.findCustomerById(customerId);
    if (!existing) {
      throw new NotFoundException("Customer not found.");
    }

    const updated = await this.usersService.setAccountStatus(String(existing._id), dto.status);
    if (!updated) {
      throw new NotFoundException("Customer not found.");
    }

    if (dto.status === AccountStatus.DISABLED) {
      await this.sessionService.revokeAllUserSessions(
        String(existing._id),
        "CUSTOMER_DISABLED_BY_ADMIN",
      );
    }

    this.logger.log(
      `Admin ${actor.id} set customer ${String(existing._id)} status=${dto.status}${dto.reason?.trim() ? " (reason supplied)" : ""}.`,
    );

    const statsMap = await this.getStatsByCustomerIds([String(existing._id)]);
    return this.toCustomerSummary(updated, statsMap.get(String(existing._id)));
  }

  async listDeletionRequests(
    query: ListDeletionRequestsQueryDto,
  ): Promise<PaginatedDeletionRequestsView> {
    if (!this.accountDeletionService) {
      return { items: [], pendingCount: 0, total: 0 };
    }
    return this.accountDeletionService.listDeletionRequests(query.status);
  }

  async approveDeletionRequest(
    requestId: string,
    actor: AuthenticatedUser,
  ): Promise<{
    alreadyCompleted: boolean;
    request: AccountDeletionRequestView;
    summary?: DeletionExecutionSummary;
  }> {
    if (!this.accountDeletionService) {
      throw new NotFoundException("Account deletion service is unavailable.");
    }
    return this.accountDeletionService.approveDeletionRequest(requestId, actor);
  }

  async rejectDeletionRequest(
    requestId: string,
    dto: RejectDeletionRequestDto,
    actor: AuthenticatedUser,
  ): Promise<AccountDeletionRequestView> {
    if (!this.accountDeletionService) {
      throw new NotFoundException("Account deletion service is unavailable.");
    }
    return this.accountDeletionService.rejectDeletionRequest(requestId, actor, dto?.reason);
  }

  async deleteCustomer(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<DeletionExecutionSummary> {
    if (!this.accountDeletionService) {
      throw new NotFoundException("Account deletion service is unavailable.");
    }
    return this.accountDeletionService.directDeleteCustomer(customerId, actor);
  }
}
