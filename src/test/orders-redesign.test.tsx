import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { apiClient } from "@/services/api";
import { mapBackendOrder, type BackendOrderView } from "@/services/backend-mappers";
import { menuService } from "@/services/menu-service";
import { realtimeService } from "@/services/realtime-service";
import { storefrontOrdersService } from "@/services/storefront-orders-service";
import { menuActions } from "@/stores/menu-store";
import { Route as OrdersRoute } from "@/routes/orders.index";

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
      params,
      ...rest
    }: {
      children: React.ReactNode;
      to: string;
      params?: Record<string, string>;
      [key: string]: unknown;
    }) => {
      let href = to;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          href = href.replace(`$${k}`, encodeURIComponent(v));
        }
      }
      return (
        <a href={href} {...rest}>
          {children}
        </a>
      );
    },
  };
});

function buildOrderView(overrides: Partial<BackendOrderView> = {}): BackendOrderView {
  return {
    _id: "ord_1",
    id: "HOM-342060A6F5",
    orderNumber: "HOM-342060A6F5",
    customerId: "cust_1",
    customer: { name: "Naheed", phone: "+919876543210" },
    delivery: { address: "262 Buxi Bazaar, Prayagraj", landmark: "Near Qadri Chemist" },
    items: [
      {
        productId: "p1",
        name: "Chicken Egg Roll",
        quantity: 2,
        unitPrice: 179,
        lineTotal: 358,
      },
    ],
    subtotal: 358,
    taxTotal: 17.9,
    total: 375.9,
    status: "COMPLETED",
    paymentStatus: "PAID",
    canCancel: false,
    createdAt: "2026-12-17T01:02:00.000Z",
    ...overrides,
  };
}

