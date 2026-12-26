import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import type { AuthenticatedUser } from "../auth/decorators/auth.decorators";
import { Role } from "../common/enums/role.enum";
import { isObjectIdString } from "../common/utils/menu.util";
import type { OrderView } from "../orders/orders.service";
import { OrdersRealtimeService } from "../realtime/orders-realtime.service";
import {
  InAppNotification,
  type InAppNotificationCategory,
  type InAppNotificationDocument,
} from "./schemas/in-app-notification.schema";
import type { OrderNotificationEventType } from "./schemas/notification-log.schema";

function isMongoDuplicateError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === 11000
  );
}

export interface InAppNotificationView {
  id: string;
  targetRole: Role;
  category: InAppNotificationCategory;
  eventType: string;
  title: string;
  description: string;
  orderId?: string;
  orderNumber?: string;
  actionable: boolean;
  read: boolean;
  createdAt?: string;
}

export interface PaginatedInAppNotificationsView {
  items: InAppNotificationView[];
  unreadCount: number;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface AudienceNotificationDraft {
  targetRole: Role;
  targetUserId: string | null;
  category: InAppNotificationCategory;
  title: string;
  description: string;
  actionable: boolean;
}

function buildAudienceDrafts(input: {
  eventType: OrderNotificationEventType;
  order: OrderView;
  meta?: { reason?: string; refundId?: string };
}): AudienceNotificationDraft[] {
  const { eventType, order, meta } = input;
  const orderRef = `#${order.orderNumber}`;
  const customerName = order.customer?.name || "Customer";
  const reasonNote = meta?.reason ? ` Reason: ${meta.reason}` : "";

  const drafts: AudienceNotificationDraft[] = [];

  switch (eventType) {
    case "PAYMENT_CONFIRMED":
      drafts.push({
        targetRole: Role.ADMIN,
        targetUserId: null,
        category: "Orders",
        title: `Incoming Paid Order ${orderRef}`,
        description: `${customerName} placed a paid order (${order.items.length} item(s)). Ready for review.`,
        actionable: true,
      });
      drafts.push({
        targetRole: Role.MANAGER,
        targetUserId: null,
        category: "Kitchen",
        title: `Confirmed Kitchen Order ${orderRef}`,
        description: `${order.items.length} item(s) awaiting kitchen preparation (${order.prepMinutes}m prep).`,
        actionable: true,
      });
      if (order.customerId) {
        drafts.push({
          targetRole: Role.CUSTOMER,
          targetUserId: order.customerId,
          category: "Orders",
          title: `Payment Confirmed for ${orderRef}`,
          description: `Your order has been received by the kitchen (${order.prepMinutes} mins estimated prep).`,
          actionable: false,
        });
      }
      break;

    case "ORDER_PREPARING":
      drafts.push({
        targetRole: Role.ADMIN,
        targetUserId: null,
        category: "Orders",
        title: `Order ${orderRef} Preparing`,
        description: `${customerName}'s order is now being prepared in the kitchen.`,
        actionable: false,
      });
      drafts.push({
        targetRole: Role.MANAGER,
        targetUserId: null,
        category: "Kitchen",
        title: `Kitchen Prep Started ${orderRef}`,
        description: `Mark ready once all ${order.items.length} item(s) finish cooking.`,
        actionable: true,
      });
      if (order.customerId) {
        drafts.push({
          targetRole: Role.CUSTOMER,
          targetUserId: order.customerId,
          category: "Orders",
          title: `Kitchen Preparing ${orderRef}`,
          description: `Our kitchen has started preparing your food.`,
          actionable: false,
        });
      }
      break;

    case "ORDER_READY":
      drafts.push({
        targetRole: Role.ADMIN,
        targetUserId: null,
        category: "Orders",
        title: `Order ${orderRef} Ready for Pickup`,
        description: `Ready for external courier handoff (${customerName}).`,
        actionable: true,
      });
      drafts.push({
        targetRole: Role.MANAGER,
        targetUserId: null,
        category: "Kitchen",
        title: `Order ${orderRef} Marked Ready`,
        description: `Ready at kitchen dispatch counter.`,
        actionable: false,
      });
      if (order.customerId) {
        drafts.push({
          targetRole: Role.CUSTOMER,
          targetUserId: order.customerId,
          category: "Orders",
          title: `Order ${orderRef} Ready`,
          description: `Your food is freshly packed and ready for delivery handoff.`,
          actionable: false,
        });
      }
      break;

    case "ORDER_COMPLETED":
      drafts.push({
        targetRole: Role.ADMIN,
        targetUserId: null,
        category: "Orders",
        title: `Order ${orderRef} Completed`,
        description: `Order for ${customerName} has been completed.`,
        actionable: false,
      });
      drafts.push({
        targetRole: Role.MANAGER,
        targetUserId: null,
        category: "Kitchen",
        title: `Order ${orderRef} Completed`,
        description: `Completed and closed from active shift queue.`,
        actionable: false,
      });
      if (order.customerId) {
        drafts.push({
          targetRole: Role.CUSTOMER,
          targetUserId: order.customerId,
          category: "Orders",
          title: `Order ${orderRef} Delivered / Completed`,
          description: `Thank you for ordering with House of Munch.`,
          actionable: false,
        });
      }
      break;

    case "ORDER_CANCELLED":
    case "ORDER_REJECTED":
      drafts.push({
        targetRole: Role.ADMIN,
        targetUserId: null,
        category: "Orders",
        title: `Order ${orderRef} ${eventType === "ORDER_CANCELLED" ? "Cancelled" : "Rejected"}`,
        description: `${customerName}'s order was ${eventType === "ORDER_CANCELLED" ? "cancelled" : "rejected"}.${reasonNote}`,
        actionable: true,
      });
      drafts.push({
        targetRole: Role.MANAGER,
        targetUserId: null,
        category: "Kitchen",
        title: `Order ${orderRef} Closed`,
        description: `Remove ${orderRef} from active kitchen preparation.`,
        actionable: false,
      });
      if (order.customerId) {
        drafts.push({
          targetRole: Role.CUSTOMER,
          targetUserId: order.customerId,
          category: "Orders",
          title: `Order ${orderRef} ${eventType === "ORDER_CANCELLED" ? "Cancelled" : "Rejected"}`,
          description: `Your order status was updated.${reasonNote}`,
          actionable: false,
        });
      }
      break;

    case "REFUND_INITIATED":
    case "REFUND_PROCESSED":
    case "REFUND_FAILED":
      drafts.push({
        targetRole: Role.ADMIN,
        targetUserId: null,
        category: eventType === "REFUND_FAILED" ? "System" : "Payments",
        title:
          eventType === "REFUND_FAILED"
            ? `Refund Failed Alert ${orderRef}`
            : eventType === "REFUND_PROCESSED"
              ? `Refund Completed ${orderRef}`
              : `Refund Initiated ${orderRef}`,
        description: `Payment refund update for ${customerName}${meta?.refundId ? ` (Ref ${meta.refundId})` : ""}.`,
        actionable: eventType === "REFUND_FAILED",
      });
      if (order.customerId) {
        drafts.push({
          targetRole: Role.CUSTOMER,
          targetUserId: order.customerId,
          category: "Payments",
          title:
            eventType === "REFUND_PROCESSED"
              ? `Refund Completed for ${orderRef}`
              : eventType === "REFUND_FAILED"
                ? `Refund Needs Review for ${orderRef}`
                : `Refund Initiated for ${orderRef}`,
          description: `Razorpay refund status updated for order ${orderRef}.`,
          actionable: false,
        });
      }
      break;

    case "ORDER_CREATED":
    default:
      drafts.push({
        targetRole: Role.ADMIN,
        targetUserId: null,
        category: "Orders",
        title: `Pending Payment Order ${orderRef}`,
        description: `${customerName} initialized checkout (${order.items.length} item(s)). Awaiting Razorpay payment.`,
        actionable: false,
      });
      break;
  }

  return drafts;
}

@Injectable()
export class InAppNotificationsService {
  private readonly logger = new Logger(InAppNotificationsService.name);

