import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ordersStore } from "@/stores/orders-store";
import { realtimeService } from "@/services/realtime-service";
import type { BackendOrderView } from "@/services/backend-mappers";
import { Route as AdminOrdersListRoute } from "@/routes/admin.orders.index";

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    useNavigate: () => vi.fn(),
    createFileRoute: () => (opts: { component: React.ComponentType }) => ({
      options: opts,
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
  mongoId: string,
  orderNumber: string,
  overrides: Partial<BackendOrderView> = {},
): BackendOrderView {
  return {
    _id: mongoId,
    id: orderNumber,
    orderNumber,
    customerId: "cust_1",
    customer: { name: "Naheed Zahra", email: "naheed@example.in", phone: "+919876543210" },
    delivery: {
      address: "262 Buxi Bazaar, Prayagraj",
      landmark: "Gate 1",
      contact: "+919876543210",
    },
    items: [
      {
        productId: "prod_1",
        productSlug: "chicken-egg-roll",
        name: "Chicken Egg Roll",
        veg: false,
        quantity: 2,
        unitPrice: 179,
        lineTotal: 358,
      },
    ],
    subtotal: 358,
    taxTotal: 17.9,
    total: 375.9,
    prepMinutes: 25,
    prepExtensionMinutes: 0,
    status: "REJECTED",
    paymentStatus: "REFUNDED",
    isArchived: false,
    createdAt: "2026-12-17T01:02:00.000Z",
    ...overrides,
  };
}

describe("Admin Orders Management — Delete / Archive & Restore UI", () => {
  let dbOrders: BackendOrderView[];
  let failDelete: boolean;

  beforeEach(() => {
    ordersStore.set([]);
    failDelete = false;
    dbOrders = [
      makeOrder("65f1a0000000000000000001", "HOM-TEST01", { customer: { name: "Test User One" } }),
      makeOrder("65f1a0000000000000000002", "HOM-KEEP02", {
        customer: { name: "Regular Customer" },
        status: "COMPLETED",
        paymentStatus: "PAID",
        total: 459,
      }),
    ];

    vi.stubEnv("VITE_API_BASE_URL", "https://api.houseofmunch.in/api/v1");
    vi.spyOn(realtimeService, "subscribe").mockImplementation(() => () => {});

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.includes("/admin/orders") && method === "GET") {
        const parsed = new URL(url);
        const archivedOnly = parsed.searchParams.get("archived") === "true";
        const items = dbOrders.filter((o) => Boolean(o.isArchived) === archivedOnly);
        return jsonResponse({ items, total: items.length, page: 1, limit: 100 });
      }

      if (method === "DELETE" && url.includes("/admin/orders/")) {
        if (failDelete) {
          return jsonResponse({ message: "Unable to archive order right now." }, 500);
        }
        const id = decodeURIComponent(url.split("/admin/orders/")[1] ?? "");
        const target = dbOrders.find((o) => o._id === id || o.orderNumber === id);
        if (!target) return jsonResponse({ message: "Order not found." }, 404);
        target.isArchived = true;
        target.archivedAt = "2026-12-21T10:30:00.000Z";
        return jsonResponse({ archived: true, alreadyArchived: false, order: target });
      }

      if (method === "POST" && url.endsWith("/restore")) {
        const raw = url.split("/admin/orders/")[1]?.replace(/\/restore$/, "") ?? "";
        const id = decodeURIComponent(raw);
        const target = dbOrders.find((o) => o._id === id || o.orderNumber === id);
        if (!target) return jsonResponse({ message: "Order not found." }, 404);
        target.isArchived = false;
        delete target.archivedAt;
        return jsonResponse({ archived: false, alreadyRestored: false, order: target });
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

  it("renders Delete action column, opens confirmation modal, supports Cancel, and handles archive error safely", async () => {
    const AdminOrders = AdminOrdersListRoute.options.component!;
    render(<AdminOrders />);

    expect(await screen.findByText("#HOM-TEST01")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /actions/i })).toBeInTheDocument();

    const deleteBtn = screen.getByRole("button", { name: "Delete order #HOM-TEST01" });
    fireEvent.click(deleteBtn);

    const dialog = await screen.findByRole("dialog", { name: "Delete Order?" });
    expect(
      within(dialog).getByText(/remove this order from the active order management list/i),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("#HOM-TEST01")).toBeInTheDocument();
    expect(within(dialog).getByText("Test User One")).toBeInTheDocument();
    expect(within(dialog).getByText("₹375.90")).toBeInTheDocument();

    // Cancel preserves the order and avoids calling DELETE
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("#HOM-TEST01")).toBeInTheDocument();

    // Archive error preserves the order and shows error in modal
    failDelete = true;
    fireEvent.click(screen.getByRole("button", { name: "Delete order #HOM-TEST01" }));
    const errDialog = await screen.findByRole("dialog", { name: "Delete Order?" });
    fireEvent.click(within(errDialog).getByRole("button", { name: "Delete Order" }));

    expect(
      await within(errDialog).findByText(/unable to archive order right now\./i),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "#HOM-TEST01" })).toBeInTheDocument();
  });

  it("archives an order, moves it into Archived Orders with search, and restores it back to active list", async () => {
    const AdminOrders = AdminOrdersListRoute.options.component!;
    render(<AdminOrders />);

    expect(await screen.findByText("#HOM-TEST01")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^All \(2\)$/ })).toBeInTheDocument();

    // Confirm archive of #HOM-TEST01
    fireEvent.click(screen.getByRole("button", { name: "Delete order #HOM-TEST01" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Order?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete Order" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.queryByText("#HOM-TEST01")).toBeNull();
    });
    expect(screen.getByRole("button", { name: /^All \(1\)$/ })).toBeInTheDocument();

    // Switch to Archived Orders view
    fireEvent.click(screen.getByRole("button", { name: /archived orders/i }));
    expect(await screen.findByText("#HOM-TEST01")).toBeInTheDocument();
    expect(screen.queryByText("#HOM-KEEP02")).toBeNull();

    // Search inside Archived Orders
    const searchInput = screen.getByPlaceholderText(/search order id or customer/i);
    fireEvent.change(searchInput, { target: { value: "NOMATCH" } });
    expect(screen.getByText(/no archived orders found/i)).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: "HOM-TEST01" } });
    expect(screen.getByText("#HOM-TEST01")).toBeInTheDocument();

    // Restore order back to active list
    fireEvent.click(screen.getByRole("button", { name: "Restore order #HOM-TEST01" }));
    await waitFor(() => {
      expect(screen.queryByText("#HOM-TEST01")).toBeNull();
    });

    // Switch back to Active Orders -> restored order appears cleanly
    fireEvent.change(searchInput, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /back to active orders/i }));
    expect(await screen.findByText("#HOM-TEST01")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^All \(2\)$/ })).toBeInTheDocument();
  });
});
