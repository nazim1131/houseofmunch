import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BestSellersSection } from "@/components/storefront/BestSellersSection";
import { resolveBestSellerImageCandidates, selectBestSellerProducts } from "@/lib/best-sellers";
import { cartActions, cartStore } from "@/stores/cart-store";
import { favoritesStore } from "@/stores/favorites-store";
import type { Category, Product } from "@/types";

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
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
        for (const [key, value] of Object.entries(params)) {
          href = href.replace(`$${key}`, value);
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

function makeCategory(overrides: Partial<Category> = {}): Category {
  return {
    id: "bread",
    _id: "cat_bread",
    slug: "bread",
    name: "Bread",
    displayName: "Bread",
    image: "",
    active: true,
    itemCount: 4,
    ...overrides,
  };
}

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: "paneer-kulcha",
    _id: "prod_1",
    slug: "paneer-kulcha",
    name: "Amritsari Kulcha",
    categoryId: "bread",
    categoryObjectId: "cat_bread",
    description: "Tandoor-baked stuffed kulcha with cultured butter and curd.",
    longDescription: "Tandoor-baked stuffed kulcha with cultured butter and curd.",
    price: 129,
    rawPrice: 129,
    priceApproved: true,
    discountedPrice: null,
    veg: true,
    image: "https://res.cloudinary.com/hom/image/upload/v1/kulcha-primary.webp",
    gallery: ["https://res.cloudinary.com/hom/image/upload/v1/kulcha-gallery.webp"],
    mediaAssets: [
      {
        publicId: "hom/kulcha-primary",
        url: "https://res.cloudinary.com/hom/image/upload/v1/kulcha-primary.webp",
        secureUrl: "https://res.cloudinary.com/hom/image/upload/v1/kulcha-primary.webp",
        isPrimary: true,
      },
    ],
    addOns: [],
    addOnGroups: [],
    defaultNote: "Single serving",
    prepMinutes: 15,
    available: true,
    featured: true,
    displayOrder: 1,
    pairsWith: [],
    ...overrides,
  };
}

