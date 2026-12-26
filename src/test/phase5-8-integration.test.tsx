import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { apiClient, getSocketServerOrigin } from "@/services/api";
import { menuService } from "@/services/menu-service";
import { menuActions } from "@/stores/menu-store";
import { cartActions, cartStore, cartQuoteStore } from "@/stores/cart-store";
import { orderActions, ordersStore } from "@/stores/orders-store";
import { storefrontOrdersService } from "@/services/storefront-orders-service";
import { adminMenuService } from "@/services/admin-menu-service";
import { orderService } from "@/services/order-service";
import { realtimeService } from "@/services/realtime-service";
import { ManagerOrderActions } from "@/components/manager/ManagerOrderActions";
import { Route as CheckoutRoute } from "@/routes/checkout";
import { Route as ManagerMenuRoute } from "@/routes/manager.menu";
import type { BackendOrderView } from "@/services/backend-mappers";
import type { Order } from "@/types";

const mockSocketHandlers = new Map<string, (...args: unknown[]) => void>();
const mockSocket = {
  connected: true,
  on: vi.fn((event: string, cb: (...args: unknown[]) => void) => {
    mockSocketHandlers.set(event, cb);
  }),
  emit: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
};

vi.mock("socket.io-client", () => ({
  io: vi.fn(() => mockSocket),
}));

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    useNavigate: () => vi.fn(),
    Link: ({
      children,
      to,
      ...rest
    }: {
      children: React.ReactNode;
      to: string;
      [key: string]: unknown;
    }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const sampleBackendOrder: BackendOrderView = {
  _id: "67a000000000000000000001",
  id: "67a000000000000000000001",
  orderNumber: "HOM-9001",
  customerId: "cust_1",
  customer: {
    name: "Nazim",
    email: "nazim@example.com",
    phone: "+919876543210",
  },
  delivery: {
    address: "24 MG Road, Indiranagar",
    landmark: "Metro Station",
    contact: "+919876543210",
    latitude: 12.978,
    longitude: 77.641,
  },
  items: [
    {
      productId: "prod_1",
      productSlug: "paneer-tikka-roll",
      name: "Paneer Tikka Roll",
      veg: true,
      quantity: 2,
      unitPrice: 180,
      lineTotal: 360,
      note: "Regular size",
      addOns: [],
    },
  ],
  subtotal: 360,
  taxTotal: 18,
  total: 378,
  totalPaise: 37800,
  taxLines: [{ id: "tax", label: "GST (5%)", shortLabel: "GST (5%)", ratePercent: 5, amount: 18 }],
  prepMinutes: 20,
  prepExtensionMinutes: 0,
  status: "CONFIRMED",
  paymentStatus: "PAID",
  canCancel: true,
  createdAt: "2026-12-13T12:00:00.000Z",
};

describe("Phase 5.8 Frontend-Backend Integration", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.houseofmunch.in/api/v1");
    menuActions.setCatalog({ categories: [], products: [] });
    cartActions.clear();
    orderActions.clearOrders();
    storefrontOrdersService.clearSessionOrders();
    mockSocketHandlers.clear();
    mockSocket.on.mockClear();
    mockSocket.emit.mockClear();
    mockSocket.disconnect.mockClear();
  });

  afterEach(() => {
    realtimeService.disconnect();
    delete window.Razorpay;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("derives Socket.IO origin from VITE_API_BASE_URL and uploads FormData without JSON Content-Type", async () => {
    expect(getSocketServerOrigin()).toBe("https://api.houseofmunch.in");

    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    const form = new FormData();
    form.append("role", "primary");
    await apiClient.upload<{ ok: boolean }>("/admin/products/p1/images", form);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.houseofmunch.in/api/v1/admin/products/p1/images");
    expect(init.credentials).toBe("include");
    expect(init.headers).not.toHaveProperty("Content-Type");
  });

  it("maps backend categories/products and marks unpriced products unorderable without mock fallback", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith("/menu/categories")) {
        return Promise.resolve(
          jsonResponse([
            {
              _id: "cat_rolls",
              id: "cat_rolls",
              slug: "rolls",
              name: "Rolls",
              displayName: "Flaky Rolls",
              displayOrder: 4,
              active: true,
              menuSectionVisible: true,
            },
          ]),
        );
      }
      if (url.includes("/menu/products")) {
        return Promise.resolve(
          jsonResponse({
            items: [
              {
                _id: "prod_unpriced",
                id: "prod_unpriced",
                slug: "draft-roll",
                name: "Draft Roll",
                categoryId: "rolls",
                categoryObjectId: "cat_rolls",
                description: "Awaiting final INR price",
                longDescription: "Awaiting final INR price",
                price: null,
                priceApproved: false,
                discountedPrice: null,
                veg: true,
                image: "paneerRoll",
                gallery: ["paneerRoll"],
                defaultNote: "Regular",
                prepMinutes: 15,
                available: false,
                featured: false,
                displayOrder: 1,
                pairsWith: [],
                addOnGroups: [],
                addOns: [],
              },
            ],
            total: 1,
            page: 1,
            limit: 100,
          }),
        );
      }
      return Promise.resolve(jsonResponse({ message: "Not found" }, 404));
    });
    vi.stubGlobal("fetch", fetchMock);

    const cats = await menuService.listCategories();
    const prods = await menuService.listProducts();
    expect(cats[0]?.name).toBe("Rolls");
    expect(prods[0]?.priceApproved).toBe(false);

    const addResult = await cartActions.addViaApi("draft-roll", [], 1);
    expect(addResult.ok).toBe(false);
    expect(addResult.reason).toMatch(/price pending/i);
  });

  it("completes server-quoted checkout -> Razorpay modal -> HMAC verify and clears cart only after paid verification", async () => {
    menuActions.setCatalog({
      categories: [
        {
          id: "rolls",
          _id: "cat_1",
          name: "Rolls",
          displayName: "Rolls",
          image: "paneerRoll",
          active: true,
          itemCount: 1,
        },
      ],
      products: [
        {
          id: "paneer-tikka-roll",
          _id: "prod_1",
          slug: "paneer-tikka-roll",
          name: "Paneer Tikka Roll",
          categoryId: "rolls",
          description: "Charred paneer roll",
          longDescription: "Charred paneer roll",
          price: 180,
          rawPrice: 180,
          priceApproved: true,
          veg: true,
          image: "paneerRoll",
          gallery: ["paneerRoll"],
          addOns: [],
          defaultNote: "Regular size",
          prepMinutes: 20,
          available: true,
          pairsWith: [],
        },
      ],
    });
    cartStore.set([
      {
        lineId: "paneer-tikka-roll|",
        productId: "paneer-tikka-roll",
        addOnIds: [],
        quantity: 2,
      },
    ]);

    let paymentVerified = false;
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith("/settings/availability")) {
        return Promise.resolve(
          jsonResponse({ storeOpen: true, manualOpen: true, withinSchedule: true }),
        );
      }
      if (url.includes("/menu/categories")) {
        return Promise.resolve(
          jsonResponse([
            { _id: "cat_1", slug: "rolls", name: "Rolls", displayName: "Rolls", active: true },
          ]),
        );
      }
      if (url.includes("/menu/products")) {
        return Promise.resolve(
          jsonResponse({
            items: [
              {
                _id: "prod_1",
                id: "paneer-tikka-roll",
                slug: "paneer-tikka-roll",
                name: "Paneer Tikka Roll",
                categoryId: "rolls",
                categoryObjectId: "cat_1",
                description: "Charred paneer roll",
                longDescription: "Charred paneer roll",
                price: 180,
                priceApproved: true,
                discountedPrice: null,
                available: true,
                featured: false,
                veg: true,
                image: "paneerRoll",
                gallery: [],
                defaultNote: "Regular size",
                prepMinutes: 20,
                displayOrder: 1,
                pairsWith: [],
                addOnGroups: [],
                addOns: [],
              },
            ],
          }),
        );
      }
      if (url.endsWith("/orders/quote")) {
        return Promise.resolve(
          jsonResponse({
            currency: "INR",
            taxConfigured: true,
            itemsSubtotalPaise: 36000,
            addOnsSubtotalPaise: 0,
            subtotalPaise: 36000,
            deliveryFeePaise: 0,
            taxTotalPaise: 1800,
            totalPaise: 37800,
            itemsSubtotal: 360,
            addOnsSubtotal: 0,
            subtotal: 360,
            deliveryFee: 0,
            taxTotal: 18,
            total: 378,
            taxLines: [
              {
                id: "gst",
                label: "GST (5%)",
                shortLabel: "GST (5%)",
                ratePercent: 5,
                amountPaise: 1800,
                amount: 18,
              },
            ],
          }),
        );
      }
      if (url.endsWith("/orders/checkout")) {
        return Promise.resolve(
          jsonResponse(
            { ...sampleBackendOrder, status: "PENDING_PAYMENT", paymentStatus: "PENDING" },
            201,
          ),
        );
      }
      if (url.endsWith("/payments/razorpay/order")) {
        return Promise.resolve(
          jsonResponse({
            orderId: sampleBackendOrder._id,
            orderNumber: sampleBackendOrder.orderNumber,
            razorpayOrderId: "order_rzp_live_1",
            amountPaise: 37800,
            currency: "INR",
            keyId: "rzp_test_key123",
          }),
        );
      }
      if (url.endsWith("/payments/razorpay/verify")) {
        paymentVerified = true;
        return Promise.resolve(
          jsonResponse({
            verified: true,
            alreadyVerified: false,
            order: sampleBackendOrder,
          }),
        );
      }
      if (url.endsWith("/cart")) {
        return Promise.resolve(
          jsonResponse({
            customerId: "cust_1",
            items: paymentVerified
              ? []
              : [
                  {
                    lineId: "paneer-tikka-roll|",
                    productId: "prod_1",
                    productSlug: "paneer-tikka-roll",
                    addOnIds: [],
                    quantity: 2,
                    name: "Paneer Tikka Roll",
                    unitPrice: 180,
                    lineTotal: 360,
                    orderable: true,
                  },
                ],
            itemCount: paymentVerified ? 0 : 2,
            allOrderable: true,
            quote: {
              currency: "INR",
              taxConfigured: true,
              itemsSubtotalPaise: 0,
              addOnsSubtotalPaise: 0,
              subtotalPaise: 0,
              deliveryFeePaise: 0,
              taxTotalPaise: 0,
              totalPaise: 0,
              itemsSubtotal: 0,
              addOnsSubtotal: 0,
              subtotal: 0,
              deliveryFee: 0,
              taxTotal: 0,
              total: 0,
              taxLines: [],
            },
          }),
        );
      }
      return Promise.resolve(jsonResponse({ message: "Unexpected URL" }, 404));
    });
    vi.stubGlobal("fetch", fetchMock);

    window.Razorpay = class MockRazorpay {
      private opts: {
        handler: (p: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => void;
      };
      constructor(opts: {
        handler: (p: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => void;
      }) {
        this.opts = opts;
      }
      on() {}
      open() {
        this.opts.handler({
          razorpay_order_id: "order_rzp_live_1",
          razorpay_payment_id: "pay_live_999",
          razorpay_signature: "sig_valid_hmac",
        });
      }
    };

    const CheckoutComponent = CheckoutRoute.options.component;
    expect(CheckoutComponent).toBeDefined();
    if (!CheckoutComponent) return;
    render(<CheckoutComponent />);

    expect(await screen.findByText("GST (5%)")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/full street address/i), {
      target: { value: "24 MG Road, Indiranagar" },
    });
    fireEvent.change(screen.getByLabelText(/handoff contact/i), {
      target: { value: "+91 98765 43210" },
    });

    fireEvent.click(screen.getByRole("button", { name: /proceed to online payment/i }));

    await waitFor(() => {
      expect(cartStore.get()).toHaveLength(0);
    });
    expect(cartQuoteStore.get()).toBeNull();
    expect(
      fetchMock.mock.calls.some((call) => String(call[0]).endsWith("/payments/razorpay/verify")),
    ).toBe(true);
  });

  it("resets stale Idempotency-Key after a 409 cancelled-order error and succeeds on retry", async () => {
    menuActions.setCatalog({
      categories: [
        {
          id: "rolls",
          _id: "cat_1",
          name: "Rolls",
          displayName: "Rolls",
          image: "paneerRoll",
          active: true,
          itemCount: 1,
        },
      ],
      products: [
        {
          id: "paneer-tikka-roll",
          _id: "prod_1",
          slug: "paneer-tikka-roll",
          name: "Paneer Tikka Roll",
          categoryId: "rolls",
          description: "Charred paneer roll",
          longDescription: "Charred paneer roll",
          price: 180,
          rawPrice: 180,
          priceApproved: true,
          veg: true,
          image: "paneerRoll",
          gallery: ["paneerRoll"],
          addOns: [],
          defaultNote: "Regular size",
          prepMinutes: 20,
          available: true,
          pairsWith: [],
        },
      ],
    });
    cartStore.set([
      {
        lineId: "paneer-tikka-roll|",
        productId: "paneer-tikka-roll",
        addOnIds: [],
        quantity: 1,
      },
    ]);

    const seenIdempotencyKeys: string[] = [];
    let razorpayOrderCalls = 0;
    let retryPaymentVerified = false;

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith("/settings/availability")) {
        return Promise.resolve(
          jsonResponse({ storeOpen: true, manualOpen: true, withinSchedule: true }),
        );
      }
      if (url.includes("/menu/categories")) {
        return Promise.resolve(
          jsonResponse([
            { _id: "cat_1", slug: "rolls", name: "Rolls", displayName: "Rolls", active: true },
          ]),
        );
      }
      if (url.includes("/menu/products")) {
        return Promise.resolve(
          jsonResponse({
            items: [
              {
                _id: "prod_1",
                id: "paneer-tikka-roll",
                slug: "paneer-tikka-roll",
                name: "Paneer Tikka Roll",
                categoryId: "rolls",
                categoryObjectId: "cat_1",
                description: "Charred paneer roll",
                longDescription: "Charred paneer roll",
                price: 180,
                priceApproved: true,
                discountedPrice: null,
                available: true,
                featured: false,
                veg: true,
                image: "paneerRoll",
                gallery: [],
                defaultNote: "Regular size",
                prepMinutes: 20,
                displayOrder: 1,
                pairsWith: [],
                addOnGroups: [],
                addOns: [],
              },
            ],
          }),
        );
      }
      if (url.endsWith("/orders/quote")) {
        return Promise.resolve(
          jsonResponse({
            currency: "INR",
            taxConfigured: true,
            itemsSubtotalPaise: 18000,
            addOnsSubtotalPaise: 0,
            subtotalPaise: 18000,
            deliveryFeePaise: 0,
            taxTotalPaise: 900,
            totalPaise: 18900,
            itemsSubtotal: 180,
            addOnsSubtotal: 0,
            subtotal: 180,
            deliveryFee: 0,
            taxTotal: 9,
            total: 189,
            taxLines: [
              {
                id: "gst",
                label: "GST (5%)",
                shortLabel: "GST (5%)",
                ratePercent: 5,
                amountPaise: 900,
                amount: 9,
              },
            ],
          }),
        );
      }
      if (url.endsWith("/orders/checkout")) {
        const headers = new Headers(init?.headers);
        seenIdempotencyKeys.push(headers.get("Idempotency-Key") ?? "");
        return Promise.resolve(
          jsonResponse(
            { ...sampleBackendOrder, status: "PENDING_PAYMENT", paymentStatus: "PENDING" },
            201,
          ),
        );
      }
      if (url.endsWith("/payments/razorpay/order")) {
        razorpayOrderCalls += 1;
        if (razorpayOrderCalls === 1) {
          return Promise.resolve(
            jsonResponse(
              {
                message:
                  "Payment can only be initiated when order status is PENDING_PAYMENT (current: CANCELLED).",
              },
              409,
            ),
          );
        }
        return Promise.resolve(
          jsonResponse({
            orderId: sampleBackendOrder._id,
            orderNumber: sampleBackendOrder.orderNumber,
            razorpayOrderId: "order_rzp_retry_2",
            amountPaise: 18900,
            currency: "INR",
            keyId: "rzp_test_UC36wji4GNBaDG",
          }),
        );
      }
      if (url.endsWith("/payments/razorpay/verify")) {
        retryPaymentVerified = true;
        return Promise.resolve(
          jsonResponse({
            verified: true,
            alreadyVerified: false,
            order: sampleBackendOrder,
          }),
        );
      }
      if (url.endsWith("/cart")) {
        return Promise.resolve(
          jsonResponse({
            customerId: "cust_1",
            items: retryPaymentVerified
              ? []
              : [
                  {
                    lineId: "paneer-tikka-roll|",
                    productId: "prod_1",
                    productSlug: "paneer-tikka-roll",
                    addOnIds: [],
                    quantity: 1,
                    name: "Paneer Tikka Roll",
                    unitPrice: 180,
                    lineTotal: 180,
                    orderable: true,
                  },
                ],
            itemCount: retryPaymentVerified ? 0 : 1,
            allOrderable: true,
            quote: {
              currency: "INR",
              taxConfigured: true,
              itemsSubtotalPaise: 0,
              addOnsSubtotalPaise: 0,
              subtotalPaise: 0,
              deliveryFeePaise: 0,
              taxTotalPaise: 0,
              totalPaise: 0,
              itemsSubtotal: 0,
              addOnsSubtotal: 0,
              subtotal: 0,
              deliveryFee: 0,
              taxTotal: 0,
              total: 0,
              taxLines: [],
            },
          }),
        );
      }
      return Promise.resolve(jsonResponse({ message: "Unexpected URL" }, 404));
    });
    vi.stubGlobal("fetch", fetchMock);

    window.Razorpay = class MockRazorpayRetry {
      private opts: {
        handler: (p: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => void;
      };
      constructor(opts: {
        handler: (p: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => void;
      }) {
        this.opts = opts;
      }
      on() {}
      open() {
        this.opts.handler({
          razorpay_order_id: "order_rzp_retry_2",
          razorpay_payment_id: "pay_retry_2",
          razorpay_signature: "sig_retry_hmac",
        });
      }
    };

    const CheckoutComponent = CheckoutRoute.options.component;
    expect(CheckoutComponent).toBeDefined();
    if (!CheckoutComponent) return;
    render(<CheckoutComponent />);

    expect(await screen.findByText("GST (5%)")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/full street address/i), {
      target: { value: "24 MG Road, Indiranagar" },
    });
    fireEvent.change(screen.getByLabelText(/handoff contact/i), {
      target: { value: "+91 98765 43210" },
    });

    const submitButton = screen.getByRole("button", { name: /proceed to online payment/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/PENDING_PAYMENT/i);
    });
    expect(cartStore.get()).toHaveLength(1);

    fireEvent.click(submitButton);
    await waitFor(() => {
      expect(cartStore.get()).toHaveLength(0);
    });
    expect(seenIdempotencyKeys).toHaveLength(2);
    expect(seenIdempotencyKeys[0]).not.toBe("");
    expect(seenIdempotencyKeys[1]).not.toBe(seenIdempotencyKeys[0]);
  });

  it("subscribes to Socket.IO realtime events, handles order:updated and reconnect sync", () => {
    const onOrderEvent = vi.fn();
    const onSyncOrders = vi.fn();

    const unsub = realtimeService.subscribe({ onOrderEvent, onSyncOrders });
    const unsubOrder = realtimeService.subscribeToOrder("HOM-9001");

    expect(mockSocket.emit).toHaveBeenCalledWith(
      "order:subscribe",
      { orderIdOrNumber: "HOM-9001" },
      expect.any(Function),
    );

    const readyHandler = mockSocketHandlers.get("realtime:ready");
    readyHandler?.();
    expect(mockSocket.emit).toHaveBeenCalledWith("realtime:sync", {}, expect.any(Function));

    const updatedHandler = mockSocketHandlers.get("order:updated");
    updatedHandler?.({ order: { ...sampleBackendOrder, status: "PREPARING" } });
    expect(onOrderEvent).toHaveBeenCalledWith(
      "order:updated",
      expect.objectContaining({ id: "HOM-9001", status: "Preparing" }),
    );

    unsubOrder();
    unsub();
    expect(mockSocket.disconnect).toHaveBeenCalled();
  });

  it("enforces Manager RBAC boundaries (no Reject/Cancel actions, read-only stock view)", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/manager/menu/products")) {
        return Promise.resolve(
          jsonResponse({
            items: [
              {
                _id: "prod_1",
                id: "prod_1",
                slug: "paneer-tikka-roll",
                name: "Paneer Tikka Roll",
                categoryId: "rolls",
                categoryObjectId: "cat_1",
                categoryName: "Rolls",
                description: "Charred paneer",
                longDescription: "Charred paneer",
                price: 180,
                priceApproved: true,
                discountedPrice: null,
                veg: true,
                image: "paneerRoll",
                gallery: ["paneerRoll"],
                defaultNote: "Regular",
                prepMinutes: 15,
                available: true,
                featured: false,
                displayOrder: 1,
                pairsWith: [],
                addOnGroups: [],
                addOns: [],
              },
            ],
            total: 1,
            page: 1,
            limit: 100,
          }),
        );
      }
      if (url.endsWith("/manager/orders/HOM-9001/status")) {
        return Promise.resolve(jsonResponse({ ...sampleBackendOrder, status: "PREPARING" }));
      }
      return Promise.resolve(jsonResponse({ ok: true }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const ManagerMenuComponent = ManagerMenuRoute.options.component;
    if (!ManagerMenuComponent) throw new Error("Missing ManagerMenu component");
    render(<ManagerMenuComponent />);

    expect(await screen.findByText(/read-only stock view/i)).toBeInTheDocument();
    expect(await screen.findByText("Paneer Tikka Roll")).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();

    const acceptedOrder: Order = {
      id: "HOM-9001",
      customerName: "Nazim",
      customerPhone: "+919876543210",
      address: "24 MG Road",
      landmark: "Metro",
      items: [{ name: "Paneer Tikka Roll", quantity: 2, total: 360 }],
      subtotal: 360,
      tax: 18,
      total: 378,
      placedDate: "13 Dec 2026",
      placedTime: "12:00 PM",
      paymentStatus: "paid",
      payment: "Paid Online",
      status: "Accepted",
      backendStatus: "CONFIRMED",
      prepMinutes: 20,
      prepExtension: 0,
      notification: "Confirmed",
    };

    render(<ManagerOrderActions order={acceptedOrder} />);
    expect(screen.queryByRole("button", { name: /reject/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /cancel/i })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /start preparation/i }));
    await waitFor(() => {
      expect(ordersStore.get()[0]?.status).toBe("Preparing");
    });
  });

  it("uploads and deletes Cloudinary product images through Admin product media endpoints", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith("/admin/products/prod_1/images") && init?.method === "POST") {
        return Promise.resolve(
          jsonResponse({
            _id: "prod_1",
            id: "prod_1",
            slug: "paneer-tikka-roll",
            name: "Paneer Tikka Roll",
            categoryId: "rolls",
            categoryObjectId: "cat_1",
            description: "Charred paneer",
            longDescription: "Charred paneer",
            price: 180,
            priceApproved: true,
            discountedPrice: null,
            veg: true,
            image: "https://res.cloudinary.com/demo/image/upload/v1/roll.webp",
            gallery: ["https://res.cloudinary.com/demo/image/upload/v1/roll.webp"],
            mediaAssets: [
              {
                publicId: "houseofmunch/products/roll_1",
                url: "http://res.cloudinary.com/demo/image/upload/v1/roll.webp",
                secureUrl: "https://res.cloudinary.com/demo/image/upload/v1/roll.webp",
                isPrimary: true,
              },
            ],
            defaultNote: "Regular",
            prepMinutes: 15,
            available: true,
            featured: false,
            displayOrder: 1,
            pairsWith: [],
            addOnGroups: [],
            addOns: [],
          }),
        );
      }
      if (url.includes("/admin/products/prod_1/images?publicId=") && init?.method === "DELETE") {
        return Promise.resolve(
          jsonResponse({
            _id: "prod_1",
            id: "prod_1",
            slug: "paneer-tikka-roll",
            name: "Paneer Tikka Roll",
            categoryId: "rolls",
            categoryObjectId: "cat_1",
            description: "Charred paneer",
            longDescription: "Charred paneer",
            price: 180,
            priceApproved: true,
            discountedPrice: null,
            veg: true,
            image: "",
            gallery: [],
            mediaAssets: [],
            defaultNote: "Regular",
            prepMinutes: 15,
            available: true,
            featured: false,
            displayOrder: 1,
            pairsWith: [],
            addOnGroups: [],
            addOns: [],
          }),
        );
      }
      return Promise.resolve(jsonResponse({ ok: true }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const file = new File(["fake-webp-bytes"], "roll.webp", { type: "image/webp" });
    const uploaded = await adminMenuService.uploadProductImage("prod_1", file, { role: "primary" });
    expect(uploaded.mediaAssets).toHaveLength(1);
    expect(uploaded.image).toContain("res.cloudinary.com");

    const deleted = await adminMenuService.deleteProductImage(
      "prod_1",
      "houseofmunch/products/roll_1",
    );
    expect(deleted.mediaAssets).toHaveLength(0);
    expect(orderService).toBeDefined();
  });
});
