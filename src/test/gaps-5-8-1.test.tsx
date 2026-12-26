import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route as AccountRoute } from "@/routes/account";
import { Route as CheckoutRoute } from "@/routes/checkout";
import { Route as AdminSecurityRoute } from "@/routes/admin.security";
import { Route as ManagerSettingsRoute } from "@/routes/manager.settings";
import { Route as AdminAnalyticsRoute } from "@/routes/admin.analytics";
import { Route as AdminNotificationsRoute } from "@/routes/admin.notifications";
import { Route as ManagerNotificationsRoute } from "@/routes/manager.notifications";
import { authService } from "@/services/auth-service";
import { cartActions } from "@/stores/cart-store";
import { menuStore } from "@/stores/menu-store";
import { realtimeService } from "@/services/realtime-service";

const mockNavigate = vi.fn();

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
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

describe("Phase 5.8.1 frontend gap integrations (Gaps A-E)", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");
    mockNavigate.mockReset();
  });

  afterEach(() => {
    authService.clearLocalSession();
    cartActions.clear();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("Gap A: loads, creates, and deletes persisted customer addresses", async () => {
    let addressList = [
      {
        id: "addr-1",
        label: "Home",
        address: "14 MG Road, Indiranagar",
        landmark: "Near Metro",
        contact: "+919800000012",
        isDefault: true,
      },
    ];

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.endsWith("/auth/me")) {
        return new Response(
          JSON.stringify({
            id: "cust-1",
            name: "Nazim",
            email: "nazim@example.com",
            phone: "+919800000012",
            emailVerified: true,
            phoneVerified: false,
            role: "customer",
            roleLabel: "Customer",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/auth/me/addresses") && method === "GET") {
        return new Response(JSON.stringify(addressList), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/auth/me/addresses") && method === "POST") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { label: string; address: string };
        addressList = [
          ...addressList,
          {
            id: "addr-2",
            label: body.label,
            address: body.address,
            landmark: "",
            contact: "+919800000012",
            isDefault: false,
          },
        ];
        return new Response(JSON.stringify(addressList), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/auth/me/addresses/addr-1") && method === "DELETE") {
        addressList = addressList.filter((a) => a.id !== "addr-1");
        return new Response(JSON.stringify(addressList), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    const AccountPage = AccountRoute.options.component!;
    render(<AccountPage />);

    expect(await screen.findByText("14 MG Road, Indiranagar")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "+ Add Address" }));
    fireEvent.change(screen.getByLabelText("Label"), { target: { value: "Studio" } });
    fireEvent.change(screen.getByLabelText("Address"), {
      target: { value: "Block C, Koramangala" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Address" }));

    expect(await screen.findByText("Block C, Koramangala")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Delete Home address" }));
    await waitFor(() => {
      expect(screen.queryByText("14 MG Road, Indiranagar")).toBeNull();
    });
    expect(
      fetchMock.mock.calls.some(
        ([u, i]) =>
          String(u).endsWith("/auth/me/addresses") &&
          (i as RequestInit | undefined)?.method === "POST",
      ),
    ).toBe(true);
  });

  it("Gap A (checkout): auto-fills default saved address from backend in checkout", async () => {
    menuStore.set({
      categories: [
        {
          id: "cat-1",
          name: "Pizza",
          displayName: "Wood-Fired Pizza",
          slug: "pizza",
          image: "pizza",
          description: "",
          active: true,
          displayOrder: 1,
          itemCount: 1,
        },
      ],
      products: [
        {
          id: "prod-1",
          slug: "margherita",
          name: "Margherita",
          description: "Classic pizza",
          longDescription: "Classic wood-fired Margherita pizza",
          categoryId: "cat-1",
          price: 299,
          priceApproved: true,
          image: "margherita",
          gallery: ["margherita"],
          veg: true,
          available: true,
          featured: true,
          addOns: [],
          defaultNote: "Regular size",
          prepMinutes: 15,
          pairsWith: [],
        },
      ],
    });
    cartActions.add("prod-1", [], 1);

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/me/addresses")) {
        return new Response(
          JSON.stringify([
            {
              id: "addr-9",
              label: "Home",
              address: "221B Residency Road",
              landmark: "Opp Metro",
              contact: "+919800000012",
              mapPinLabel: "East Gate",
              deliveryInstructions: "Leave at lobby",
              latitude: 12.9716,
              longitude: 77.5946,
              isDefault: true,
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/cart")) {
        return new Response(
          JSON.stringify({
            items: [{ id: "ci-1", productId: "prod-1", quantity: 1, addOnIds: [] }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/orders/quote")) {
        return new Response(
          JSON.stringify({
            currency: "INR",
            itemsSubtotal: 299,
            addOnsSubtotal: 0,
            subtotal: 299,
            deliveryFee: 0,
            taxLabel: "GST (5%)",
            taxShortLabel: "GST",
            taxRatePercent: 5,
            taxTotal: 14.95,
            total: 313.95,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const CheckoutPage = CheckoutRoute.options.component!;
    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.getByLabelText("Full Street Address")).toHaveValue("221B Residency Road");
    });
    expect(screen.getByLabelText("Landmark")).toHaveValue("Opp Metro");
    expect(screen.getByLabelText("Map Pin Label (Optional)")).toHaveValue("East Gate");
  });

  it("Gap B: invokes POST /auth/staff/password/change for Admin and Manager and clears session", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/staff/password/change")) {
        return new Response(
          JSON.stringify({
            message: "Password updated. All active sessions have been signed out.",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/admin/staff")) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const AdminSecurityPage = AdminSecurityRoute.options.component!;
    const { unmount } = render(<AdminSecurityPage />);
    fireEvent.click(screen.getByRole("button", { name: "Update Password" }));
    fireEvent.change(screen.getByLabelText("Current Password"), {
      target: { value: "OldAdminPass123" },
    });
    fireEvent.change(screen.getByLabelText("New Password"), {
      target: { value: "NewAdminPass123" },
    });
    fireEvent.change(screen.getByLabelText("Confirm Password"), {
      target: { value: "NewAdminPass123" },
    });
    const buttons = screen.getAllByRole("button", { name: "Update Password" });
    fireEvent.click(buttons[buttons.length - 1]!);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({ to: "/admin/login" });
    });
    unmount();

    mockNavigate.mockReset();
    const ManagerSettingsPage = ManagerSettingsRoute.options.component!;
    render(<ManagerSettingsPage />);
    fireEvent.change(screen.getByLabelText("Current Password"), {
      target: { value: "OldMgrPass123" },
    });
    fireEvent.change(screen.getByLabelText("New Password"), { target: { value: "NewMgrPass123" } });
    fireEvent.change(screen.getByLabelText("Confirm New Password"), {
      target: { value: "NewMgrPass123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update Staff Password" }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({ to: "/manager/login" });
    });
    expect(
      fetchMock.mock.calls.filter(([u]) => String(u).endsWith("/auth/staff/password/change")),
    ).toHaveLength(2);
  });

  it("Gap C: loads persisted notifications, marks read via API, and deduplicates live Socket.IO notifications", async () => {
    let realtimeHandler:
      | ((n: {
          id: string;
          targetRole: string;
          category: "Orders" | "Kitchen" | "System" | "Payments";
          eventType: string;
          title: string;
          description: string;
          actionable: boolean;
          read: boolean;
        }) => void)
      | undefined;

    vi.spyOn(realtimeService, "subscribe").mockImplementation((listeners) => {
      realtimeHandler = listeners.onNotificationNew;
      return () => {};
    });

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.includes("/notifications") && method === "GET") {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "n-1",
                targetRole: "ADMIN",
                category: "Orders",
                eventType: "PAYMENT_CONFIRMED",
                title: "Paid Order #HOM-101",
                description: "Customer placed order",
                actionable: true,
                read: false,
              },
            ],
            unreadCount: 1,
            total: 1,
            page: 1,
            limit: 100,
            totalPages: 1,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      const patchMatch = /\/notifications\/([^/]+)\/read$/.exec(url);
      if (patchMatch && method === "PATCH") {
        const nid = patchMatch[1]!;
        return new Response(
          JSON.stringify({
            notification: {
              id: nid,
              targetRole: "ADMIN",
              category: "Orders",
              eventType: nid === "n-2" ? "ORDER_CANCELLED" : "PAYMENT_CONFIRMED",
              title: nid === "n-2" ? "Cancelled Order #HOM-102" : "Paid Order #HOM-101",
              description: nid === "n-2" ? "Cancelled" : "Customer placed order",
              actionable: true,
              read: true,
            },
            unreadCount: 1,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const AdminNotifPage = AdminNotificationsRoute.options.component!;
    const { unmount } = render(<AdminNotifPage />);
    expect(await screen.findByText("Paid Order #HOM-101")).toBeInTheDocument();

    // Emit duplicate live notification + one fresh live notification
    realtimeHandler?.({
      id: "n-1",
      targetRole: "ADMIN",
      category: "Orders",
      eventType: "PAYMENT_CONFIRMED",
      title: "Paid Order #HOM-101",
      description: "Customer placed order",
      actionable: true,
      read: false,
    });
    realtimeHandler?.({
      id: "n-2",
      targetRole: "ADMIN",
      category: "Orders",
      eventType: "ORDER_CANCELLED",
      title: "Cancelled Order #HOM-102",
      description: "Cancelled",
      actionable: true,
      read: false,
    });

    expect(await screen.findByText("Cancelled Order #HOM-102")).toBeInTheDocument();
    expect(screen.getAllByText("Paid Order #HOM-101")).toHaveLength(1);

    fireEvent.click(screen.getAllByRole("button", { name: "Mark read" })[0]!);
    await waitFor(() => {
      expect(screen.getByText(/1 unread/i)).toBeInTheDocument();
    });
    unmount();

    const ManagerNotifPage = ManagerNotificationsRoute.options.component!;
    render(<ManagerNotifPage />);
    expect(await screen.findByText("Paid Order #HOM-101")).toBeInTheDocument();
  });

  it("Gap E: exports analytics CSV from /admin/analytics via /admin/analytics/export", async () => {
    const createObjUrl = vi.fn().mockReturnValue("blob:mock-csv");
    const revokeObjUrl = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { value: createObjUrl, configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revokeObjUrl, configurable: true });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/admin/analytics/export")) {
        return new Response("Section,Metric,Value\nSummary,Paid Revenue (INR),525.00\n", {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="house-of-munch-analytics-test.csv"',
          },
        });
      }
      if (url.includes("/admin/analytics")) {
        return new Response(
          JSON.stringify({
            range: { from: null, to: null },
            summary: {
              totalOrders: 1,
              pendingPaymentCount: 0,
              confirmedCount: 0,
              preparingCount: 0,
              readyCount: 0,
              completedCount: 1,
              cancelledCount: 0,
              rejectedCount: 0,
              activeKitchenCount: 0,
              paidOrdersCount: 1,
              paidRevenue: 525,
              averageOrderValue: 525,
              refundedOrdersCount: 0,
              refundedAmount: 0,
              refundPendingCount: 0,
              failedPaymentsCount: 0,
            },
            categoryBreakdown: [],
            topProducts: [],
            dailySeries: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const AnalyticsPage = AdminAnalyticsRoute.options.component!;
    render(<AnalyticsPage />);

    const exportBtn = await screen.findByRole("button", { name: "Export CSV" });
    expect(exportBtn).toBeEnabled();
    fireEvent.click(exportBtn);

    await waitFor(() => {
      expect(createObjUrl).toHaveBeenCalledTimes(1);
    });
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/admin/analytics/export"))).toBe(
      true,
    );
  });
});
