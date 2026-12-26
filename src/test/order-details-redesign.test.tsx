import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { apiClient } from "@/services/api";
import { mapBackendOrder, type BackendOrderView } from "@/services/backend-mappers";
import { menuService } from "@/services/menu-service";
import { realtimeService } from "@/services/realtime-service";
import { storefrontOrdersService } from "@/services/storefront-orders-service";
import { menuActions } from "@/stores/menu-store";
import { Route as OrderDetailsRoute } from "@/routes/orders.$orderId";

const socketCallbacks: {
  onOrderEvent?: (event: string, order: ReturnType<typeof mapBackendOrder>) => void;
} = {};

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

function buildDetailOrder(overrides: Partial<BackendOrderView> = {}): BackendOrderView {
  return {
    _id: "ord_det_1",
    id: "HOM-342060A6F5",
    orderNumber: "HOM-342060A6F5",
    customerId: "cust_1",
    customer: { name: "Naheed", email: "naheed@example.com", phone: "+919876543210" },
    delivery: {
      address: "262, Buxi Bazaar, Roshan Bagh, Prayagraj",
      landmark: "Near Qadri Chemist",
      contact: "+919876543210",
      latitude: 25.4358,
      longitude: 81.8463,
      mapPinLabel: "Home Gate",
      deliveryInstructions: "Call on arrival",
    },
    items: [
      {
        productId: "p1",
        productSlug: "chicken-egg-roll",
        name: "Chicken Egg Roll",
        quantity: 2,
        unitPrice: 179,
        lineTotal: 358,
        note: "Regular Size, Extra Mint Mayo",
      },
    ],
    subtotal: 358,
    taxTotal: 17.9,
    taxLines: [
      {
        id: "gst",
        label: "Applicable Taxes (GST 5%)",
        shortLabel: "GST 5%",
        ratePercent: 5,
        amount: 17.9,
      },
    ],
    total: 375.9,
    status: "REJECTED",
    rejectionReason: "Kitchen closing early",
    paymentStatus: "REFUND_PENDING",
    paymentMethod: "UPI",
    canCancel: false,
    createdAt: "2026-12-17T01:02:00.000Z",
    updatedAt: "2026-12-17T01:04:00.000Z",
    ...overrides,
  };
}

