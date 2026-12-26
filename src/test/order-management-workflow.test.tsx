import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ordersStore } from "@/stores/orders-store";
import { realtimeService } from "@/services/realtime-service";
import type { BackendOrderView } from "@/services/backend-mappers";
import type { BackendOrderStatus } from "@/types";
import { Route as AdminOrderDetailsRoute } from "@/routes/admin.orders.$orderId";
import { Route as AdminOrdersListRoute } from "@/routes/admin.orders.index";
import { Route as ManagerOrderDetailsRoute } from "@/routes/manager.orders.$orderId";
import { Route as ManagerOrdersListRoute } from "@/routes/manager.orders.index";

let currentOrderIdParam = "HOM-9501";
const realtimeCallbacks: {
  onOrderEvent?: (
    event: string,
    order: ReturnType<typeof import("@/services/backend-mappers").mapBackendOrder>,
  ) => void;
  onKitchenUpdate?: (raw: BackendOrderView) => void;
} = {};

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    useNavigate: () => vi.fn(),
    createFileRoute: () => (opts: { component: React.ComponentType }) => ({
      options: opts,
      useParams: () => ({ orderId: currentOrderIdParam }),
    }),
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

function makeOrder(
  status: BackendOrderStatus,
  overrides: Partial<BackendOrderView> = {},
): BackendOrderView {
  return {
    _id: "ord_wf_1",
    id: "HOM-9501",
    orderNumber: "HOM-9501",
    customerId: "cust_1",
    customer: { name: "Riya Sharma", email: "riya@example.com", phone: "+919876543210" },
    delivery: {
      address: "42 Park Street, Sector 12",
      landmark: "Gate 1",
      contact: "+919876543210",
    },
    items: [
      {
        productId: "prod_1",
        productSlug: "paneer-roll",
        name: "Paneer Tikka Roll",
        veg: true,
        quantity: 2,
        unitPrice: 180,
        lineTotal: 360,
      },
    ],
    subtotal: 360,
    taxTotal: 18,
    total: 378,
    prepMinutes: 20,
    prepExtensionMinutes: 0,
    serverTime: new Date().toISOString(),
    status,
    paymentStatus: status === "REJECTED" || status === "CANCELLED" ? "REFUND_PENDING" : "PAID",
    canCancel: status === "PENDING_ACCEPTANCE" || status === "CONFIRMED",
    createdAt: "2026-12-16T18:00:00.000Z",
    ...overrides,
  };
}