  constructor(
    @Optional()
    @InjectModel(InAppNotification.name)
    private readonly notificationModel: Model<InAppNotificationDocument> | null,
    @Optional()
    private readonly ordersRealtimeService?: OrdersRealtimeService,
  ) {}

  private toView(doc: InAppNotificationDocument, viewerId: string): InAppNotificationView {
    const readBy = Array.isArray(doc.readByUserIds) ? doc.readByUserIds : [];
    const createdAtValue = (doc as { createdAt?: Date | string }).createdAt;
    const createdAtIso =
      createdAtValue instanceof Date
        ? createdAtValue.toISOString()
        : typeof createdAtValue === "string"
          ? createdAtValue
          : undefined;

    return {
      id: String(doc._id),
      targetRole: doc.targetRole,
      category: doc.category,
      eventType: doc.eventType,
      title: doc.title,
      description: doc.description,
      ...(doc.orderId ? { orderId: doc.orderId } : {}),
      ...(doc.orderNumber ? { orderNumber: doc.orderNumber } : {}),
      actionable: Boolean(doc.actionable),
      read: readBy.includes(viewerId),
      ...(createdAtIso ? { createdAt: createdAtIso } : {}),
    };
  }

  private buildScopeFilter(user: AuthenticatedUser): Record<string, unknown> {
    if (user.role === Role.CUSTOMER) {
      return { targetRole: Role.CUSTOMER, targetUserId: user.id };
    }
    if (user.role === Role.MANAGER) {
      return { targetRole: Role.MANAGER };
    }
    return { targetRole: Role.ADMIN };
  }

