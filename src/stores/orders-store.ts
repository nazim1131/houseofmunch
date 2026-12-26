import { createStore } from "@/lib/create-store";
import { clampPrepExtension } from "@/lib/pricing";
import { orders as seedOrders } from "@/mocks/orders";
import { shouldUseBackendApi } from "@/services/api";
import { authService } from "@/services/auth-service";
import { formatPaymentStatus, type Order, type OrderStatus } from "@/types";

/** Kitchen orders shared by admin and manager workspaces (empty in API mode until fetched). */
export const ordersStore = createStore<Order[]>(shouldUseBackendApi() ? [] : seedOrders);

const patch = (id: string, change: (o: Order) => Order) =>
  ordersStore.set((list) => list.map((o) => (o.id === id || o._id === id ? change(o) : o)));

export const orderActions = {
  setOrders(orders: Order[]) {
    ordersStore.set(orders);
  },
  upsertOrder(order: Order) {
    ordersStore.set((list) => {
      const idx = list.findIndex(
        (entry) => entry.id === order.id || (Boolean(order._id) && entry._id === order._id),
      );
      if (idx === -1) return [order, ...list];
      return list.map((entry, index) => (index === idx ? order : entry));
    });
  },
  removeOrder(idOrMongoId: string) {
    ordersStore.set((list) =>
      list.filter((entry) => entry.id !== idOrMongoId && entry._id !== idOrMongoId),
    );
  },
  clearOrders() {
    ordersStore.set([]);
  },
  setStatus(id: string, status: OrderStatus) {
    patch(id, (o) => {
      if ((status === "Rejected" || status === "Cancelled") && o.paymentStatus === "paid") {
        return {
          ...o,
          status,
          paymentStatus: "refund_pending",
          payment: formatPaymentStatus("refund_pending"),
        };
      }
      return { ...o, status };
    });
  },
  /** Adds prep time, never exceeding the 10 minute cap. Returns the minutes actually added. */
  extendPrep(id: string, minutes: number): number {
    let added = 0;
    patch(id, (o) => {
      const next = clampPrepExtension(o.prepExtension, minutes);
      added = next - o.prepExtension;
      if (added === 0) return o;
      return {
        ...o,
        prepExtension: next,
        notification: `Updated (+${next}m) • Customer notification queued`,
      };
    });
    return added;
  },
};

if (typeof window !== "undefined") {
  let prevStatus = authService.getAuthState().status;
  authService.subscribeAuthState(() => {
    const next = authService.getAuthState();
    if (
      shouldUseBackendApi() &&
      next.status === "unauthenticated" &&
      prevStatus !== "unauthenticated"
    ) {
      orderActions.clearOrders();
    }
    prevStatus = next.status;
  });
}

export const useOrders = () => ordersStore.use((s) => s);
export const useOrder = (id: string) => ordersStore.use((s) => s.find((o) => o.id === id));

export function summarizeItems(order: Order): string {
  return order.items.map((i) => `${i.quantity}x ${i.name}`).join(", ");
}

/** Colour classes for a status pill, shared across admin and manager screens. */
export function statusPillClass(status: OrderStatus): string {
  switch (status) {
    case "New":
      return "bg-primary-red text-light-on-primary";
    case "Pending":
      return "bg-warning text-on-warning";
    case "Accepted":
      return "bg-light-secondary-container text-light-on-secondary-container";
    case "Preparing":
      return "bg-primary-yellow text-light-on-secondary";
    case "Ready for Pickup":
      return "bg-success text-on-success";
    case "Completed":
      return "bg-light-surface-container-high text-light-on-surface-variant";
    case "Cancelled":
    case "Rejected":
      return "bg-error text-on-error";
  }
}

const seedCounts = (list: Order[]) => {
  const counts: Record<OrderStatus, number> = {
    New: 0,
    Pending: 0,
    Accepted: 0,
    Preparing: 0,
    "Ready for Pickup": 0,
    Completed: 0,
    Cancelled: 0,
    Rejected: 0,
  };
  for (const o of list) counts[o.status] += 1;
  return counts;
};

/** Exact per-status totals from the current order list. */
export function statusCounts(list: Order[]): Record<OrderStatus, number> {
  return seedCounts(list);
}

export const useNewOrderCount = () => ordersStore.use((s) => statusCounts(s).New);
