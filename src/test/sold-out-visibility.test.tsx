import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ProductCard } from "@/components/storefront/ProductCard";
import { isEligiblePublicProduct } from "@/lib/category-showcase";
import { cartActions, cartStore, revalidateCart } from "@/stores/cart-store";
import { menuActions } from "@/stores/menu-store";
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

const CATEGORY: Category = {
  _id: "cat_1",
  id: "burgers",
  slug: "burgers",
  name: "Burgers",
  displayName: "Burgers",
  description: "Smash burgers",
  image: "",
  displayOrder: 1,
  itemCount: 1,
  active: true,
};

function makeProduct(available: boolean): Product {
  return {
    _id: "prod_1",
    id: "double-smash",
    slug: "double-smash",
    name: "Double Smash Melt",
    categoryId: "burgers",
    categoryObjectId: "cat_1",
    categoryName: "Burgers",
    description: "Two seared patties with aged cheddar.",
    longDescription: "Two seared patties with aged cheddar.",
    price: 249,
    rawPrice: 249,
    priceApproved: true,
    veg: false,
    image: "https://res.cloudinary.com/demo/image/upload/v1/smash.webp",
    gallery: [],
    defaultNote: "",
    prepMinutes: 20,
    available,
    featured: true,
    displayOrder: 1,
    pairsWith: [],
    addOns: [],
    addOnGroups: [],
  };
}

afterEach(() => {
  cartActions.clear();
  menuActions.reset();
});

describe("Sold Out product visibility & cart protection", () => {
  it("keeps priced sold-out products eligible for public menu display", () => {
    expect(isEligiblePublicProduct(makeProduct(false))).toBe(true);
    expect(isEligiblePublicProduct(makeProduct(true))).toBe(true);
    expect(isEligiblePublicProduct({ ...makeProduct(false), priceApproved: false })).toBe(false);
  });

  it("renders sold-out product card with image, name, description, price, SOLD OUT badge, and disabled Sold Out button", () => {
    const soldOut = makeProduct(false);
    menuActions.setCatalog({ categories: [CATEGORY], products: [soldOut] });

    render(<ProductCard product={soldOut} categories={[CATEGORY]} />);

    expect(screen.getByText("Double Smash Melt")).toBeTruthy();
    expect(screen.getByText("Two seared patties with aged cheddar.")).toBeTruthy();
    expect(screen.getByText("₹249")).toBeTruthy();
    expect(screen.getByAltText("Double Smash Melt")).toBeTruthy();
    expect(screen.getByText("SOLD OUT")).toBeTruthy();

    const btn = screen.getByRole("button", { name: /Sold Out/i });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(btn);
    expect(cartStore.get()).toHaveLength(0);
  });

  it("restores Add to Cart functionality when product is marked available again", () => {
    const availableProduct = makeProduct(true);
    menuActions.setCatalog({ categories: [CATEGORY], products: [availableProduct] });

    render(<ProductCard product={availableProduct} categories={[CATEGORY]} />);

    expect(screen.queryByText("SOLD OUT")).toBeNull();
    const btn = screen.getByRole("button", { name: /Add to Cart/i });
    expect((btn as HTMLButtonElement).disabled).toBe(false);
  });

  it("flags an existing cart item as unavailable when the product becomes sold out", () => {
    const availableProduct = makeProduct(true);
    const catalog = { categories: [CATEGORY], products: [availableProduct] };
    menuActions.setCatalog(catalog);

    const added = cartActions.add("double-smash", [], 1, catalog);
    expect(added.ok).toBe(true);

    const soldOutCatalog = { categories: [CATEGORY], products: [makeProduct(false)] };
    const validation = revalidateCart(cartStore.get(), soldOutCatalog);
    expect(validation.unavailableLines).toHaveLength(1);
    expect(validation.unavailableLines[0]?.product.id).toBe("double-smash");
  });
});