describe("My Orders reference redesign", () => {
  beforeEach(() => {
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
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    storefrontOrdersService.clearSessionOrders();
    menuActions.setCatalog({ categories: [], products: [] });
  });

  it("renders reference header, centered heading, 3 functional filter tabs, Cloudinary thumbnails, Current Order & Previous Orders cards, and live status transitions", async () => {
    menuActions.setCatalog({
      categories: [],
      products: [
        {
          id: "p_live",
          name: "Peri Peri Chicken Fries",
          categoryId: "snacks",
          description: "Crispy spiced fries",
          longDescription: "Crispy spiced fries",
          price: 249,
          veg: false,
          image: "https://res.cloudinary.com/hom/image/upload/peri-fries.jpg",
          gallery: [],
          addOns: [],
          defaultNote: "Regular",
          prepMinutes: 15,
          available: true,
          pairsWith: [],
        },
        {
          id: "p1",
          name: "Chicken Egg Roll",
          categoryId: "rolls",
          description: "Fresh egg roll",
          longDescription: "Fresh egg roll",
          price: 179,
          veg: false,
          image: "https://res.cloudinary.com/hom/image/upload/chicken-roll.jpg",
          gallery: [],
          addOns: [],
          defaultNote: "Regular",
          prepMinutes: 15,
          available: true,
          pairsWith: [],
        },
      ],
    });

    const activeOrder = buildOrderView({
      _id: "ord_active",
      id: "HOM-990100ABCD",
      orderNumber: "HOM-990100ABCD",
      status: "PREPARING",
      items: [
        {
          productId: "p_live",
          name: "Peri Peri Chicken Fries",
          quantity: 1,
          unitPrice: 249,
          lineTotal: 249,
        },
      ],
      subtotal: 249,
      taxTotal: 12.45,
      total: 261.45,
      createdAt: "2026-12-21T07:10:00.000Z",
    });

    const rejectedOrder = buildOrderView({
      _id: "ord_rej",
      id: "HOM-342060A6F5",
      orderNumber: "HOM-342060A6F5",
      status: "REJECTED",
      createdAt: "2026-12-17T01:02:00.000Z",
    });

    const completedLongOrder = buildOrderView({
      _id: "ord_comp",
      id: "HOM-7364843E5F",
      orderNumber: "HOM-7364843E5F",
      status: "COMPLETED",
      items: [
        {
          productId: "p2",
          name: "Chicken Tikki Burger Meal with Salted Fries",
          quantity: 1,
          lineTotal: 259,
        },
        { productId: "p3", name: "Cheese Loaded Fries", quantity: 1, lineTotal: 179 },
        { productId: "p4", name: "Cheese and Corn Roll", quantity: 1, lineTotal: 189 },
        { productId: "p5", name: "Farmhouse Pizza", quantity: 1, lineTotal: 219 },
        { productId: "p6", name: "Oreo Shake", quantity: 1, lineTotal: 114.75 },
      ],
      total: 960.75,
      createdAt: "2026-12-17T00:58:00.000Z",
    });

    const cancelledOrder = buildOrderView({
      _id: "ord_canc",
      id: "HOM-4794376614",
      orderNumber: "HOM-4794376614",
      status: "CANCELLED",
      createdAt: "2026-12-16T18:15:00.000Z",
    });

    vi.spyOn(apiClient, "get").mockResolvedValue({
      items: [activeOrder, rejectedOrder, completedLongOrder, cancelledOrder],
      total: 4,
      page: 1,
      limit: 50,
      totalPages: 1,
    });

    const OrdersPage = OrdersRoute.options.component!;
    render(<OrdersPage />);

    expect(screen.getByRole("status")).toHaveTextContent(/Loading your orders/i);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // Dedicated header & centered heading/subtitle
    expect(screen.getByText("House of Munch")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /My Account/i })).toHaveAttribute("href", "/account");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("My Orders");
    expect(
      screen.getByText("Track, manage, and view all your orders in one place."),
    ).toBeInTheDocument();

    // Filter tabs render and All Orders is selected by default
    const allTab = screen.getByRole("tab", { name: "All Orders" });
    const currentTab = screen.getByRole("tab", { name: "Current Orders" });
    const pastTab = screen.getByRole("tab", { name: "Past Orders" });
    expect(allTab).toHaveAttribute("aria-selected", "true");
    expect(allTab).toHaveClass("bg-[#be1512]");

    // Current Order pale-yellow container + light-pink active card + Cloudinary thumbnail + View Details
    const currentSection = screen.getByRole("region", { name: "Current Order" });
    expect(currentSection).toHaveClass("bg-[#faeecf]");
    const currentCard = within(currentSection).getByTestId("current-order-card-HOM-990100ABCD");
    expect(currentCard).toHaveClass("bg-[#fdf3f3]");
    expect(within(currentCard).getByText("#HOM-990100ABCD")).toBeInTheDocument();
    expect(within(currentCard).getByText("1 × Peri Peri Chicken Fries")).toBeInTheDocument();
    expect(within(currentCard).getAllByText("Preparing").length).toBeGreaterThanOrEqual(1);
    expect(
      within(currentCard).getByRole("img", { name: "Peri Peri Chicken Fries" }),
    ).toHaveAttribute("src", "https://res.cloudinary.com/hom/image/upload/peri-fries.jpg");
    expect(within(currentCard).getByRole("link", { name: /View Details/i })).toHaveAttribute(
      "href",
      "/orders/HOM-990100ABCD",
    );
    expect(within(currentSection).queryByText("#HOM-342060A6F5")).toBeNull();

    // Previous Orders section + Cloudinary thumbnail + status badges + pale-yellow View Details button
    const prevSection = screen.getByRole("region", { name: "Previous Orders" });
    expect(within(prevSection).queryByText("#HOM-990100ABCD")).toBeNull();

    const rejectedCard = within(prevSection).getByTestId("previous-order-card-HOM-342060A6F5");
    expect(within(rejectedCard).getByRole("img", { name: "Chicken Egg Roll" })).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/hom/image/upload/chicken-roll.jpg",
    );
    expect(
      within(rejectedCard).getAllByText("Rejected")[0]?.closest("span.rounded-full"),
    ).toHaveClass("bg-[#be1512]");
    const rejBtn = within(rejectedCard).getByRole("link", { name: /View Details/i });
    expect(rejBtn).toHaveAttribute("href", "/orders/HOM-342060A6F5");
    expect(rejBtn).toHaveClass("bg-[#faecc3]");

    const completedCard = within(prevSection).getByTestId("previous-order-card-HOM-7364843E5F");
    expect(
      within(completedCard).getAllByText("Completed")[0]?.closest("span.rounded-full"),
    ).toHaveClass("bg-[#15803d]");
    expect(
      within(completedCard).getByText(
        "1 × Chicken Tikki Burger Meal with Salted Fries, 1 × Cheese Loaded Fries, 1 × Cheese and Corn Roll, 1 × Farmhouse Pizza, 1 × Oreo Shake",
      ),
    ).toBeInTheDocument();

    const cancelledCard = within(prevSection).getByTestId("previous-order-card-HOM-4794376614");
    expect(within(cancelledCard).getAllByText("Cancelled").length).toBeGreaterThanOrEqual(1);

    // Tab filtering: Current Orders hides Previous Orders
    fireEvent.click(currentTab);
    expect(currentTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("region", { name: "Current Order" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Previous Orders" })).toBeNull();

    // Tab filtering: Past Orders hides Current Order
    fireEvent.click(pastTab);
    expect(pastTab).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("region", { name: "Current Order" })).toBeNull();
    expect(screen.getByRole("region", { name: "Previous Orders" })).toBeInTheDocument();

    // Return to All Orders and verify live Socket.IO transition
    fireEvent.click(allTab);
    act(() => {
      socketCallbacks.onOrderEvent?.(
        "order:updated",
        mapBackendOrder({ ...activeOrder, status: "READY" }),
      );
    });
    expect(
      within(screen.getByRole("region", { name: "Current Order" }))
        .getAllByText("Ready for Pickup")[0]
        ?.closest("span.rounded-full"),
    ).toHaveClass("bg-[#15803d]");

    act(() => {
      socketCallbacks.onOrderEvent?.(
        "order:updated",
        mapBackendOrder({ ...activeOrder, status: "COMPLETED" }),
      );
    });
    expect(screen.getByTestId("current-order-empty")).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Previous Orders" })).getByTestId(
        "previous-order-card-HOM-990100ABCD",
      ),
    ).toBeInTheDocument();
  });

  it("supports empty state, API error recovery with Retry, and backend Load More pagination", async () => {
    const apiSpy = vi
      .spyOn(apiClient, "get")
      .mockRejectedValueOnce(new Error("Orders service temporarily unavailable"))
      .mockResolvedValueOnce({
        items: [],
        total: 0,
        page: 1,
        limit: 50,
        totalPages: 1,
      })
      .mockResolvedValueOnce({
        items: [buildOrderView({ _id: "p1_ord", id: "HOM-PAGE-1", orderNumber: "HOM-PAGE-1" })],
        total: 2,
        page: 1,
        limit: 1,
        totalPages: 2,
      })
      .mockResolvedValueOnce({
        items: [
          buildOrderView({
            _id: "p2_ord",
            id: "HOM-PAGE-2",
            orderNumber: "HOM-PAGE-2",
            createdAt: "2026-12-15T10:00:00.000Z",
          }),
        ],
        total: 2,
        page: 2,
        limit: 1,
        totalPages: 2,
      });

    const OrdersPage = OrdersRoute.options.component!;
    const firstView = render(<OrdersPage />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Orders service temporarily unavailable");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByRole("heading", { level: 2, name: "No Orders Yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explore Menu" })).toHaveAttribute("href", "/menu");
    firstView.unmount();

    storefrontOrdersService.clearSessionOrders();
    render(<OrdersPage />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText("#HOM-PAGE-1")).toBeInTheDocument();
    const loadMoreBtn = screen.getByRole("button", { name: "Load More Orders" });
    await act(async () => {
      fireEvent.click(loadMoreBtn);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(apiSpy).toHaveBeenLastCalledWith("/orders?page=2&limit=1");
    expect(screen.getByText("#HOM-PAGE-1")).toBeInTheDocument();
    expect(screen.getByText("#HOM-PAGE-2")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load More Orders" })).toBeNull();
  });
});