describe("Our Kitchen Best Sellers section & selection logic", () => {
  afterEach(() => {
    favoritesStore.set([]);
    cartStore.set([]);
    vi.restoreAllMocks();
  });

  it("selects only eligible public featured dishes up to 3 and ignores unavailable, unapproved, or inactive items", () => {
    const categories = [
      makeCategory({ id: "bread", _id: "cat_bread", slug: "bread", active: true }),
      makeCategory({ id: "hidden", _id: "cat_hidden", slug: "hidden", active: false }),
    ];

    const products: Product[] = [
      makeProduct({
        id: "unapproved-featured",
        name: "Draft Dish",
        featured: true,
        priceApproved: false,
        rawPrice: null,
        price: 0,
        displayOrder: 1,
      }),
      makeProduct({
        id: "unavailable-featured",
        name: "Sold Out Featured",
        featured: true,
        available: false,
        displayOrder: 1,
      }),
      makeProduct({
        id: "inactive-cat-featured",
        name: "Hidden Category Dish",
        categoryId: "hidden",
        categoryObjectId: "cat_hidden",
        featured: true,
        displayOrder: 1,
      }),
      makeProduct({
        id: "featured-two",
        _id: "p2",
        slug: "featured-two",
        name: "Crispy Peri Fries",
        featured: true,
        displayOrder: 2,
      }),
      makeProduct({
        id: "featured-one",
        _id: "p1",
        slug: "featured-one",
        name: "Smoky Paneer Roll",
        featured: true,
        displayOrder: 1,
      }),
      makeProduct({
        id: "regular-item",
        _id: "p3",
        slug: "regular-item",
        name: "Unfeatured Dish",
        featured: false,
        displayOrder: 0,
      }),
      makeProduct({
        id: "featured-three",
        _id: "p4",
        slug: "featured-three",
        name: "Masala Corn",
        featured: true,
        displayOrder: 3,
      }),
      makeProduct({
        id: "featured-four",
        _id: "p5",
        slug: "featured-four",
        name: "Fourth Featured",
        featured: true,
        displayOrder: 4,
      }),
    ];

    const selected = selectBestSellerProducts(products, categories, 3);
    expect(selected.map((p) => p.id)).toEqual(["featured-one", "featured-two", "featured-three"]);

    // When no item is featured, falls back strictly to eligible items up to 3.
    const unfeaturedOnly = [makeProduct({ id: "eligible-a", featured: false })];
    expect(selectBestSellerProducts(unfeaturedOnly, categories, 3).map((p) => p.id)).toEqual([
      "eligible-a",
    ]);
  });

  it("prioritizes product.image then product.gallery and never injects category or unrelated assets", () => {
    const withPrimary = makeProduct({
      image: "https://res.cloudinary.com/hom/image/upload/v1/primary.webp",
      gallery: ["https://res.cloudinary.com/hom/image/upload/v1/gallery-1.webp"],
    });
    expect(resolveBestSellerImageCandidates(withPrimary)[0]).toBe(
      "https://res.cloudinary.com/hom/image/upload/v1/primary.webp",
    );

    const galleryOnly = makeProduct({
      image: "",
      mediaAssets: [],
      gallery: ["https://res.cloudinary.com/hom/image/upload/v1/gallery-1.webp"],
    });
    expect(resolveBestSellerImageCandidates(galleryOnly)).toEqual([
      "https://res.cloudinary.com/hom/image/upload/v1/gallery-1.webp",
    ]);

    const noImages = makeProduct({
      image: "",
      gallery: [],
      mediaAssets: [],
    });
    expect(resolveBestSellerImageCandidates(noImages)).toEqual([]);
  });

  it("renders Reference UI header, product cards with real images/placeholders, veg flags, favourites, quantity controls, and Add to Cart", async () => {
    const addSpy = vi.spyOn(cartActions, "addViaApi").mockResolvedValue({ ok: true });
    const categories = [makeCategory()];
    const products: Product[] = [
      makeProduct({
        id: "dish-1",
        _id: "d1",
        name: "Paneer Tikka Sandwich",
        description: "Grilled sourdough stuffed with spiced paneer.",
        price: 179,
        rawPrice: 179,
        veg: true,
        featured: true,
        displayOrder: 1,
        image: "https://res.cloudinary.com/hom/image/upload/v1/sandwich-primary.webp",
        gallery: [],
      }),
      makeProduct({
        id: "dish-2",
        _id: "d2",
        name: "Loaded Peri Crunch",
        description: "Crisp patty burger layered with melted cheese.",
        price: 219,
        rawPrice: 219,
        veg: false,
        featured: true,
        displayOrder: 2,
        image: "",
        gallery: ["https://res.cloudinary.com/hom/image/upload/v1/burger-gallery.webp"],
        mediaAssets: [],
      }),
      makeProduct({
        id: "dish-3",
        _id: "d3",
        name: "Classic Masala Bowl",
        description: "Fresh chef special bowl made to order.",
        price: 149,
        rawPrice: 149,
        veg: false,
        featured: true,
        displayOrder: 3,
        image: "",
        gallery: [],
        mediaAssets: [],
      }),
    ];

    render(
      <BestSellersSection
        products={products}
        categories={categories}
        title="Kitchen Best Sellers"
        subtitle="Most-ordered dishes from our cloud kitchen this week."
        loading={false}
        error={null}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByText("Kitchen Best Sellers")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Our Kitchen Best Sellers/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Order Best Sellers/i })).toHaveAttribute(
      "href",
      "/menu",
    );

    expect(screen.getByText("#1 Best Seller")).toBeInTheDocument();
    expect(screen.getByText("#2 Best Seller")).toBeInTheDocument();
    expect(screen.getByText("#3 Best Seller")).toBeInTheDocument();

    const firstImg = screen.getByRole("img", { name: "Paneer Tikka Sandwich" });
    expect(firstImg).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/hom/image/upload/v1/sandwich-primary.webp",
    );
    expect(firstImg.className).toContain("object-contain");

    const secondImg = screen.getByRole("img", { name: "Loaded Peri Crunch" });
    expect(secondImg).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/hom/image/upload/v1/burger-gallery.webp",
    );

    // Dish 3 with no image uses branded placeholder rather than broken img or unrelated dish photo
    expect(screen.getByText("Dish Photo Soon")).toBeInTheDocument();

    expect(screen.getByRole("img", { name: "Vegetarian" })).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: "Non-Vegetarian" })).toHaveLength(2);
    expect(screen.getByText("₹179")).toBeInTheDocument();
    expect(screen.getByText("₹219")).toBeInTheDocument();
    expect(screen.getByText("₹149")).toBeInTheDocument();

    // Favourite toggle updates state cleanly
    const favButton = screen.getByRole("button", {
      name: "Save Paneer Tikka Sandwich to favorites",
    });
    expect(favButton).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(favButton);
    expect(favButton).toHaveAttribute("aria-pressed", "true");
    expect(favoritesStore.get()).toContain("dish-1");

    // Quantity increment + Add to Cart triggers cartActions.addViaApi with chosen quantity
    const incBtn = screen.getByRole("button", {
      name: "Increase quantity for Paneer Tikka Sandwich",
    });
    fireEvent.click(incBtn);
    fireEvent.click(incBtn);
    expect(screen.getByLabelText("Selected quantity for Paneer Tikka Sandwich")).toHaveTextContent(
      "3",
    );

    const addButtons = screen.getAllByRole("button", { name: /Add to Cart/i });
    fireEvent.click(addButtons[0]!);

    await waitFor(() => {
      expect(addSpy).toHaveBeenCalledWith(
        "dish-1",
        [],
        3,
        expect.objectContaining({ products: expect.any(Array) }),
      );
    });
  });

  it("supports loading, error + retry, and empty states cleanly", () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <BestSellersSection
        products={[]}
        categories={[]}
        title="Kitchen Best Sellers"
        subtitle="Most-ordered dishes from our cloud kitchen this week."
        loading={true}
        error={null}
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole("status", { name: /Loading best sellers/i })).toBeInTheDocument();

    rerender(
      <BestSellersSection
        products={[]}
        categories={[]}
        title="Kitchen Best Sellers"
        subtitle="Most-ordered dishes from our cloud kitchen this week."
        loading={false}
        error="Gateway timeout"
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Gateway timeout");
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <BestSellersSection
        products={[]}
        categories={[]}
        title="Kitchen Best Sellers"
        subtitle="Most-ordered dishes from our cloud kitchen this week."
        loading={false}
        error={null}
        onRetry={onRetry}
      />,
    );
    expect(screen.getByText(/No best sellers available right now/i)).toBeInTheDocument();
  });
});
