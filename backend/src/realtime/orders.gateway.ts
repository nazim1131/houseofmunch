import { Logger, Optional } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from "@nestjs/websockets";
import { Model, Types } from "mongoose";
import type { Server, Socket } from "socket.io";
import type { AuthenticatedUser } from "../auth/decorators/auth.decorators";
import { ACCESS_COOKIE_NAME, AuthTokenService } from "../auth/services/auth-token.service";
import { SessionService } from "../auth/services/session.service";
import { Permission } from "../common/enums/permission.enum";
import { AccountStatus, Role } from "../common/enums/role.enum";
import { resolveAllowedOrigins } from "../config/configuration";
import {
  mapOrderDisplayStatus,
  canCustomerCancelOrder,
  OrderLifecycleStatus,
} from "../orders/enums/order.enum";
import type { OrderView } from "../orders/orders.service";
import { Order, type OrderDocument } from "../orders/schemas/order.schema";
import { serializeOrderPrepTiming } from "../orders/utils/order-timing.util";
import { UsersService } from "../users/users.service";
import { OrdersRealtimeService, toKitchenQueueRealtimeView } from "./orders-realtime.service";

function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function isObjectIdString(value: string): boolean {
  return Types.ObjectId.isValid(value) && new Types.ObjectId(value).toString() === value;
}

function serializeOrderDocument(doc: OrderDocument): OrderView {
  const prepTiming = serializeOrderPrepTiming(doc);
  return {
    _id: String(doc._id),
    id: doc.orderNumber,
    orderNumber: doc.orderNumber,
    customerId: String(doc.customerId),
    customer: {
      name: doc.customer.name,
      email: doc.customer.email,
      phone: doc.customer.phone,
    },
    delivery: {
      address: doc.delivery.address,
      landmark: doc.delivery.landmark,
      contact: doc.delivery.contact,
      ...(doc.delivery.latitude !== undefined ? { latitude: doc.delivery.latitude } : {}),
      ...(doc.delivery.longitude !== undefined ? { longitude: doc.delivery.longitude } : {}),
      ...(doc.delivery.mapPinLabel ? { mapPinLabel: doc.delivery.mapPinLabel } : {}),
      ...(doc.delivery.deliveryInstructions
        ? { deliveryInstructions: doc.delivery.deliveryInstructions }
        : {}),
    },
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
    items: (doc.items ?? []).map((item) => ({
      productId: item.productId,
      productSlug: item.productSlug,
      name: item.name,
      veg: Boolean(item.veg),
      quantity: item.quantity,
      unitBasePricePaise: item.unitBasePricePaise,
      unitAddOnsPricePaise: item.unitAddOnsPricePaise,
      unitPricePaise: item.unitPricePaise,
      lineTotalPaise: item.lineTotalPaise,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
      note: item.note,
      addOns: (item.addOns ?? []).map((a) => ({
        optionId: a.optionId,
        groupId: a.groupId,
        groupName: a.groupName,
        name: a.name,
        ...(a.shortName ? { shortName: a.shortName } : {}),
        pricePaise: a.pricePaise,
        price: a.price,
      })),
    })),
    currency: "INR",
    itemsSubtotalPaise: doc.itemsSubtotalPaise,
    addOnsSubtotalPaise: doc.addOnsSubtotalPaise,
    subtotalPaise: doc.subtotalPaise,
    deliveryFeePaise: doc.deliveryFeePaise ?? 0,
    taxTotalPaise: doc.taxTotalPaise,
    totalPaise: doc.totalPaise,
    itemsSubtotal: doc.itemsSubtotal,
    addOnsSubtotal: doc.addOnsSubtotal,
    subtotal: doc.subtotal,
    deliveryFee: doc.deliveryFee ?? 0,
    taxTotal: doc.taxTotal,
    total: doc.total,
    taxLines: (doc.taxLines ?? []).map((line) => ({
      id: line.id,
      label: line.label,
      shortLabel: line.shortLabel,
      ratePercent: line.ratePercent,
      amountPaise: line.amountPaise,
      amount: line.amount,
    })),
    orderNotes: doc.orderNotes ?? "",
    prepMinutes: doc.prepMinutes ?? 15,
    prepExtensionMinutes: doc.prepExtensionMinutes ?? 0,
    ...prepTiming,
    status: doc.status,
    displayStatus: mapOrderDisplayStatus(doc.status),
    paymentStatus: doc.paymentStatus,
    canCancel: canCustomerCancelOrder(doc.status),
    ...(doc.razorpayOrderId ? { razorpayOrderId: doc.razorpayOrderId } : {}),
    ...(doc.razorpayPaymentId ? { razorpayPaymentId: doc.razorpayPaymentId } : {}),
    ...(doc.paymentMethod ? { paymentMethod: doc.paymentMethod } : {}),
    ...(doc.paymentFailureReason ? { paymentFailureReason: doc.paymentFailureReason } : {}),
    ...(doc.razorpayRefundId ? { razorpayRefundId: doc.razorpayRefundId } : {}),
    ...(doc.refundAmountPaise !== undefined ? { refundAmountPaise: doc.refundAmountPaise } : {}),
    ...(doc.refundStatus ? { refundStatus: doc.refundStatus } : {}),
    ...(doc.refundedAt ? { refundedAt: new Date(doc.refundedAt).toISOString() } : {}),
    ...(doc.cancellationReason ? { cancellationReason: doc.cancellationReason } : {}),
    ...(doc.cancelledBy ? { cancelledBy: doc.cancelledBy } : {}),
    ...(doc.rejectionReason ? { rejectionReason: doc.rejectionReason } : {}),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
  };
}

