import { Injectable, Logger } from "@nestjs/common";
import type { Server } from "socket.io";
import { Role } from "../common/enums/role.enum";
import { OrderLifecycleStatus } from "../orders/enums/order.enum";
import type { OrderView } from "../orders/orders.service";

export interface KitchenQueueRealtimeView {
  _id: string;
  id: string;
  orderNumber: string;
  status: OrderLifecycleStatus;
  displayStatus: string;
  items: Array<{
    name: string;
    veg: boolean;
    quantity: number;
    note: string;
    addOns: Array<{ name: string; shortName?: string }>;
  }>;
  orderNotes: string;
  prepMinutes: number;
  prepExtensionMinutes: number;
  preparingAt?: string;
  estimatedReadyAt?: string;
  manualDispatch: OrderView["manualDispatch"];
  createdAt?: string;
  updatedAt?: string;
}

export type OrderRealtimeEventName = "order:created" | "order:confirmed" | "order:updated";

const KITCHEN_VISIBLE_STATUSES = new Set<OrderLifecycleStatus>([
  OrderLifecycleStatus.PENDING_ACCEPTANCE,
  OrderLifecycleStatus.CONFIRMED,
  OrderLifecycleStatus.PREPARING,
  OrderLifecycleStatus.READY,
  OrderLifecycleStatus.COMPLETED,
  OrderLifecycleStatus.CANCELLED,
  OrderLifecycleStatus.REJECTED,
]);

export function toKitchenQueueRealtimeView(order: OrderView): KitchenQueueRealtimeView {
  return {
    _id: order._id,
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    displayStatus: order.displayStatus,
    items: (order.items ?? []).map((item) => ({
      name: item.name,
      veg: item.veg,
      quantity: item.quantity,
      note: item.note,
      addOns: (item.addOns ?? []).map((a) => ({
        name: a.name,
        ...(a.shortName ? { shortName: a.shortName } : {}),
      })),
    })),
    orderNotes: order.orderNotes,
    prepMinutes: order.prepMinutes,
    prepExtensionMinutes: order.prepExtensionMinutes,
    ...(order.preparingAt ? { preparingAt: order.preparingAt } : {}),
    ...(order.estimatedReadyAt ? { estimatedReadyAt: order.estimatedReadyAt } : {}),
    manualDispatch: order.manualDispatch,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

@Injectable()
export class OrdersRealtimeService {
  private readonly logger = new Logger(OrdersRealtimeService.name);
  private server: Server | null = null;

  attachServer(server: Server): void {
    this.server = server;
  }

  emitOrderEvent(eventName: OrderRealtimeEventName, order: OrderView): void {
    if (!this.server) {
      return;
    }

    try {
      const customerRoom = `customer:${order.customerId}`;
      const orderRoom = `order:${order.orderNumber}`;

      this.server.to(customerRoom).emit(eventName, { order });
      this.server.to(orderRoom).emit(eventName, { order });

      this.server.to("role:admin").emit(eventName, { order });
      if (eventName === "order:confirmed") {
        this.server.to("role:admin").emit("admin:order_incoming", { order });
      }

      if (KITCHEN_VISIBLE_STATUSES.has(order.status)) {
        const kitchenPayload = toKitchenQueueRealtimeView(order);
        this.server.to("role:kitchen").emit("kitchen:order_updated", {
          event: eventName,
          order: kitchenPayload,
        });
      }
    } catch {
      this.logger.warn(
        `Failed to broadcast Socket.IO event ${eventName} for order #${order.orderNumber}.`,
      );
    }
  }

  emitInAppNotification(
    targetRole: Role,
    targetUserId: string | null | undefined,
    notification: object,
  ): void {
    if (!this.server) {
      return;
    }

    try {
      if (targetRole === Role.ADMIN) {
        this.server.to("role:admin").emit("notification:new", { notification });
      } else if (targetRole === Role.MANAGER) {
        this.server.to("role:kitchen").emit("notification:new", { notification });
      } else if (targetRole === Role.CUSTOMER && targetUserId) {
        this.server.to(`customer:${targetUserId}`).emit("notification:new", { notification });
      }
    } catch {
      this.logger.warn("Failed to broadcast notification:new Socket.IO event.");
    }
  }
}
