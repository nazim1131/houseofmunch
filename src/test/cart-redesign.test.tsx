import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route as CartRoute } from "@/routes/cart";
import { authService } from "@/services/auth-service";
import { cartActions, cartSyncStore } from "@/stores/cart-store";
import { menuStore } from "@/stores/menu-store";
import type { Category, Product } from "@/types";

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

const SAMPLE_CATEGORIES: Category[] = [
  {
    id: "breads",
    name: "Bread",
    displayName: "Bread",
    slug: "bread",
    image: "",
    active: true,
    itemCount: 2,
  },
];

const SAMPLE_PRODUCTS: Product[] = [
  {
    id: "aloo-paratha",
    _id: "prod_aloo",
    slug: "aloo-paratha",
    name: "Aloo Paratha (1 paratha)",
    categoryId: "breads",
    description: "Stuffed paratha",
    longDescription: "Fresh aloo paratha",
    price: 89,
    rawPrice: 89,
    priceApproved: true,
    veg: true,
    image: "https://res.cloudinary.com/demo/image/upload/v1/aloo-paratha.jpg",
    gallery: ["https://res.cloudinary.com/demo/image/upload/v1/aloo-paratha.jpg"],
    addOns: [],
    defaultNote: "Regular Size",
    prepMinutes: 15,
    available: true,
    pairsWith: [],
  },
  {
    id: "masala-chai",
    _id: "prod_chai",
    slug: "masala-chai",
    name: "Masala Chai",
    categoryId: "breads",
    description: "Spiced tea",
    longDescription: "Hot spiced tea",
    price: 45,
    rawPrice: 45,
    priceApproved: true,
    veg: true,
    image: "https://res.cloudinary.com/demo/image/upload/v1/masala-chai.jpg",
    gallery: [],
    addOns: [],
    defaultNote: "250 ml Cup",
    prepMinutes: 5,
    available: true,
    pairsWith: [],
  },
];

