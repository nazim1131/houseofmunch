import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route as MenuRoute } from "@/routes/menu";
import { authService } from "@/services/auth-service";
import { cartActions, cartStore } from "@/stores/cart-store";
import { favoritesStore } from "@/stores/favorites-store";
import { menuActions } from "@/stores/menu-store";
import type { BackendCategoryView, BackendProductView } from "@/services/backend-mappers";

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
          href = href.replace(`$${k}`, v);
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

const BACKEND_CATEGORIES: BackendCategoryView[] = [
  {
    _id: "cat_bread",
    id: "bread",
    slug: "bread",
    name: "Bread",
    displayName: "Bread",
    displayOrder: 1,
    active: true,
    menuSectionVisible: true,
  },
  {
    _id: "cat_pizza",
    id: "pizza",
    slug: "pizza",
    name: "Pizza",
    displayName: "Pizza",
    displayOrder: 2,
    active: true,
    menuSectionVisible: true,
  },
  {
    _id: "cat_burger",
    id: "burger-and-sandwich",
    slug: "burger-and-sandwich",
    name: "Burger & Sandwich",
    displayName: "Burger & Sandwich",
    displayOrder: 3,
    active: true,
    menuSectionVisible: true,
  },
  {
    _id: "cat_egg",
    id: "boiled-egg",
    slug: "boiled-egg",
    name: "Boiled Egg",
    displayName: "Boiled Egg",
    displayOrder: 4,
    active: true,
    menuSectionVisible: true,
  },
];

const CLOUDINARY_PARATHA_URL =
  "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_1200,c_limit/aloo-paratha.jpg";

const BACKEND_PRODUCTS: BackendProductView[] = [
  {
    _id: "prod_paratha",
    id: "aloo-paratha",
    slug: "aloo-paratha",
    name: "Aloo Paratha (1 paratha)",
    categoryId: "bread",
    categoryObjectId: "cat_bread",
    categoryName: "Bread",
    description:
      "Fresh aloo paratha stuffed with spiced mashed potatoes and cooked to golden perfection.",
    longDescription: "Fresh aloo paratha stuffed with spiced mashed potatoes.",
    price: 89,
    priceApproved: true,
    discountedPrice: null,
    veg: true,
    image: CLOUDINARY_PARATHA_URL,
    gallery: [],
    mediaAssets: [
      {
        publicId: "house-of-munch/products/aloo-paratha/primary",
        url: CLOUDINARY_PARATHA_URL,
        secureUrl: CLOUDINARY_PARATHA_URL,
        isPrimary: true,
      },
    ],
    defaultNote: "Served with curd",
    prepMinutes: 12,
    available: true,
    featured: false,
    displayOrder: 1,
    pairsWith: [],
    addOnGroups: [],
    addOns: [],
  },
  {
    _id: "prod_tikki",
    id: "aloo-tikki-burger",
    slug: "aloo-tikki-burger",
    name: "Aloo Tikki Burger",
    categoryId: "burger-and-sandwich",
    categoryObjectId: "cat_burger",
    categoryName: "Burger & Sandwich",
    description: "Crispy aloo tikki topped with fresh veggies and flavourful sauces.",
    longDescription: "Crispy aloo tikki burger.",
    price: 109,
    priceApproved: true,
    discountedPrice: null,
    veg: true,
    image: "",
    gallery: [],
    mediaAssets: [],
    defaultNote: "Single burger",
    prepMinutes: 15,
    available: true,
    featured: false,
    displayOrder: 2,
    pairsWith: [],
    addOnGroups: [],
    addOns: [],
  },
  {
    _id: "prod_egg",
    id: "boiled-egg-2",
    slug: "boiled-egg-2",
    name: "Boiled Egg (2 Egg)",
    categoryId: "boiled-egg",
    categoryObjectId: "cat_egg",
    categoryName: "Boiled Egg",
    description: "Two perfectly boiled eggs topped with freshly chopped onion and Indian spices.",
    longDescription: "Two boiled eggs with spices.",
    price: 79,
    priceApproved: true,
    discountedPrice: null,
    veg: false,
    image: "",
    gallery: [],
    mediaAssets: [],
    defaultNote: "2 eggs",
    prepMinutes: 8,
    available: true,
    featured: false,
    displayOrder: 3,
    pairsWith: [],
    addOnGroups: [],
    addOns: [],
  },
  {
    _id: "prod_unapproved",
    id: "hidden-draft",
    slug: "hidden-draft",
    name: "Unapproved Secret Dish",
    categoryId: "pizza",
    categoryObjectId: "cat_pizza",
    categoryName: "Pizza",
    description: "Should never render publicly.",
    longDescription: "Draft dish.",
    price: null,
    priceApproved: false,
    discountedPrice: null,
    veg: true,
    image: "",
    gallery: [],
    mediaAssets: [],
    defaultNote: "",
    prepMinutes: 20,
    available: false,
    featured: false,
    displayOrder: 4,
    pairsWith: [],
    addOnGroups: [],
    addOns: [],
  },
];