@WebSocketGateway({
  namespace: "/realtime",
  cors: {
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const allowed = new Set(resolveAllowedOrigins());
      callback(null, allowed.has(origin));
    },
    credentials: true,
  },
})
export class OrdersGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(OrdersGateway.name);

  constructor(
    private readonly authTokenService: AuthTokenService,
    private readonly sessionService: SessionService,
    private readonly usersService: UsersService,
    private readonly realtimeService: OrdersRealtimeService,
    @Optional()
    @InjectModel(Order.name)
    private readonly orderModel: Model<OrderDocument> | null,
  ) {}

  afterInit(server: Server): void {
    this.realtimeService.attachServer(server);
  }

  private extractToken(client: Socket): string | null {
    const cookieToken = parseCookieValue(client.handshake.headers.cookie, ACCESS_COOKIE_NAME);
    if (cookieToken) return cookieToken;

    const authToken =
      typeof client.handshake.auth?.token === "string" ? client.handshake.auth.token.trim() : "";
    if (authToken) return authToken;

    const authHeader = client.handshake.headers.authorization;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      return authHeader.slice(7).trim() || null;
    }

    return null;
  }

  async handleConnection(client: Socket): Promise<void> {
    try {
      const origin = client.handshake.headers.origin;
      if (origin) {
        const allowed = new Set(resolveAllowedOrigins());
        if (!allowed.has(origin)) {
          client.emit("auth:error", { message: "Origin not permitted." });
          client.disconnect(true);
          return;
        }
      }

      const token = this.extractToken(client);
      if (!token) {
        client.emit("auth:error", { message: "Authentication token required." });
        client.disconnect(true);
        return;
      }

      const payload = await this.authTokenService.verifyAccessToken(token);
      const sessionActive = await this.sessionService.isSessionActive(payload.sid);
      if (!sessionActive) {
        client.emit("auth:error", { message: "Session is revoked or expired." });
        client.disconnect(true);
        return;
      }

      const user = await this.usersService.findById(payload.sub);
      if (!user || user.status !== AccountStatus.ACTIVE || user.role !== payload.role) {
        client.emit("auth:error", { message: "Account is unavailable or disabled." });
        client.disconnect(true);
        return;
      }

      const authUser: AuthenticatedUser = {
        id: String(user._id),
        name: user.name,
        role: user.role,
        permissions: [...(user.permissions ?? [])],
        sessionId: payload.sid,
      };
      (client.data as { user?: AuthenticatedUser }).user = authUser;

      if (authUser.role === Role.CUSTOMER) {
        await client.join(`customer:${authUser.id}`);
      } else if (authUser.role === Role.ADMIN) {
        await client.join("role:admin");
        await client.join("role:kitchen");
      } else if (authUser.role === Role.MANAGER) {
        if (!authUser.permissions.includes(Permission.MANAGER_OPERATIONS_READ)) {
          client.emit("auth:error", { message: "Insufficient permissions for operations stream." });
          client.disconnect(true);
          return;
        }
        await client.join("role:manager");
        await client.join("role:kitchen");
      } else {
        client.disconnect(true);
        return;
      }

      client.emit("realtime:ready", {
        userId: authUser.id,
        role: authUser.role,
      });
    } catch {
      client.emit("auth:error", { message: "Invalid or expired authentication token." });
      client.disconnect(true);
    }
  }

  handleDisconnect(_client: Socket): void {
    // Cleanup handled automatically by Socket.IO room memberships.
  }

  private async requireAuthenticatedSocket(client: Socket): Promise<AuthenticatedUser | null> {
    const user = (client.data as { user?: AuthenticatedUser }).user;
    if (!user) {
      client.disconnect(true);
      return null;
    }
    const active = await this.sessionService.isSessionActive(user.sessionId);
    if (!active) {
      client.emit("auth:error", { message: "Session has expired." });
      client.disconnect(true);
      return null;
    }
    return user;
  }

  @SubscribeMessage("order:subscribe")
  async handleOrderSubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { orderIdOrNumber?: string },
  ) {
    const user = await this.requireAuthenticatedSocket(client);
    if (!user) {
      return { ok: false, error: "Unauthorized" };
    }

    const rawId = body?.orderIdOrNumber?.trim();
    if (!rawId || !this.orderModel) {
      return { ok: false, error: "Order identifier is required." };
    }

    const filter: Record<string, unknown> = isObjectIdString(rawId)
      ? { _id: new Types.ObjectId(rawId) }
      : { orderNumber: rawId };

    if (user.role === Role.CUSTOMER) {
      filter.customerId = new Types.ObjectId(user.id);
    } else if (user.role === Role.MANAGER) {
      filter.isArchived = { $ne: true };
      if (!user.permissions.includes(Permission.MANAGER_OPERATIONS_READ)) {
        return { ok: false, error: "Forbidden" };
      }
    }

    const doc = await this.orderModel.findOne(filter).exec();
    if (!doc) {
      return { ok: false, error: "Order not found." };
    }

    const orderView = serializeOrderDocument(doc);
    if (user.role === Role.CUSTOMER || user.role === Role.ADMIN) {
      await client.join(`order:${orderView.orderNumber}`);
    }

    return {
      ok: true,
      order: user.role === Role.MANAGER ? toKitchenQueueRealtimeView(orderView) : orderView,
    };
  }

  @SubscribeMessage("realtime:sync")
  async handleReconnectSync(
    @ConnectedSocket() client: Socket,
    @MessageBody() body?: { since?: string },
  ) {
    const user = await this.requireAuthenticatedSocket(client);
    if (!user) {
      return { ok: false, error: "Unauthorized" };
    }

    if (!this.orderModel) {
      return { ok: true, orders: [] };
    }

    const sinceDate = body?.since ? new Date(body.since) : null;
    const hasValidSince = Boolean(sinceDate && !Number.isNaN(sinceDate.getTime()));

    if (user.role === Role.CUSTOMER) {
      const customerFilter: Record<string, unknown> = {
        customerId: new Types.ObjectId(user.id),
      };
      if (hasValidSince && sinceDate) {
        customerFilter.updatedAt = { $gte: sinceDate };
      }
      const docs = await this.orderModel
        .find(customerFilter)
        .sort({ createdAt: -1 })
        .limit(hasValidSince ? 25 : 10)
        .exec();

      const serialized = docs.map(serializeOrderDocument);
      for (const order of serialized) {
        if (
          [
            OrderLifecycleStatus.PENDING_PAYMENT,
            OrderLifecycleStatus.PENDING_ACCEPTANCE,
            OrderLifecycleStatus.CONFIRMED,
            OrderLifecycleStatus.PREPARING,
            OrderLifecycleStatus.READY,
          ].includes(order.status)
        ) {
          await client.join(`order:${order.orderNumber}`);
        }
      }

      return { ok: true, orders: serialized };
    }

    if (
      user.role === Role.MANAGER &&
      !user.permissions.includes(Permission.MANAGER_OPERATIONS_READ)
    ) {
      this.logger.warn(`Manager ${user.id} missing read permission for realtime:sync.`);
      return { ok: false, error: "Forbidden" };
    }

    const staffFilter: Record<string, unknown> = {
      isArchived: { $ne: true },
    };
    if (hasValidSince && sinceDate) {
      staffFilter.updatedAt = { $gte: sinceDate };
    } else {
      staffFilter.status = {
        $in: [
          OrderLifecycleStatus.PENDING_ACCEPTANCE,
          OrderLifecycleStatus.CONFIRMED,
          OrderLifecycleStatus.PREPARING,
          OrderLifecycleStatus.READY,
        ],
      };
    }

    const docs = await this.orderModel.find(staffFilter).sort({ createdAt: -1 }).limit(25).exec();

    const serialized = docs.map(serializeOrderDocument);
    return {
      ok: true,
      orders: user.role === Role.MANAGER ? serialized.map(toKitchenQueueRealtimeView) : serialized,
    };
  }
}