describe("Cart Page Exact UI Redesign", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");
    menuStore.set({ categories: SAMPLE_CATEGORIES, products: SAMPLE_PRODUCTS });
    cartActions.clear();
    cartSyncStore.set({ loading: false, error: null });
  });

  afterEach(() => {
    cleanup();
    cartActions.clear();
    cartSyncStore.set({ loading: false, error: null });
    authService.clearLocalSession();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("renders Cloudinary items, updates qty/totals via backend cart API, toggles tax info, and removes items to show empty state", async () => {
    let items = [
      {
        lineId: "line-aloo",
        productId: "prod_aloo",
        productSlug: "aloo-paratha",
        name: "Aloo Paratha (1 paratha)",
        image: "https://res.cloudinary.com/demo/image/upload/v1/aloo-paratha.jpg",
        veg: true,
        quantity: 2,
        unitPrice: 89,
        lineTotal: 178,
        note: "Regular Size",
        addOnIds: [],
        addOns: [],
        orderable: true,
      },
      {
        lineId: "line-chai",
        productId: "prod_chai",
        productSlug: "masala-chai",
        name: "Masala Chai",
        image: "https://res.cloudinary.com/demo/image/upload/v1/masala-chai.jpg",
        veg: true,
        quantity: 1,
        unitPrice: 45,
        lineTotal: 45,
        note: "250 ml Cup",
        addOnIds: [],
        addOns: [],
        orderable: true,
      },
    ];

    const buildCartPayload = () => {
      const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
      const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
      // Use a non-5% rate (12%) to ensure UI displays authoritative backend rate rather than hardcoded 5%
      const taxAmount = Math.round(subtotal * 0.12 * 100) / 100;
      return {
        customerId: "cust-1",
        items,
        itemCount,
        allOrderable: true,
        quote: {
          currency: "INR",
          taxConfigured: true,
          itemsSubtotalPaise: subtotal * 100,
          addOnsSubtotalPaise: 0,
          subtotalPaise: subtotal * 100,
          deliveryFeePaise: 0,
          taxTotalPaise: Math.round(taxAmount * 100),
          totalPaise: Math.round((subtotal + taxAmount) * 100),
          itemsSubtotal: subtotal,
          addOnsSubtotal: 0,
          subtotal,
          deliveryFee: 0,
          taxTotal: taxAmount,
          total: Math.round((subtotal + taxAmount) * 100) / 100,
          taxLines: [
            {
              id: "gst",
              label: "Applicable Taxes (12%)",
              shortLabel: "Taxes (12%)",
              ratePercent: 12,
              amountPaise: Math.round(taxAmount * 100),
              amount: taxAmount,
            },
          ],
        },
      };
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.endsWith("/auth/me")) {
        return new Response(
          JSON.stringify({ id: "cust-1", name: "Naheed", role: "customer", emailVerified: true }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/cart") && method === "GET") {
        return new Response(JSON.stringify(buildCartPayload()), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/cart/items/line-aloo") && method === "PATCH") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { quantity: number };
        items = items.map((entry) =>
          entry.lineId === "line-aloo"
            ? { ...entry, quantity: body.quantity, lineTotal: body.quantity * entry.unitPrice }
            : entry,
        );
        return new Response(JSON.stringify(buildCartPayload()), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/cart/items/line-") && method === "DELETE") {
        const lineId = url.split("/cart/items/")[1];
        items = items.filter((entry) => entry.lineId !== lineId);
        return new Response(JSON.stringify(buildCartPayload()), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    await authService.probeSession();

    const CartPage = CartRoute.options.component!;
    render(<CartPage />);

    // Heading & items
    expect(screen.getByText("Your Cart")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Your Munch Bag/i })).toBeInTheDocument();
    expect(await screen.findByText("Aloo Paratha (1 paratha)")).toBeInTheDocument();
    expect(screen.getByText("Masala Chai")).toBeInTheDocument();

    // Cloudinary product images preserved
    expect(screen.getByRole("img", { name: "Aloo Paratha (1 paratha)" })).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/demo/image/upload/v1/aloo-paratha.jpg",
    );

    // Server tax rate (12%) & totals rendered dynamically
    expect(screen.getByText("Items Subtotal (3 items)")).toBeInTheDocument();
    expect(screen.getByText("Applicable Taxes (12%)")).toBeInTheDocument();
    expect(screen.getByText("₹223")).toBeInTheDocument();
    expect(screen.getByText("₹26.76")).toBeInTheDocument();
    expect(screen.getByText("₹249.76")).toBeInTheDocument();

    // Tax tooltip info button
    fireEvent.click(screen.getByRole("button", { name: "Tax information" }));
    expect(screen.getByText(/integer paise precision/i)).toBeInTheDocument();

    // Checkout and Continue Shopping navigation links
    expect(screen.getByRole("link", { name: /Proceed to Checkout/i })).toHaveAttribute(
      "href",
      "/checkout",
    );
    expect(screen.getByRole("link", { name: /Continue Shopping/i })).toHaveAttribute(
      "href",
      "/menu",
    );

    // Increment Aloo Paratha quantity -> recalculates subtotal, tax, and total
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Increase Aloo Paratha (1 paratha) quantity" }),
      );
    });
    await waitFor(() => {
      expect(screen.getByText("Items Subtotal (4 items)")).toBeInTheDocument();
    });
    expect(screen.getByText("₹267")).toBeInTheDocument();
    expect(screen.getByText("₹312")).toBeInTheDocument();

    // Decrement back
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Decrease Aloo Paratha (1 paratha) quantity" }),
      );
    });
    await waitFor(() => {
      expect(screen.getByText("Items Subtotal (3 items)")).toBeInTheDocument();
    });

    // Remove both items -> shows empty state without misleading Bag Summary
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Remove Aloo Paratha (1 paratha)" }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Remove Masala Chai" }));
    });

    expect(
      await screen.findByRole("heading", { name: "Your Munch Bag is Empty" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Explore Menu/i })).toHaveAttribute("href", "/menu");
    expect(screen.queryByRole("heading", { name: "Bag Summary" })).toBeNull();
  });

  it("blocks checkout honestly when backend reports missing tax configuration", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/me")) {
        return new Response(
          JSON.stringify({ id: "cust-1", name: "Naheed", role: "customer", emailVerified: true }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/cart")) {
        return new Response(
          JSON.stringify({
            customerId: "cust-1",
            items: [
              {
                lineId: "line-aloo",
                productId: "prod_aloo",
                productSlug: "aloo-paratha",
                name: "Aloo Paratha (1 paratha)",
                image: "https://res.cloudinary.com/demo/image/upload/v1/aloo-paratha.jpg",
                veg: true,
                quantity: 1,
                unitPrice: 89,
                lineTotal: 89,
                note: "Regular Size",
                addOnIds: [],
                addOns: [],
                orderable: true,
              },
            ],
            itemCount: 1,
            allOrderable: true,
            quote: {
              currency: "INR",
              taxConfigured: false,
              itemsSubtotalPaise: 8900,
              addOnsSubtotalPaise: 0,
              subtotalPaise: 8900,
              deliveryFeePaise: 0,
              taxTotalPaise: null,
              totalPaise: null,
              itemsSubtotal: 89,
              addOnsSubtotal: 0,
              subtotal: 89,
              deliveryFee: 0,
              taxTotal: null,
              total: null,
              taxLines: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    await authService.probeSession();

    const CartPage = CartRoute.options.component!;
    render(<CartPage />);

    expect(
      await screen.findByText(/Tax pricing configuration is currently missing on the server/i),
    ).toBeInTheDocument();
    const blockedBtn = screen.getByRole("button", { name: /Proceed to Checkout/i });
    expect(blockedBtn).toBeDisabled();
  });
});
