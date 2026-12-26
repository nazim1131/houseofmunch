import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { mapBackendOrder, type BackendOrderView } from "@/services/backend-mappers";
import { menuService } from "@/services/menu-service";
import { storefrontOrdersService } from "@/services/storefront-orders-service";
import { realtimeService } from "@/services/realtime-service";
import { menuActions } from "@/stores/menu-store";
import { Route as TrackOrderRoute } from "@/routes/track-order";

const socketCallbacks: {
  onOrderEvent?: (event: string, order: ReturnType<typeof mapBackendOrder>) => void;
  onOrderSnapshot?: (order: ReturnType<typeof mapBackendOrder>) => void;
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

function buildBackendOrder(overrides: Partial<BackendOrderView> = {}): BackendOrderView {
  return {
    _id: "ord_mongo_1",
    id: "HOM-7701",
    orderNumber: "HOM-7701",
    customerId: "cust_1",
    customer: { name: "Nazim", email: "nazim@example.com", phone: "+919876543210" },
    delivery: { address: "24 MG Road, Indiranagar", landmark: "Metro", contact: "+919876543210" },
    items: [
      {
        productId: "prod_1",
        productSlug: "paneer-roll",
        name: "Paneer Roll",
        quantity: 1,
        unitPrice: 180,
        lineTotal: 180,
      },
    ],
    subtotal: 180,
    taxTotal: 9,
    total: 189,
    prepMinutes: 20,
    prepExtensionMinutes: 0,
    preparingAt: "2026-12-16T18:00:00.000Z",
    estimatedReadyAt: "2026-12-16T18:20:00.000Z",
    serverTime: "2026-12-16T18:00:00.000Z",
    status: "PREPARING",
    paymentStatus: "PAID",
    canCancel: false,
    createdAt: "2026-12-16T17:58:00.000Z",
    ...overrides,
  };
}

describe("Dynamic Estimated Preparation Countdown on Track Order page", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-16T18:00:00.000Z"));
    vi.stubEnv("VITE_API_BASE_URL", "https://api.houseofmunch.in/api/v1");
    storefrontOrdersService.clearSessionOrders();
    menuActions.setCatalog({ categories: [], products: [] });
    vi.spyOn(menuService, "listProducts").mockResolvedValue([]);

    vi.spyOn(realtimeService, "subscribe").mockImplementation((handlers) => {
      if (handlers.onOrderEvent) {
        socketCallbacks.onOrderEvent = handlers.onOrderEvent;
      }
      return () => {
        delete socketCallbacks.onOrderEvent;
      };
    });
    vi.spyOn(realtimeService, "subscribeToOrder").mockImplementation((_id, onSnapshot) => {
      if (onSnapshot) {
        socketCallbacks.onOrderSnapshot = onSnapshot;
      }
      return () => {
        delete socketCallbacks.onOrderSnapshot;
      };
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    storefrontOrdersService.clearSessionOrders();
    menuActions.setCatalog({ categories: [], products: [] });
  });

  it("counts down every second from persisted estimatedReadyAt, preserves progress across remount, and handles visibility resume", async () => {
    const backendOrder = buildBackendOrder();
    vi.spyOn(storefrontOrdersService, "fetchCurrentOrder").mockImplementation(async () => {
      const mapped = mapBackendOrder({
        ...backendOrder,
        serverTime: new Date().toISOString(),
      });
      storefrontOrdersService.applyRealtimeOrder(mapped);
      return mapped;
    });

    const TrackOrderComponent = TrackOrderRoute.options.component!;
    const { unmount } = render(<TrackOrderComponent />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId("prep-countdown-value")).toHaveTextContent("20 mins left");

    act(() => {
      vi.advanceTimersByTime(18_000);
    });
    expect(screen.getByTestId("prep-countdown-value")).toHaveTextContent("19 mins 42 secs left");

    // Simulate page refresh / unmount & remount 90s later: interval cleaned up and server fetch preserves deadline
    const clearIntervalSpy = vi.spyOn(window, "clearInterval");
    unmount();
    expect(clearIntervalSpy).toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(90_000);
    });

    render(<TrackOrderComponent />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId("prep-countdown-value")).toHaveTextContent("18 mins 12 secs left");

    // Simulate tab throttling/hibernation followed by visibilitychange snap
    act(() => {
      vi.setSystemTime(new Date("2026-12-16T18:14:48.000Z"));
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: "visible",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(screen.getByTestId("prep-countdown-value")).toHaveTextContent("5 mins 12 secs left");
  });

  it("keeps remaining time consistent across devices with different local device clocks using serverTime offset", () => {
    const serverSnapshot = buildBackendOrder({
      preparingAt: "2026-12-16T18:00:00.000Z",
      estimatedReadyAt: "2026-12-16T18:20:00.000Z",
      serverTime: "2026-12-16T18:05:00.000Z",
    });

    // Device A clock is 4 minutes AHEAD of real server time
    vi.setSystemTime(new Date("2026-12-16T18:09:00.000Z"));
    const deviceAOrder = mapBackendOrder(serverSnapshot);
    vi.spyOn(storefrontOrdersService, "fetchCurrentOrder").mockResolvedValue(deviceAOrder);
    storefrontOrdersService.applyRealtimeOrder(deviceAOrder);

    const TrackOrderComponent = TrackOrderRoute.options.component!;
    const firstRender = render(<TrackOrderComponent />);
    expect(screen.getByTestId("prep-countdown-value")).toHaveTextContent("15 mins left");
    firstRender.unmount();
    storefrontOrdersService.clearSessionOrders();

    // Device B clock is 6 minutes BEHIND real server time
    vi.setSystemTime(new Date("2026-12-16T17:59:00.000Z"));
    const deviceBOrder = mapBackendOrder(serverSnapshot);
    storefrontOrdersService.applyRealtimeOrder(deviceBOrder);

    render(<TrackOrderComponent />);
    expect(screen.getByTestId("prep-countdown-value")).toHaveTextContent("15 mins left");
  });

  it("handles deadline expiration without showing '0 mins left', and responds live to Socket.IO prep extension, READY, and CANCELLED transitions", async () => {
    const initialOrder = mapBackendOrder(buildBackendOrder());
    vi.spyOn(storefrontOrdersService, "fetchCurrentOrder").mockResolvedValue(initialOrder);
    storefrontOrdersService.applyRealtimeOrder(initialOrder);

    const TrackOrderComponent = TrackOrderRoute.options.component!;
    render(<TrackOrderComponent />);

    // Advance past the 20-minute deadline (should NEVER auto-mark READY or show "0 mins left")
    act(() => {
      vi.advanceTimersByTime(20 * 60_000 + 5_000);
    });
    expect(screen.getByTestId("prep-countdown-value")).toHaveTextContent(
      "Preparation taking longer than expected",
    );
    expect(screen.queryByText(/0 mins left/i)).toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Track Your Order");

    // Socket.IO broadcast when Manager/Admin extends prep time (+5 mins) immediately resumes live countdown
    act(() => {
      const serverNow = new Date("2026-12-16T18:20:05.000Z");
      const revised = mapBackendOrder(
        buildBackendOrder({
          prepExtensionMinutes: 5,
          estimatedReadyAt: "2026-12-16T18:25:05.000Z",
          serverTime: serverNow.toISOString(),
        }),
      );
      socketCallbacks.onOrderEvent?.("order:updated", revised);
    });
    expect(screen.getByTestId("prep-countdown-value")).toHaveTextContent("5 mins left");

    // Socket.IO READY status replaces countdown with Ready for Pickup state
    act(() => {
      socketCallbacks.onOrderEvent?.(
        "order:updated",
        mapBackendOrder(
          buildBackendOrder({
            status: "READY",
            readyAt: "2026-12-16T18:22:00.000Z",
            serverTime: "2026-12-16T18:22:00.000Z",
          }),
        ),
      );
    });
    expect(screen.getByTestId("prep-countdown-value")).toHaveTextContent("Ready for Pickup");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Track Your Order");

    // CANCELLED / REJECTED hides the preparation countdown card completely
    act(() => {
      socketCallbacks.onOrderEvent?.(
        "order:updated",
        mapBackendOrder(
          buildBackendOrder({
            status: "CANCELLED",
            cancellationReason: "Cancelled at customer request",
            serverTime: "2026-12-16T18:22:10.000Z",
          }),
        ),
      );
    });
    expect(screen.queryByTestId("prep-countdown-value")).toBeNull();
    expect(screen.getByTestId("terminal-order-banner")).toHaveTextContent("Order Cancelled");
    expect(screen.getByTestId("terminal-order-banner")).toHaveTextContent(
      "Cancelled at customer request",
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Track Your Order");
  });

  it("renders redesigned Track Order layout across NEW, CONFIRMED, COMPLETED, and REJECTED stages with real thumbnails, delivery map link, and All My Orders navigation", async () => {
    menuActions.setCatalog({
      categories: [],
      products: [
        {
          id: "prod_1",
          name: "Paneer Roll",
          categoryId: "rolls",
          description: "Spiced paneer wrap",
          longDescription: "Spiced paneer wrap",
          price: 180,
          veg: true,
          image: "https://res.cloudinary.com/hom/image/upload/paneer-roll.jpg",
          gallery: [],
          addOns: [],
          defaultNote: "Regular",
          prepMinutes: 20,
          available: true,
          pairsWith: [],
        },
      ],
    });

    const rawNewOrder = buildBackendOrder({
      status: "PENDING_ACCEPTANCE",
      delivery: {
        address: "262, Buxi Bazaar, Roshan Bagh, Prayagraj",
        landmark: "Near Qadri Chemist",
        contact: "+919876543210",
        deliveryInstructions: "Ring bell twice",
        latitude: 25.4358,
        longitude: 81.8463,
      },
      items: [
        {
          productId: "prod_1",
          productSlug: "paneer-roll",
          name: "Paneer Roll",
          quantity: 2,
          unitPrice: 180,
          lineTotal: 360,
          note: "Extra Mint Chutney",
        },
      ],
      subtotal: 360,
      taxTotal: 18,
      total: 378,
    });
    delete rawNewOrder.preparingAt;
    delete rawNewOrder.estimatedReadyAt;
    const newOrder = mapBackendOrder(rawNewOrder);

    vi.spyOn(storefrontOrdersService, "fetchCurrentOrder").mockResolvedValue(newOrder);
    storefrontOrdersService.applyRealtimeOrder(newOrder);

    const TrackOrderComponent = TrackOrderRoute.options.component!;
    render(<TrackOrderComponent />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // Dedicated header brand and All My Orders navigation
    const allOrdersLink = screen.getByRole("link", { name: /All My Orders/i });
    expect(allOrdersLink).toHaveAttribute("href", "/orders");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Track Your Order");
    expect(screen.getByText("Order #HOM-7701")).toBeInTheDocument();

    // 5-stage progress tracker renders (both desktop horizontal & mobile vertical) with Pending for stages 2-5
    expect(screen.getAllByText("Order Placed").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Order Accepted").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Preparing").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Ready for Pickup").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Completed").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Pending").length).toBeGreaterThanOrEqual(4);
    expect(screen.queryByTestId("prep-countdown-value")).toBeNull();

    // Order Details card with real Cloudinary product thumbnail, variant note, and Paid Online total
    const itemThumbnail = screen.getByRole("img", { name: "Paneer Roll" });
    expect(itemThumbnail).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/hom/image/upload/paneer-roll.jpg",
    );
    expect(screen.getByText("2 × Paneer Roll")).toBeInTheDocument();
    expect(screen.getByText("Extra Mint Chutney")).toBeInTheDocument();
    expect(screen.getByText("Paid Online (incl. tax)")).toBeInTheDocument();
    expect(screen.getAllByText(/378/).length).toBeGreaterThanOrEqual(1);

    // Delivery Information card with address, landmark, instructions, coordinates link, and external partner notice
    expect(screen.getByText("262, Buxi Bazaar, Roshan Bagh, Prayagraj")).toBeInTheDocument();
    expect(screen.getByText("Landmark: Near Qadri Chemist")).toBeInTheDocument();
    expect(screen.getByText("Instructions: Ring bell twice")).toBeInTheDocument();
    const mapLink = screen.getByRole("link", { name: /View Pinned Location/i });
    expect(mapLink.getAttribute("href")).toContain("mlat=25.435800");
    expect(mapLink.getAttribute("href")).toContain("mlon=81.846300");
    expect(
      screen.getByText(
        /Once marked Ready for Pickup, your order is handed off to the external delivery partner/i,
      ),
    ).toBeInTheDocument();

    // Live Socket.IO transition: PENDING_ACCEPTANCE -> CONFIRMED (shows stage 2 timestamp; Pending drops from 8 to 6)
    expect(screen.getAllByText("Pending")).toHaveLength(8);
    act(() => {
      const confirmedRaw = buildBackendOrder({
        status: "CONFIRMED",
        updatedAt: "2026-12-16T18:01:00.000Z",
        serverTime: "2026-12-16T18:01:00.000Z",
      });
      delete confirmedRaw.preparingAt;
      delete confirmedRaw.estimatedReadyAt;
      socketCallbacks.onOrderEvent?.("order:updated", mapBackendOrder(confirmedRaw));
    });
    expect(screen.getAllByText("Pending")).toHaveLength(6);

    // Live Socket.IO transition: CONFIRMED -> COMPLETED (Accepted label + completion timestamp, no Pending)
    act(() => {
      socketCallbacks.onOrderEvent?.(
        "order:updated",
        mapBackendOrder(
          buildBackendOrder({
            status: "COMPLETED",
            preparingAt: "2026-12-16T18:02:00.000Z",
            readyAt: "2026-12-16T18:15:00.000Z",
            updatedAt: "2026-12-16T18:30:00.000Z",
            serverTime: "2026-12-16T18:30:00.000Z",
          }),
        ),
      );
    });
    expect(screen.queryByTestId("prep-countdown-value")).toBeNull();
    expect(screen.queryByText("Pending")).toBeNull();

    // Terminal REJECTED state does not falsely show completion
    act(() => {
      socketCallbacks.onOrderEvent?.(
        "order:updated",
        mapBackendOrder(
          buildBackendOrder({
            status: "REJECTED",
            rejectionReason: "Kitchen closed for maintenance",
            paymentStatus: "REFUNDED",
            serverTime: "2026-12-16T18:31:00.000Z",
          }),
        ),
      );
    });
    expect(screen.getByTestId("terminal-order-banner")).toHaveTextContent("Order Rejected");
    expect(screen.getByTestId("terminal-order-banner")).toHaveTextContent(
      "Kitchen closed for maintenance",
    );
    expect(screen.queryByTestId("prep-countdown-value")).toBeNull();
  });
});
