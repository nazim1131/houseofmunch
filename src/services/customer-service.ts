import { customerOrders, customerProfile, customerSampleOrders } from "@/mocks/customer";
import { shouldUseBackendApi } from "@/services/api";
import type { Order } from "@/types";

/** Storefront customer data for isolated unit tests when API is unconfigured. */
export const customerService = {
  getProfile: () => customerProfile,
  listOrders: (): Order[] => (shouldUseBackendApi() ? [] : customerOrders),
  getOrder: (id: string): Order | undefined =>
    shouldUseBackendApi()
      ? undefined
      : [...customerOrders, ...customerSampleOrders].find((o) => o.id === id),
  /** The order currently in progress, if any. */
  getCurrentOrder: (): Order | undefined =>
    shouldUseBackendApi()
      ? undefined
      : (customerOrders.find((o) => o.status === "Preparing" || o.status === "Ready for Pickup") ??
        customerOrders.find(
          (o) => o.status !== "Completed" && o.status !== "Rejected" && o.status !== "Cancelled",
        )),
};