  async recordOrderEventNotification(input: {
    eventType: OrderNotificationEventType;
    order: OrderView;
    dedupeKeySuffix?: string;
    meta?: { reason?: string; refundId?: string };
  }): Promise<void> {
    if (!this.notificationModel) {
      return;
    }

    const suffix = input.dedupeKeySuffix ? `:${input.dedupeKeySuffix}` : "";
    const drafts = buildAudienceDrafts(input);

    for (const draft of drafts) {
      const userScope = draft.targetUserId ?? "role";
      const dedupeKey = `${draft.targetRole}:${userScope}:${input.eventType}:${input.order._id}${suffix}`;
      try {
        const created = await this.notificationModel.create({
          dedupeKey,
          targetRole: draft.targetRole,
          targetUserId: draft.targetUserId,
          category: draft.category,
          eventType: input.eventType,
          title: draft.title,
          description: draft.description,
          orderId: input.order._id,
          orderNumber: input.order.orderNumber,
          actionable: draft.actionable,
          readByUserIds: [],
        });
        this.ordersRealtimeService?.emitInAppNotification(
          draft.targetRole,
          draft.targetUserId,
          this.toView(created, draft.targetUserId ?? "__unread__"),
        );
      } catch (err) {
        if (!isMongoDuplicateError(err)) {
          this.logger.warn(`Unable to persist in-app notification ${dedupeKey}.`);
        }
      }
    }
  }

  async listForUser(
    user: AuthenticatedUser,
    query: { filter?: string; page?: number; limit?: number },
  ): Promise<PaginatedInAppNotificationsView> {
    if (!this.notificationModel) {
      return {
        items: [],
        unreadCount: 0,
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      };
    }

    const scopeFilter = this.buildScopeFilter(user);
    const allDocs = await this.notificationModel.find(scopeFilter).sort({ createdAt: -1 }).exec();

    const mapped = allDocs.map((doc) => this.toView(doc, user.id));
    const unreadCount = mapped.filter((item) => !item.read).length;

    const filter = (query.filter ?? "All").trim();
    const filtered = mapped.filter((item) => {
      if (!filter || filter.toLowerCase() === "all") return true;
      if (filter.toLowerCase() === "unread") return !item.read;
      if (filter.toLowerCase() === "actionable") return item.actionable;
      return item.category.toLowerCase() === filter.toLowerCase();
    });

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const total = filtered.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    const start = (page - 1) * limit;

    return {
      items: filtered.slice(start, start + limit),
      unreadCount,
      total,
      page,
      limit,
      totalPages,
    };
  }

  async getUnreadCount(user: AuthenticatedUser): Promise<{ unreadCount: number }> {
    if (!this.notificationModel) {
      return { unreadCount: 0 };
    }
    const scopeFilter = this.buildScopeFilter(user);
    const docs = await this.notificationModel.find(scopeFilter).exec();
    const unreadCount = docs.filter((doc) => !(doc.readByUserIds ?? []).includes(user.id)).length;
    return { unreadCount };
  }

  async markRead(
    user: AuthenticatedUser,
    id: string,
    read = true,
  ): Promise<{ notification: InAppNotificationView; unreadCount: number }> {
    if (!this.notificationModel) {
      throw new NotFoundException("Notification not found.");
    }
    if (!id.trim()) {
      throw new BadRequestException("Notification identifier is required.");
    }
    if (!isObjectIdString(id.trim())) {
      throw new NotFoundException("Notification not found.");
    }

    const scopeFilter = this.buildScopeFilter(user);
    const existing = await this.notificationModel.findOne({ _id: id, ...scopeFilter }).exec();
    if (!existing) {
      throw new NotFoundException("Notification not found.");
    }

    const currentReadBy = new Set<string>(existing.readByUserIds ?? []);
    if (read) {
      currentReadBy.add(user.id);
    } else {
      currentReadBy.delete(user.id);
    }
    existing.readByUserIds = Array.from(currentReadBy);
    await existing.save();

    const { unreadCount } = await this.getUnreadCount(user);
    return {
      notification: this.toView(existing, user.id),
      unreadCount,
    };
  }

  async markAllRead(user: AuthenticatedUser): Promise<{ unreadCount: number }> {
    if (!this.notificationModel) {
      return { unreadCount: 0 };
    }
    const scopeFilter = this.buildScopeFilter(user);
    await this.notificationModel
      .updateMany(scopeFilter, { $addToSet: { readByUserIds: user.id } })
      .exec();
    return { unreadCount: 0 };
  }
}
