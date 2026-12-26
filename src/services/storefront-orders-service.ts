import { savedAddresses, trackingSteps, orderPresentation } from "@/mocks/storefront-orders";
import { authService } from "@/services/auth-service";
import { customerService } from "@/services/customer-service";
import { createStore } from "@/lib/create-store";
import {
  apiClient,
  createIdempotencyKey,
  isApiConfigured,
  shouldUseBackendApi,
  ApiError,
} from "@/services/api";
import { mapBackendOrder, type BackendOrderView } from "@/services/backend-mappers";
import type { CartLine, Order } from "@/types";

export interface DeliveryContact {
  address: string;
  landmark: string;
  contact: string;
  latitude?: number;
  longitude?: number;
  formattedAddress?: string;
  mapPinLabel?: string;
  deliveryInstructions?: string;
  orderNotes?: string;
}
export type DeliveryErrors = Partial<Record<keyof DeliveryContact, string>>;

export interface CheckoutQuoteRequest {
  items: Array<{ productId: string; addOnIds: string[]; quantity: number }>;
  address: {
    address: string;
    landmark?: string;
    contact: string;
    latitude?: number;
    longitude?: number;
    formattedAddress?: string;
    mapPinLabel?: string;
    deliveryInstructions?: string;
  };
  orderNotes?: string;
}

export interface RazorpayOrderSession {
  orderId: string;
  orderNumber?: string;
  razorpayOrderId: string;
  amountPaise: number;
  currency: "INR";
  keyId: string;
}

export interface RazorpayVerificationPayload {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

interface BackendVerifyResponse {
  verified: boolean;
  alreadyVerified: boolean;
  order: BackendOrderView;
}

interface BackendPaginatedOrders {
  items: BackendOrderView[];
  total: number;
  page: number;
  limit: number;
  totalPages?: number;
}

export interface OrdersPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// Memory-only stores populated strictly from backend orders.
const confirmedOrders = createStore<Order[]>([]);
const customerOrdersStore = createStore<Order[]>([]);
const customerOrdersPaginationStore = createStore<OrdersPaginationMeta>({
  page: 1,
  limit: 50,
  total: 0,
  totalPages: 1,
});

function upsertOrder(list: Order[], order: Order): Order[] {
  const index = list.findIndex(
    (entry) => entry.id === order.id || (Boolean(order._id) && entry._id === order._id),
  );
  if (index === -1) return [order, ...list];
  return list.map((entry, idx) => (idx === index ? order : entry));
}

export function validateDeliveryContact(form: DeliveryContact): DeliveryErrors {
  const errors: DeliveryErrors = {};
  if (form.address.trim().length < 8 || form.address.trim().length > 250) {
    errors.address = "Please enter a full street address (8–250 characters).";
  }
  if (form.landmark.length > 200)
    errors.landmark = "Please keep the landmark under 200 characters.";
  const digits = form.contact.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15 || /[^\d\s+().-]/.test(form.contact)) {
    errors.contact = "Please enter a valid handoff phone number.";
  }
  return errors;
}

function presentation(order: Order) {
  const known = orderPresentation[order.id as keyof typeof orderPresentation];
  return (
    known ?? {
      acceptedTime: order.placedTime,
      remainingMinutes: order.prepMinutes,
      paymentLabel: order.payment,
    }
  );
}

function timeline(order: Order) {
  const stage =
    order.status === "Completed"
      ? 4
      : order.status === "Ready for Pickup"
        ? 3
        : order.status === "Preparing"
          ? 2
          : order.status === "Accepted"
            ? 1
            : 0;
  return trackingSteps.map((step, index) => {
    const completed = index < stage || (stage === 4 && index === 4);
    const current = index === stage && !completed;
    return {
      ...step,
      detail:
        index === 0
          ? order.placedTime
          : index === 1 && stage >= 1
            ? presentation(order).acceptedTime
            : current && index === 2
              ? "In Kitchen Now"
              : completed
                ? "Complete"
                : "Pending",
      icon: completed ? "check" : step.icon,
      containerClass: completed
        ? "bg-light-primary-container"
        : current
          ? "bg-primary-yellow"
          : "bg-light-surface",
      iconClass: completed
        ? "bg-success text-on-success"
        : current
          ? "bg-primary-red text-light-on-primary"
          : "bg-light-surface-container-high text-light-on-surface-variant",
      titleClass: completed
        ? "text-light-on-surface"
        : current
          ? "text-light-on-secondary"
          : "text-light-on-surface-variant",
      detailClass: completed
        ? "text-light-on-surface-variant tabular-nums"
        : current
          ? "text-light-on-secondary-container"
          : "text-light-on-surface-variant",
    };
  });
}

