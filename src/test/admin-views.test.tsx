import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ordersStore } from "@/stores/orders-store";
import { orders as seedOrders } from "@/mocks/orders";
import { Route as AdminDashboardRoute } from "@/routes/admin.dashboard";
import { Route as AdminOrdersRoute } from "@/routes/admin.orders.index";
import { Route as AdminAnalyticsRoute } from "@/routes/admin.analytics";
import { Route as AdminNotificationsRoute } from "@/routes/admin.notifications";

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

describe("admin dashboard, pagination, analytics, and notifications", () => {
  beforeEach(() => {
    ordersStore.set(seedOrders);
  });

  afterEach(() => {
    ordersStore.set(seedOrders);
    vi.restoreAllMocks();
  });

  it("renders Admin Dashboard metrics from ordersStore and handles empty order state", () => {
    const DashboardComponent = AdminDashboardRoute.options.component;
    expect(DashboardComponent).toBeDefined();
    if (!DashboardComponent) return;

    const { rerender } = render(<DashboardComponent />);
    expect(
      screen.getByText(/showing metrics derived from in-session sample orders/i),
    ).toBeInTheDocument();
    expect(screen.getByText(`${seedOrders.length} active sample orders`)).toBeInTheDocument();

    ordersStore.set([]);
    rerender(<DashboardComponent />);
    expect(screen.getByText(/no order data available yet/i)).toBeInTheDocument();
    expect(screen.getByText(/no ordered items recorded yet/i)).toBeInTheDocument();
  });

  it("paginates Admin Orders and resets page to 1 when search or filter changes", async () => {
    const OrdersComponent = AdminOrdersRoute.options.component;
    expect(OrdersComponent).toBeDefined();
    if (!OrdersComponent) return;

    render(<OrdersComponent />);

    const pageSizeSelect = screen.getByLabelText(/rows per page for orders/i);
    fireEvent.change(pageSizeSelect, { target: { value: "5" } });
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^next$/i }));
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/search order id or customer/i), {
      target: { value: "HOM-4099" },
    });
    await waitFor(() => {
      expect(screen.getByText("Page 1 of 1")).toBeInTheDocument();
    });
    expect(screen.getByText("#HOM-4099")).toBeInTheDocument();
  });

  it("updates Admin Analytics based on date range and shows empty state when no orders match", () => {
    const AnalyticsComponent = AdminAnalyticsRoute.options.component;
    expect(AnalyticsComponent).toBeDefined();
    if (!AnalyticsComponent) return;

    render(<AnalyticsComponent />);
    expect(screen.getByRole("heading", { name: /category performance/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /best-selling products/i })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /export csv \(backend unavailable\)/i }),
    ).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/^from$/i), { target: { value: "2026-12-10" } });
    fireEvent.change(screen.getByLabelText(/^to$/i), { target: { value: "2026-12-20" } });
    fireEvent.click(screen.getByRole("button", { name: /apply date range/i }));

    expect(screen.getByText(/no orders in selected date range/i)).toBeInTheDocument();
  });

  it("filters Admin Notifications, toggles read state, and displays caught-up empty state", () => {
    const NotificationsComponent = AdminNotificationsRoute.options.component;
    expect(NotificationsComponent).toBeDefined();
    if (!NotificationsComponent) return;

    render(<NotificationsComponent />);
    expect(screen.getByText("3 unread")).toBeInTheDocument();

    const filterSelect = screen.getByLabelText(/notification filter/i);
    fireEvent.change(filterSelect, { target: { value: "System" } });
    expect(screen.getByText(/payment failed alert/i)).toBeInTheDocument();

    fireEvent.change(filterSelect, { target: { value: "Unread" } });
    fireEvent.click(screen.getByRole("button", { name: /mark all read/i }));
    expect(screen.getByText("0 unread")).toBeInTheDocument();
    expect(screen.getByText(/you're all caught up/i)).toBeInTheDocument();
  });
});