describe("Customer Order Details page redesign", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.houseofmunch.in/api/v1");
    storefrontOrdersService.clearSessionOrders();
    menuActions.setCatalog({ categories: [], products: [] });
    vi.spyOn(menuService, "listProducts").mockResolvedValue([]);
    vi.spyOn(realtimeService, "subscribe").mockImplementation((handlers) => {
      if (handlers.onOrderEvent) socketCallbacks.onOrderEvent = handlers.onOrderEvent;
      return () => {
        delete socketCallbacks.onOrderEvent;
      };
    });
    vi.spyOn(realtimeService, "subscribeToOrder").mockImplementation(() => () => {});
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    storefrontOrdersService.clearSessionOrders();
    menuActions.setCatalog({ categories: [], products: [] });
  });

  it("renders dedicated header, rejected/refund-pending order, immutable tax snapshot, View on Map, pale-pink timeline, and hides Cancel Order when ineligible", async () => {
    menuActions.setCatalog({
      categories: [],
      products: [
        {
          id: "p1",
          slug: "chicken-egg-roll",
          name: "Chicken Egg Roll",
          categoryId: "rolls",
          description: "Egg roll",
          longDescription: "Egg roll",
          price: 179,
          veg: false,
          image: "https://res.cloudinary.com/hom/image/upload/chicken-egg-roll.jpg",
          gallery: [],
          addOns: [],
          defaultNote: "Regular Size",
          prepMinutes: 15,
          available: true,
          pairsWith: [],
        },
      ],
    });

    vi.spyOn(OrderDetailsRoute, "useParams").mockReturnValue({
      orderId: "HOM-342060A6F5",
    } as never);
    vi.spyOn(apiClient, "get").mockResolvedValue(buildDetailOrder());

    const OrderDetailsPage = OrderDetailsRoute.options.component!;
    render(<OrderDetailsPage />);

    expect(screen.getByRole("status")).toHaveTextContent(/Loading order details/i);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // Dedicated header: Back to My Orders, House of Munch, yellow Order pill
    expect(screen.getByRole("link", { name: /My Orders/i })).toHaveAttribute("href", "/orders");
    expect(screen.getAllByText(/Order #HOM-342060A6F5/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Order #HOM-342060A6F5");
    expect(document.getElementById("order-status-pill")).toHaveTextContent("Rejected");

    // Ineligible cancellation MUST hide Cancel Order button
    expect(screen.queryByRole("button", { name: /Cancel Order/i })).toBeNull();

    // Ordered Items card with real Cloudinary image, note, subtotal, configured tax label, Order Total
    const itemsCard = screen.getByRole("region", { name: "Ordered Items" });
    expect(within(itemsCard).getByRole("img", { name: "Chicken Egg Roll" })).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/hom/image/upload/chicken-egg-roll.jpg",
    );
    expect(within(itemsCard).getByText("2 × Chicken Egg Roll")).toBeInTheDocument();
    expect(within(itemsCard).getByText("Regular Size, Extra Mint Mayo")).toBeInTheDocument();
    expect(within(itemsCard).getByText("Applicable Taxes (GST 5%)")).toBeInTheDocument();
    expect(within(itemsCard).getByText("Order Total")).toBeInTheDocument();
    expect(within(itemsCard).getByText(/375\.90/)).toBeInTheDocument();

    // Payment Details card
    const payCard = screen.getByRole("region", { name: "Payment Details" });
    expect(within(payCard).getByTestId("payment-status-badge")).toHaveTextContent("Refund Pending");
    expect(within(payCard).getByText("UPI (Online)")).toBeInTheDocument();
    expect(within(payCard).getByText(/375\.90/)).toBeInTheDocument();

    // Delivery Information card with View on Map link
    const delCard = screen.getByRole("region", { name: "Delivery Information" });
    expect(
      within(delCard).getByText(/262, Buxi Bazaar, Roshan Bagh, Prayagraj/),
    ).toBeInTheDocument();
    expect(within(delCard).getByText("Near Qadri Chemist")).toBeInTheDocument();
    const mapLink = within(delCard).getByRole("link", { name: /View on Map/i });
    expect(mapLink.getAttribute("href")).toContain("mlat=25.435800");
    expect(mapLink.getAttribute("href")).toContain("mlon=81.846300");

    // Pale-pink Order Timeline card shows Order Placed + Rejected (no fabricated food prep stages)
    const timelineCard = screen.getByRole("region", { name: "Order Timeline" });
    expect(timelineCard).toHaveClass("bg-[#fdf3f4]");
    expect(within(timelineCard).getByText("Order Placed")).toBeInTheDocument();
    expect(within(timelineCard).getByText("Rejected")).toBeInTheDocument();
    expect(within(timelineCard).queryByText("Preparing")).toBeNull();
    expect(within(timelineCard).getByTestId("timeline-info-banner")).toHaveTextContent(
      /rejected by the kitchen/i,
    );
  });

  it("supports eligible cancellation confirmation flow, Completed/Preparing/Ready/Cancelled stages, and Socket.IO updates", async () => {
    vi.spyOn(OrderDetailsRoute, "useParams").mockReturnValue({
      orderId: "HOM-7701",
    } as never);
    const activeOrder = buildDetailOrder({
      _id: "ord_7701",
      id: "HOM-7701",
      orderNumber: "HOM-7701",
      status: "CONFIRMED",
      paymentStatus: "PAID",
      canCancel: true,
      items: [
        { productId: "p1", name: "Chicken Egg Roll", quantity: 1, lineTotal: 179 },
        { productId: "p2", name: "Oreo Shake", quantity: 1, lineTotal: 119 },
      ],
      subtotal: 298,
      taxTotal: 14.9,
      total: 312.9,
    });
    delete activeOrder.rejectionReason;
    vi.spyOn(apiClient, "get").mockResolvedValue(activeOrder);
    const cancelSpy = vi.spyOn(storefrontOrdersService, "cancelOrder").mockResolvedValue(
      mapBackendOrder({
        ...activeOrder,
        status: "CANCELLED",
        paymentStatus: "REFUNDED",
        canCancel: false,
        refundedAt: "2026-12-17T01:10:00.000Z",
        razorpayRefundId: "rfnd_123",
      }),
    );

    const OrderDetailsPage = OrderDetailsRoute.options.component!;
    render(<OrderDetailsPage />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // Multi-item rendering & Cancel Order button shown for eligible CONFIRMED order
    expect(screen.getByText("1 × Chicken Egg Roll")).toBeInTheDocument();
    expect(screen.getByText("1 × Oreo Shake")).toBeInTheDocument();
    const cancelBtn = screen.getByRole("button", { name: /Cancel Order/i });
    expect(cancelBtn).toBeEnabled();

    // Open confirmation dialog & confirm cancellation
    fireEvent.click(cancelBtn);
    expect(screen.getByRole("heading", { name: /Cancel Order #HOM-7701\?/i })).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Confirm Cancellation/i }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(cancelSpy).toHaveBeenCalledWith("HOM-7701");
    expect(document.getElementById("order-status-pill")).toHaveTextContent("Cancelled");
    expect(screen.queryByRole("button", { name: /Cancel Order/i })).toBeNull();

    // Socket.IO PREPARING transition hides Cancel Order and renders Track Live + 5-stage timeline
    cleanup();
    storefrontOrdersService.clearSessionOrders();
    vi.spyOn(apiClient, "get").mockResolvedValue({
      ...activeOrder,
      status: "PREPARING",
      canCancel: false,
      preparingAt: "2026-12-17T01:05:00.000Z",
    });
    render(<OrderDetailsPage />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.queryByRole("button", { name: /Cancel Order/i })).toBeNull();
    expect(screen.getByRole("link", { name: /Track Live/i })).toHaveAttribute(
      "href",
      "/track-order",
    );
    expect(
      within(screen.getByRole("region", { name: "Order Timeline" })).getByText("Preparing"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("timeline-info-banner")).toHaveTextContent(
      /Cancellation is unavailable after kitchen preparation has started/i,
    );

    // Live READY transition shows external delivery partner notice, then COMPLETED
    act(() => {
      socketCallbacks.onOrderEvent?.(
        "order:updated",
        mapBackendOrder({
          ...activeOrder,
          status: "READY",
          canCancel: false,
          readyAt: "2026-12-17T01:20:00.000Z",
        }),
      );
    });
    expect(document.getElementById("order-status-pill")).toHaveTextContent("Ready for Pickup");
    expect(screen.getByTestId("timeline-info-banner")).toHaveTextContent(
      /external delivery partner/i,
    );

    act(() => {
      socketCallbacks.onOrderEvent?.(
        "order:updated",
        mapBackendOrder({
          ...activeOrder,
          status: "COMPLETED",
          canCancel: false,
          updatedAt: "2026-12-17T01:35:00.000Z",
        }),
      );
    });
    expect(document.getElementById("order-status-pill")).toHaveTextContent("Completed");
    expect(document.getElementById("order-status-pill")).toHaveClass("bg-[#dcfce7]");
  });
});