describe("Menu Page Categories & Product Listing Redesign", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    menuActions.reset();
    cartActions.clear();
    favoritesStore.set([]);
    authService.clearLocalSession();
  });

  it("renders real backend categories, Cloudinary images, Image Coming Soon fallback, search + Veg Only + category filters, wishlist, quantity, and cart API", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");
    vi.spyOn(authService, "getAuthState").mockReturnValue({
      status: "authenticated",
      session: {
        id: "cust_1",
        name: "Priya Nair",
        email: "priya@example.com",
        role: "customer",
        roleLabel: "Customer",
      },
    });

    const cartPostBodies: Array<{ productId: string; quantity: number; addOnIds: string[] }> = [];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("/settings/availability")) {
        return new Response(
          JSON.stringify({
            storeOpen: true,
            manualStoreOpen: true,
            overrideMode: "AUTO",
            timezone: "Asia/Kolkata",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/menu/categories")) {
        return new Response(JSON.stringify(BACKEND_CATEGORIES), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/menu/products")) {
        const parsed = new URL(url);
        const catParam = parsed.searchParams.get("category");
        const searchParam = parsed.searchParams.get("search")?.toLowerCase() ?? "";
        const vegParam = parsed.searchParams.get("veg") === "true";

        const items = BACKEND_PRODUCTS.filter((p) => {
          if (!p.available || !p.priceApproved || !p.price || p.price <= 0) return false;
          if (catParam && p.categoryId !== catParam) return false;
          if (vegParam && !p.veg) return false;
          if (searchParam && !`${p.name} ${p.description}`.toLowerCase().includes(searchParam)) {
            return false;
          }
          return true;
        });

        return new Response(
          JSON.stringify({ items, total: items.length, page: 1, limit: 100, totalPages: 1 }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/cart/items") && init?.method === "POST") {
        const body = JSON.parse(String(init.body ?? "{}")) as {
          productId: string;
          quantity: number;
          addOnIds: string[];
        };
        cartPostBodies.push(body);
        return new Response(
          JSON.stringify({
            customerId: "cust_1",
            items: [
              {
                lineId: "prod_paratha:",
                productId: "prod_paratha",
                productSlug: "aloo-paratha",
                name: "Aloo Paratha (1 paratha)",
                image: CLOUDINARY_PARATHA_URL,
                veg: true,
                quantity: body.quantity,
                unitPrice: 89,
                lineTotal: 89 * body.quantity,
                note: "Served with curd",
                addOnIds: [],
                addOns: [],
                orderable: true,
              },
            ],
            itemCount: body.quantity,
            allOrderable: true,
            quote: {
              subtotalPaise: 8900 * body.quantity,
              taxTotalPaise: 0,
              totalPaise: 8900 * body.quantity,
              subtotal: 89 * body.quantity,
              taxTotal: 0,
              total: 89 * body.quantity,
              taxLines: [],
              taxRatePercent: 0,
              taxConfigured: true,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    vi.stubGlobal("fetch", fetchMock);

    const MenuComponent = MenuRoute.options.component!;
    render(<MenuComponent />);

    // Wait for products & categories to load from backend API
    expect(await screen.findByText("Aloo Paratha (1 paratha)")).toBeInTheDocument();
    expect(screen.getByText("Aloo Tikki Burger")).toBeInTheDocument();
    expect(screen.getByText("Boiled Egg (2 Egg)")).toBeInTheDocument();
    expect(screen.queryByText("Unapproved Secret Dish")).toBeNull();

    // Only real API categories appear (plus All Items) — unconfigured categories like Maggie are NOT invented
    expect(screen.getByRole("button", { name: /^All Items$/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: /^Bread$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Pizza$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Burger & Sandwich$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Boiled Egg$/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Maggie$/i })).toBeNull();

    // Horizontal scroller, single-row desktop layout, placeholder, and decorative chef-hat divider
    const tabsEl = document.getElementById("category-tabs");
    expect(tabsEl).not.toBeNull();
    expect(tabsEl?.className).toContain("overflow-x-auto");
    expect(screen.getByPlaceholderText("Search dishes...")).toBeInTheDocument();
    const divider = screen.getByTestId("menu-category-divider");
    expect(divider).toHaveAttribute("aria-hidden", "true");
    expect(divider.querySelector("svg")).not.toBeNull();

    // Cloudinary primary image is displayed verbatim; imageless products show Image Coming Soon fallback
    const parathaImg = screen.getByRole("img", { name: "Aloo Paratha (1 paratha)" });
    expect(parathaImg).toHaveAttribute("src", CLOUDINARY_PARATHA_URL);
    expect(screen.getAllByText("Image Coming Soon")).toHaveLength(2);

    // Wishlist heart button works cleanly
    const favBtn = screen.getByRole("button", {
      name: /Save Aloo Paratha \(1 paratha\) to favorites/i,
    });
    await act(async () => {
      fireEvent.click(favBtn);
    });
    await waitFor(() => {
      expect(favoritesStore.get()).toContain("aloo-paratha");
      expect(
        screen.getByRole("button", {
          name: /Remove Aloo Paratha \(1 paratha\) from favorites/i,
        }),
      ).toHaveAttribute("aria-pressed", "true");
    });

    // Quantity selector + Add to Cart uses real backend /cart/items and updates cartStore
    const incBtn = screen.getByRole("button", {
      name: /Increase quantity for Aloo Paratha \(1 paratha\)/i,
    });
    fireEvent.click(incBtn);
    expect(
      screen.getByLabelText(/Selected quantity for Aloo Paratha \(1 paratha\)/i),
    ).toHaveTextContent("2");

    const addButtons = screen.getAllByRole("button", { name: /Add to Cart/i });
    await act(async () => {
      fireEvent.click(addButtons[0]!);
    });

    await waitFor(() => {
      expect(cartPostBodies).toHaveLength(1);
    });
    expect(cartPostBodies[0]).toEqual({
      productId: "prod_paratha",
      addOnIds: [],
      quantity: 2,
    });
    expect(cartStore.get()[0]?.quantity).toBe(2);

    // Veg Only excludes non-vegetarian Boiled Egg
    fireEvent.click(screen.getByLabelText(/Veg Only/i));
    await waitFor(() => {
      expect(screen.queryByText("Boiled Egg (2 Egg)")).toBeNull();
    });
    expect(screen.getByText("Aloo Paratha (1 paratha)")).toBeInTheDocument();
    expect(screen.getByText("Aloo Tikki Burger")).toBeInTheDocument();

    // Category filter + Veg Only together
    fireEvent.click(screen.getByRole("button", { name: /^Burger & Sandwich$/i }));
    await waitFor(() => {
      expect(screen.queryByText("Aloo Paratha (1 paratha)")).toBeNull();
    });
    expect(screen.getByText("Aloo Tikki Burger")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Burger & Sandwich$/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Search + Category + Veg Only together -> empty state + Clear filters
    fireEvent.change(screen.getByLabelText("Search dishes"), { target: { value: "nonexistent" } });
    await waitFor(() => {
      expect(screen.getByText("No dishes found")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Clear filters/i }));
    await waitFor(() => {
      expect(screen.getByText("Aloo Paratha (1 paratha)")).toBeInTheDocument();
      expect(screen.getByText("Boiled Egg (2 Egg)")).toBeInTheDocument();
    });
  });
});
