import { io, type Socket } from "socket.io-client";
import { getSocketServerOrigin, isApiConfigured } from "@/services/api";
import { mapBackendOrder, type BackendOrderView } from "@/services/backend-mappers";
import type { Order } from "@/types";

export interface RealtimeInAppNotification {
  id: string;
  targetRole: string;
  category: "Orders" | "Kitchen" | "System" | "Payments";
  eventType: string;
  title: string;
  description: string;
  orderId?: string;
  orderNumber?: string;
  actionable: boolean;
  read: boolean;
  createdAt?: string;
}

export interface RealtimeListeners {
  onOrderEvent?: (event: string, order: Order) => void;
  onAdminIncomingOrder?: (order: Order) => void;
  onKitchenUpdate?: (order: BackendOrderView) => void;
  onSyncOrders?: (orders: Order[]) => void;
  onNotificationNew?: (notification: RealtimeInAppNotification) => void;
  onAuthError?: (message: string) => void;
}

class RealtimeClientManager {
  private socket: Socket | null = null;
  private listeners = new Set<RealtimeListeners>();
  private subscribedOrderNumbers = new Set<string>();

  private ensureConnected(): Socket | null {
    if (typeof window === "undefined" || !isApiConfigured()) {
      return null;
    }

    if (this.socket) {
      if (!this.socket.connected) {
        this.socket.connect();
      }
      return this.socket;
    }

    const origin = getSocketServerOrigin();
    if (!origin) return null;

    const socket = io(`${origin}/realtime`, {
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    socket.on("realtime:ready", () => {
      for (const orderId of this.subscribedOrderNumbers) {
        socket.emit("order:subscribe", { orderIdOrNumber: orderId });
      }
      socket.emit("realtime:sync", {}, (ack?: { ok?: boolean; orders?: BackendOrderView[] }) => {
        if (ack?.ok && Array.isArray(ack.orders)) {
          const mapped = ack.orders.map(mapBackendOrder);
          for (const listener of this.listeners) {
            listener.onSyncOrders?.(mapped);
          }
        }
      });
    });

    for (const eventName of ["order:created", "order:confirmed", "order:updated"] as const) {
      socket.on(eventName, (payload?: { order?: BackendOrderView }) => {
        if (!payload?.order) return;
        const order = mapBackendOrder(payload.order);
        for (const listener of this.listeners) {
          listener.onOrderEvent?.(eventName, order);
        }
      });
    }

    socket.on("admin:order_incoming", (payload?: { order?: BackendOrderView }) => {
      if (!payload?.order) return;
      const order = mapBackendOrder(payload.order);
      for (const listener of this.listeners) {
        listener.onAdminIncomingOrder?.(order);
      }
    });

    socket.on("kitchen:order_updated", (payload?: { order?: BackendOrderView }) => {
      if (!payload?.order) return;
      for (const listener of this.listeners) {
        listener.onKitchenUpdate?.(payload.order);
      }
    });

    socket.on("auth:error", (payload?: { message?: string }) => {
      const msg = payload?.message ?? "Realtime authentication failed.";
      for (const listener of this.listeners) {
        listener.onAuthError?.(msg);
      }
    });

    socket.on("notification:new", (payload?: { notification?: RealtimeInAppNotification }) => {
      if (!payload?.notification) return;
      for (const listener of this.listeners) {
        listener.onNotificationNew?.(payload.notification);
      }
    });

    this.socket = socket;
    return socket;
  }

  subscribe(handlers: RealtimeListeners): () => void {
    this.listeners.add(handlers);
    this.ensureConnected();

    return () => {
      this.listeners.delete(handlers);
      if (this.listeners.size === 0) {
        this.disconnect();
      }
    };
  }

  subscribeToOrder(orderIdOrNumber: string, onSnapshot?: (order: Order) => void): () => void {
    const cleanId = orderIdOrNumber.trim();
    if (!cleanId) return () => {};
    this.subscribedOrderNumbers.add(cleanId);
    const socket = this.ensureConnected();
    if (socket?.connected) {
      socket.emit(
        "order:subscribe",
        { orderIdOrNumber: cleanId },
        (ack?: { ok?: boolean; order?: BackendOrderView }) => {
          if (ack?.ok && ack.order) {
            onSnapshot?.(mapBackendOrder(ack.order));
          }
        },
      );
    }

    return () => {
      this.subscribedOrderNumbers.delete(cleanId);
    };
  }

  refreshConnection(): void {
    if (typeof window === "undefined" || !isApiConfigured()) {
      return;
    }
    if (this.listeners.size === 0 && this.subscribedOrderNumbers.size === 0) {
      return;
    }
    if (this.socket) {
      this.socket.disconnect();
      this.socket.connect();
    } else {
      this.ensureConnected();
    }
  }

  disconnect(): void {
    this.subscribedOrderNumbers.clear();
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}

export const realtimeService = new RealtimeClientManager();