describe("Admin and Manager strictly status-driven order workflow", () => {
  let serverOrder: BackendOrderView;

  beforeEach(() => {
    currentOrderIdParam = "HOM-9501";
    ordersStore.set([]);
    vi.stubEnv("VITE_API_BASE_URL", "https://api.houseofmunch.in/api/v1");
    serverOrder = makeOrder("PENDING_ACCEPTANCE");

    vi.spyOn(realtimeService, "subscribe").mockImplementation((handlers) => {
      if (handlers.onOrderEvent) realtimeCallbacks.onOrderEvent = handlers.onOrderEvent;
      if (handlers.onKitchenUpdate) realtimeCallbacks.onKitchenUpdate = handlers.onKitchenUpdate;
      return () => {
        delete realtimeCallbacks.onOrderEvent;
        delete realtimeCallbacks.onKitchenUpdate;
      };
    });
    vi.spyOn(realtimeService, "subscribeToOrder").mockImplementation(() => () => {});

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if ((url.endsWith("/admin/orders") || url.includes("/admin/orders?")) && method === "GET") {
        return jsonResponse({ items: [serverOrder], total: 1, page: 1, limit: 100 });
      }
      if (
        (url.endsWith("/manager/orders") || url.includes("/manager/orders?")) &&
        method === "GET"
      ) {
        return jsonResponse({ items: [serverOrder], total: 1, page: 1, limit: 100 });
      }
      if (url.endsWith("/admin/orders/HOM-9501") && method === "GET") {
        return jsonResponse(serverOrder);
      }
      if (url.endsWith("/manager/orders/HOM-9501") && method === "GET") {
        return jsonResponse(serverOrder);
      }
      if (url.endsWith("/prep-time") && method === "PATCH") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { addMinutes?: number };
        serverOrder = makeOrder(serverOrder.status, {
          prepExtensionMinutes: Math.min(
            10,
            (serverOrder.prepExtensionMinutes ?? 0) + (body.addMinutes ?? 0),
          ),
        });
        return jsonResponse(serverOrder);
      }
      if (url.endsWith("/status") && method === "PATCH") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { status: BackendOrderStatus };
        const nowIso = new Date().toISOString();
        const extra: Partial<BackendOrderView> = {};
        if (body.status === "PREPARING") {
          extra.preparingAt = nowIso;
          extra.estimatedReadyAt = new Date(Date.now() + 25 * 60_000).toISOString();
        }
        if (body.status === "READY") {
          extra.readyAt = nowIso;
        }
        serverOrder = makeOrder(body.status, {
          ...(serverOrder.prepExtensionMinutes !== undefined
            ? { prepExtensionMinutes: serverOrder.prepExtensionMinutes }
            : {}),
          ...extra,
        });
        return jsonResponse(serverOrder);
      }
      return jsonResponse({ message: "Not found" }, 404);
    });
  });

  afterEach(() => {
    cleanup();
    ordersStore.set([]);
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("enforces exact Stage 1 -> 5 action visibility and transitions in Admin Order Details and preserves state on refresh", async () => {
    const AdminDetails = AdminOrderDetailsRoute.options.component!;
    const firstRender = render(<AdminDetails />);

    const bar = await screen.findByTestId("admin-workflow-actions");
    expect(screen.getByTestId("admin-order-stage-badge")).toHaveTextContent(
      "NEW / AWAITING ACCEPTANCE",
    );

    // Stage 1: ONLY Accept Order, Reject Order, Extend Prep Time
    expect(within(bar).getByRole("button", { name: "Accept Order" })).toBeInTheDocument();
    expect(within(bar).getByRole("button", { name: "Reject Order" })).toBeInTheDocument();
    expect(within(bar).getByRole("button", { name: "Extend Prep Time" })).toBeInTheDocument();
    expect(within(bar).queryByRole("button", { name: /start preparation/i })).toBeNull();
    expect(within(bar).queryByRole("button", { name: /mark ready/i })).toBeNull();
    expect(within(bar).queryByRole("button", { name: /complete order/i })).toBeNull();

    // Extend Prep Time works in Stage 1
    fireEvent.click(within(bar).getByRole("button", { name: "Extend Prep Time" }));
    fireEvent.click(await screen.findByRole("button", { name: "+5 mins" }));
    await waitFor(() => {
      expect(screen.getByText("25")).toBeInTheDocument();
    });

    // Accept Order -> moves strictly to Stage 2 (ACCEPTED — WAITING FOR PREPARATION), never PREPARING
    fireEvent.click(within(bar).getByRole("button", { name: "Accept Order" }));
    await waitFor(() => {
      expect(screen.getByTestId("admin-order-stage-badge")).toHaveTextContent(
        "ACCEPTED — WAITING FOR PREPARATION",
      );
    });
    expect(within(bar).queryByRole("button", { name: "Accept Order" })).toBeNull();
    expect(within(bar).queryByRole("button", { name: "Reject Order" })).toBeNull();
    expect(within(bar).queryByRole("button", { name: /extend prep/i })).toBeNull();
    expect(within(bar).getByRole("button", { name: "Start Preparation" })).toBeInTheDocument();

    // Simulated page refresh preserves Stage 2
    firstRender.unmount();
    ordersStore.set([]);
    render(<AdminDetails />);
    const refreshedBar = await screen.findByTestId("admin-workflow-actions");
    expect(screen.getByTestId("admin-order-stage-badge")).toHaveTextContent(
      "ACCEPTED — WAITING FOR PREPARATION",
    );
    expect(
      within(refreshedBar).getByRole("button", { name: "Start Preparation" }),
    ).toBeInTheDocument();

    // Stage 3: Start Preparation -> ONLY Mark Ready for Pickup + live countdown
    fireEvent.click(within(refreshedBar).getByRole("button", { name: "Start Preparation" }));
    await waitFor(() => {
      expect(screen.getByTestId("admin-order-stage-badge")).toHaveTextContent("PREPARING");
    });
    expect(
      within(refreshedBar).getByRole("button", { name: "Mark Ready for Pickup" }),
    ).toBeInTheDocument();
    expect(within(refreshedBar).queryByRole("button", { name: "Start Preparation" })).toBeNull();
    expect(within(refreshedBar).queryByRole("button", { name: /complete order/i })).toBeNull();

    // Stage 4: Mark Ready for Pickup -> ONLY Complete Order
    fireEvent.click(within(refreshedBar).getByRole("button", { name: "Mark Ready for Pickup" }));
    await waitFor(() => {
      expect(screen.getByTestId("admin-order-stage-badge")).toHaveTextContent("READY FOR PICKUP");
    });
    expect(
      within(refreshedBar).getByRole("button", { name: "Complete Order" }),
    ).toBeInTheDocument();
    expect(within(refreshedBar).queryByRole("button", { name: /mark ready/i })).toBeNull();

    // Stage 5: Complete Order -> read-only, zero operational buttons
    fireEvent.click(within(refreshedBar).getByRole("button", { name: "Complete Order" }));
    await waitFor(() => {
      expect(screen.getByTestId("admin-order-stage-badge")).toHaveTextContent("COMPLETED");
    });
    expect(within(refreshedBar).queryAllByRole("button")).toHaveLength(0);
  });

  it("enforces Manager RBAC boundaries (no Reject button) and stage-driven buttons across Manager Details and Queue", async () => {
    const ManagerDetails = ManagerOrderDetailsRoute.options.component!;
    render(<ManagerDetails />);

    const bar = await screen.findByTestId("manager-workflow-actions");
    expect(screen.getByTestId("manager-order-stage-badge")).toHaveTextContent(
      "NEW / AWAITING ACCEPTANCE",
    );

    // Manager in Stage 1 sees Accept Order and Extend Prep Time ONLY (never Reject Order!)
    expect(within(bar).getByRole("button", { name: "Accept Order" })).toBeInTheDocument();
    expect(within(bar).getByRole("button", { name: "Extend Prep Time" })).toBeInTheDocument();
    expect(within(bar).queryByRole("button", { name: /reject/i })).toBeNull();
    expect(within(bar).queryByRole("button", { name: /start preparation/i })).toBeNull();

    // Manager clicks Accept -> CONFIRMED, then Socket.IO update to CANCELLED removes all operational actions
    fireEvent.click(within(bar).getByRole("button", { name: "Accept Order" }));
    await waitFor(() => {
      expect(screen.getByTestId("manager-order-stage-badge")).toHaveTextContent(
        "ACCEPTED — WAITING FOR PREPARATION",
      );
    });
    expect(within(bar).getByRole("button", { name: "Start Preparation" })).toBeInTheDocument();

    act(() => {
      realtimeCallbacks.onKitchenUpdate?.(makeOrder("CANCELLED"));
    });
    await waitFor(() => {
      expect(screen.getByTestId("manager-order-stage-badge")).toHaveTextContent("CANCELLED");
    });
    expect(within(bar).queryAllByRole("button")).toHaveLength(0);
  });

  it("synchronizes Rejected/Terminal states and list stage columns across Admin and Manager order queues", async () => {
    serverOrder = makeOrder("REJECTED");
    const AdminList = AdminOrdersListRoute.options.component!;
    const { unmount } = render(<AdminList />);
    expect(await screen.findByText("#HOM-9501")).toBeInTheDocument();
    expect(screen.getAllByText(/Rejected/).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Accept Order" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Start Preparation" })).toBeNull();
    unmount();

    ordersStore.set([]);
    serverOrder = makeOrder("PENDING_ACCEPTANCE");
    const ManagerList = ManagerOrdersListRoute.options.component!;
    render(<ManagerList />);
    expect(await screen.findByText("#HOM-9501")).toBeInTheDocument();
    expect(screen.getByText("₹378")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accept Order" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /reject/i })).toBeNull();

    // Live Socket.IO update moves queue row to PREPARING -> Mark Ready for Pickup
    act(() => {
      const nowIso = new Date().toISOString();
      realtimeCallbacks.onKitchenUpdate?.(
        makeOrder("PREPARING", {
          preparingAt: nowIso,
          estimatedReadyAt: new Date(Date.now() + 20 * 60_000).toISOString(),
        }),
      );
    });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Mark Ready for Pickup" })).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "Accept Order" })).toBeNull();
  });
});
