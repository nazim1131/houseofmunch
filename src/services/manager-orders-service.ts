import { managerStatusFilters, managerStations } from "@/mocks/manager-orders";
import type { Order, OrderStatus } from "@/types";
export const managerOrdersService = {
  filters: () => managerStatusFilters,
  station: (name: string): string => managerStations[name] ?? "Kitchen Station",
  filter(orders: readonly Order[], query: string, status: "All" | OrderStatus): Order[] {
    const search = query.trim().toLowerCase();
    return orders.filter(
      (order) =>
        (status === "All" || order.status === status) &&
        `${order.id} ${order.customerName} ${order.customerPhone} ${order.items.map((item) => item.name).join(" ")}`
          .toLowerCase()
          .includes(search),
    );
  },
};