export const storefrontOrdersService = {
  savedAddresses: () => (shouldUseBackendApi() ? [] : savedAddresses),
  trackingTimeline: timeline,
  presentation,
  isOnlinePaymentAvailable: (): boolean => isApiConfigured(),
  canCancel: (order: Order) =>
    order.canCancel ??
    (order.status === "New" || order.status === "Pending" || order.status === "Accepted"),
  detailTimeline: (order: Order): { label: string; time: string }[] => [
    { label: "Order Placed", time: order.placedTime },
    {
      label: "Order Accepted",
      time:
        order.status === "New" || order.status === "Pending"
          ? "Pending"
          : presentation(order).acceptedTime,
    },
    {
      label:
        order.status === "Preparing"
          ? "Preparing"
          : order.status === "Ready for Pickup"
            ? "Ready for Pickup"
            : order.status === "Completed"
              ? "Completed"
              : order.status === "Cancelled"
                ? "Cancelled"
                : order.status === "Rejected"
                  ? "Rejected"
                  : "Preparing (Not Started Yet)",
      time:
        order.status === "Preparing"
          ? "In Kitchen Now"
          : order.status === "Ready for Pickup"
            ? "Ready at Kitchen"
            : order.status === "Completed"
              ? "Completed"
              : "Pending",
    },
  ],
  useDemoOrders: () => confirmedOrders.use((orders) => orders),
  useCustomerOrders: () => customerOrdersStore.use((orders) => orders),
  useCustomerOrdersPagination: () => customerOrdersPaginationStore.use((meta) => meta),
  useCurrentOrder: () =>
    confirmedOrders.use((orders) => orders[0]) ??
    customerOrdersStore.use(
      (orders) =>
        orders.find(
          (o) =>
            o.status !== "Completed" &&
            o.status !== "Rejected" &&
            o.status !== "Cancelled" &&
            o.paymentStatus === "paid",
        ) ?? orders[0],
    ) ??
    customerService.getCurrentOrder(),
  clearSessionOrders(): void {
    confirmedOrders.set([]);
    customerOrdersStore.set([]);
    customerOrdersPaginationStore.set({ page: 1, limit: 50, total: 0, totalPages: 1 });
  },
  applyRealtimeOrder(order: Order): void {
    confirmedOrders.set((prev) =>
      prev.some((o) => o.id === order.id || (Boolean(order._id) && o._id === order._id))
        ? upsertOrder(prev, order)
        : prev,
    );
    customerOrdersStore.set((prev) => upsertOrder(prev, order));
  },
  applySyncOrders(orders: Order[]): void {
    customerOrdersStore.set((prev) => {
      let next = prev;
      for (const order of orders) {
        next = upsertOrder(next, order);
      }
      return next;
    });
  },
  async fetchMyOrders(): Promise<Order[]> {
    if (!shouldUseBackendApi()) {
      const demo = customerService.listOrders();
      customerOrdersPaginationStore.set({
        page: 1,
        limit: Math.max(50, demo.length),
        total: demo.length,
        totalPages: 1,
      });
      return demo;
    }
    const res = await apiClient.get<BackendPaginatedOrders>("/orders?limit=50");
    const mapped = res.items.map(mapBackendOrder);
    const limit = res.limit || 50;
    const total = typeof res.total === "number" ? res.total : mapped.length;
    const totalPages =
      typeof res.totalPages === "number" ? res.totalPages : Math.max(1, Math.ceil(total / limit));
    customerOrdersStore.set(mapped);
    customerOrdersPaginationStore.set({
      page: res.page || 1,
      limit,
      total,
      totalPages,
    });
    return mapped;
  },
  async fetchMoreOrders(): Promise<Order[]> {
    if (!shouldUseBackendApi()) return [];
    const current = customerOrdersPaginationStore.get();
    if (current.page >= current.totalPages) return [];
    const nextPage = current.page + 1;
    const limit = current.limit || 50;
    const res = await apiClient.get<BackendPaginatedOrders>(
      `/orders?page=${nextPage}&limit=${limit}`,
    );
    const mapped = res.items.map(mapBackendOrder);
    const total = typeof res.total === "number" ? res.total : mapped.length;
    const totalPages =
      typeof res.totalPages === "number" ? res.totalPages : Math.max(1, Math.ceil(total / limit));
    customerOrdersStore.set((prev) => {
      const seen = new Set(prev.map((o) => o._id || o.id));
      const appended = mapped.filter((o) => !seen.has(o._id || o.id));
      return [...prev, ...appended];
    });
    customerOrdersPaginationStore.set({
      page: res.page || nextPage,
      limit: res.limit || limit,
      total,
      totalPages,
    });
    return mapped;
  },
  async fetchCurrentOrder(): Promise<Order | null> {
    if (!shouldUseBackendApi()) {
      return customerService.getCurrentOrder() ?? null;
    }
    const raw = await apiClient.get<BackendOrderView | null>("/orders/current");
    if (!raw) return null;
    const mapped = mapBackendOrder(raw);
    storefrontOrdersService.applyRealtimeOrder(mapped);
    return mapped;
  },
  async fetchOrder(idOrNumber: string): Promise<Order | null> {
    if (!shouldUseBackendApi()) {
      return customerService.getOrder(idOrNumber) ?? null;
    }
    const raw = await apiClient.get<BackendOrderView>(`/orders/${encodeURIComponent(idOrNumber)}`);
    const mapped = mapBackendOrder(raw);
    storefrontOrdersService.applyRealtimeOrder(mapped);
    return mapped;
  },
  async cancelOrder(idOrNumber: string, reason?: string): Promise<Order> {
    if (!isApiConfigured()) {
      throw new ApiError("Order cancellation requires the NestJS backend API.", {
        status: 0,
        code: "API_NOT_CONFIGURED",
      });
    }
    const raw = await apiClient.post<BackendOrderView>(
      `/orders/${encodeURIComponent(idOrNumber)}/cancel`,
      { reason: reason?.trim() || "Cancelled by customer before preparation." },
    );
    const mapped = mapBackendOrder(raw);
    storefrontOrdersService.applyRealtimeOrder(mapped);
    return mapped;
  },
  /**
   * Step 1–2 of Razorpay checkout: create server-priced PENDING_PAYMENT order
   * with Idempotency-Key, then create Razorpay order ID for hosted checkout.
   */
  async createCheckoutOrder(
    lines: CartLine[],
    address: DeliveryContact,
    idempotencyKey: string = createIdempotencyKey(),
  ): Promise<RazorpayOrderSession> {
    if (!lines.length) {
      throw new Error("Add an item before checking out.");
    }
    if (Object.keys(validateDeliveryContact(address)).length) {
      throw new Error("A valid delivery address and contact are required.");
    }
    if (!isApiConfigured()) {
      throw new ApiError(
        "Online payment via Razorpay is unavailable until the backend payment API is connected.",
        { status: 0, code: "API_NOT_CONFIGURED" },
      );
    }

    const payload: CheckoutQuoteRequest = {
      items: lines.map((line) => ({
        productId: line.productId,
        addOnIds: [...line.addOnIds],
        quantity: line.quantity,
      })),
      address: {
        address: address.address.trim(),
        ...(address.landmark.trim() ? { landmark: address.landmark.trim() } : {}),
        contact: address.contact.trim(),
        ...(typeof address.latitude === "number" && Number.isFinite(address.latitude)
          ? { latitude: address.latitude }
          : {}),
        ...(typeof address.longitude === "number" && Number.isFinite(address.longitude)
          ? { longitude: address.longitude }
          : {}),
        ...(address.formattedAddress?.trim()
          ? { formattedAddress: address.formattedAddress.trim() }
          : {}),
        ...(address.mapPinLabel?.trim() ? { mapPinLabel: address.mapPinLabel.trim() } : {}),
        ...(address.deliveryInstructions?.trim()
          ? { deliveryInstructions: address.deliveryInstructions.trim() }
          : {}),
      },
      ...(address.orderNotes?.trim() ? { orderNotes: address.orderNotes.trim() } : {}),
    };

    const createdOrder = await apiClient.post<BackendOrderView>("/orders/checkout", payload, {
      idempotencyKey,
    });

    const razorpaySession = await apiClient.post<RazorpayOrderSession>("/payments/razorpay/order", {
      orderId: createdOrder._id || createdOrder.id,
    });
    const mappedOrder = mapBackendOrder(createdOrder);
    customerOrdersStore.set((prev) => upsertOrder(prev, mappedOrder));
    return razorpaySession;
  },
  /**
   * Step 5–9 of Razorpay checkout: submit Razorpay callback parameters to the
   * backend for HMAC signature verification and store the authoritative order.
   */
  async verifyRazorpayPayment(verification: RazorpayVerificationPayload): Promise<Order> {
    if (!isApiConfigured()) {
      throw new ApiError("Payment verification requires the NestJS backend API.", {
        status: 0,
        code: "API_NOT_CONFIGURED",
      });
    }
    const response = await apiClient.post<BackendVerifyResponse | BackendOrderView>(
      "/payments/razorpay/verify",
      verification,
    );
    const rawOrder = "order" in response && response.order ? response.order : response;
    const verifiedOrder = mapBackendOrder(rawOrder as BackendOrderView);
    if (verifiedOrder.paymentStatus === "paid") {
      confirmedOrders.set((orders) => upsertOrder(orders, verifiedOrder));
    }
    customerOrdersStore.set((orders) => upsertOrder(orders, verifiedOrder));
    return verifiedOrder;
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
      storefrontOrdersService.clearSessionOrders();
    }
    prevStatus = next.status;
  });
}
