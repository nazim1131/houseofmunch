import { describe, expect, it, vi, afterEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ExploreMenuSection } from "@/components/storefront/ExploreMenuSection";
import {
  getCategoryCardTone,
  resolveCategoryItemCount,
  resolveCategoryShowcaseImage,
} from "@/lib/category-showcase";
import type { Category, Product } from "@/types";

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    Link: ({
      children,
      to,
      hash,
      ...rest
    }: {
      children: React.ReactNode;
      to: string;
      hash?: string;
      [key: string]: unknown;
    }) => (
      <a href={hash ? `${to}#${hash}` : to} {...rest}>
        {children}
      </a>
    ),
  };
});

function makeCategory(overrides: Partial<Category>): Category {
  return {
    id: "pizza",
    _id: "cat_pizza",
    slug: "pizza",
    name: "Pizza",
    displayName: "Pizza",
    image: "",
    active: true,
    itemCount: 4,
    ...overrides,
  };
}

function makeProduct(overrides: Partial<Product>): Product {
  return {
    id: "margherita",
    _id: "prod_1",
    slug: "margherita",
    name: "Margherita Pizza",
    categoryId: "pizza",
    categoryObjectId: "cat_pizza",
    description: "Classic cheese pizza",
    longDescription: "Classic cheese pizza",
    price: 249,
    rawPrice: 249,
    priceApproved: true,
    discountedPrice: null,
    veg: true,
    image: "",
    gallery: [],
    mediaAssets: [],
    addOns: [],
    addOnGroups: [],
    defaultNote: "Regular",
    prepMinutes: 15,
    available: true,
    featured: false,
    pairsWith: [],
    ...overrides,
  };
}

describe("Explore Our Menu showcase section & static category image mapping", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("maps all nine menu categories including Bread/Breads and Boiled Egg strictly to static /images/categories/*.png assets", () => {
    const categoriesToVerify: Array<{ cat: Category; expected: string }> = [
      {
        cat: makeCategory({
          id: "bread",
          _id: "cat_bread",
          slug: "bread",
          name: "Bread",
          displayName: "Bread",
          image: "https://res.cloudinary.com/hom/image/upload/v1/breads-cat.webp",
        }),
        expected: "/images/categories/breads-category.png",
      },
      {
        cat: makeCategory({
          id: "breads",
          _id: "cat_breads",
          slug: "breads",
          name: "Breads",
          displayName: "Breads",
        }),
        expected: "/images/categories/breads-category.png",
      },
      {
        cat: makeCategory({
          id: "pizza",
          slug: "pizza",
          name: "Pizza",
          image: "https://res.cloudinary.com/hom/image/upload/v1/admin-pizza.webp",
        }),
        expected: "/images/categories/pizza-category.png",
      },
      {
        cat: makeCategory({
          id: "burger-and-sandwich",
          slug: "burger-and-sandwich",
          name: "Burger and Sandwich",
        }),
        expected: "/images/categories/burger-and-sandwich-category.png",
      },
      {
        cat: makeCategory({ id: "snacks", slug: "snacks", name: "Snacks" }),
        expected: "/images/categories/snacks-category.png",
      },
      {
        cat: makeCategory({ id: "rolls", slug: "rolls", name: "Rolls" }),
        expected: "/images/categories/rolls-category.png",
      },
      {
        cat: makeCategory({
          id: "drinks-beverages",
          slug: "drinks-beverages",
          name: "Drinks (Beverages)",
        }),
        expected: "/images/categories/drinks-category.png",
      },
      {
        cat: makeCategory({ id: "meals", slug: "meals", name: "Meals" }),
        expected: "/images/categories/meals-category.png",
      },
      {
        cat: makeCategory({ id: "maggie", slug: "maggie", name: "Maggie" }),
        expected: "/images/categories/maggie-category.png",
      },
      {
        cat: makeCategory({
          id: "boiled-egg",
          _id: "cat_boiled_egg",
          slug: "boiled-egg",
          name: "Boiled Egg",
          displayName: "Boiled Egg",
          image: "https://res.cloudinary.com/hom/image/upload/v1/admin-egg.webp",
        }),
        expected: "/images/categories/boiled-egg-category.png",
      },
      {
        cat: makeCategory({ id: "chef-specials", slug: "chef-specials", name: "Chef Specials" }),
        expected: "",
      },
    ];

    const products: Product[] = [
      makeProduct({
        id: "draft-pizza",
        categoryId: "pizza",
        available: false,
        priceApproved: false,
        rawPrice: null,
        price: 0,
      }),
      makeProduct({
        id: "peri-pizza",
        categoryId: "pizza",
        featured: true,
        image: "https://res.cloudinary.com/hom/image/upload/v1/admin-uploaded.webp",
        mediaAssets: [
          {
            publicId: "hom/peri-pizza",
            url: "https://res.cloudinary.com/hom/image/upload/v1/peri.webp",
            secureUrl: "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_1200/peri.webp",
            isPrimary: true,
          },
        ],
      }),
      makeProduct({
        id: "farmhouse",
        categoryId: "pizza",
        featured: false,
      }),
    ];

    for (const { cat, expected } of categoriesToVerify) {
      expect(resolveCategoryShowcaseImage(cat)).toBe(expected);
    }
    expect(
      resolveCategoryItemCount(makeCategory({ id: "pizza", slug: "pizza" }), products, false),
    ).toBe(2);
    expect(resolveCategoryItemCount(makeCategory({ itemCount: 12 }), products, true)).toBe(12);
  });

  it("alternates red and yellow cards in a 4-column checkerboard matching Reference Image 2", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(getCategoryCardTone)).toEqual([
      "yellow",
      "red",
      "yellow",
      "red",
      "red",
      "yellow",
      "red",
      "yellow",
    ]);
  });

  it("renders Reference Image 2 header, static category artwork for Bread and Boiled Egg, branded fallback for unmapped categories, and View Full Menu", () => {
    const categories: Category[] = [
      makeCategory({
        id: "bread",
        _id: "c1",
        slug: "bread",
        name: "Bread",
        displayName: "Bread",
        itemCount: 6,
        image: "https://res.cloudinary.com/hom/image/upload/v1/ignore-bread.webp",
      }),
      makeCategory({
        id: "boiled-egg",
        _id: "c2",
        slug: "boiled-egg",
        name: "Boiled Egg",
        displayName: "Boiled Egg",
        itemCount: 3,
        image: "https://res.cloudinary.com/hom/image/upload/v1/ignore-egg.webp",
      }),
      makeCategory({
        id: "chef-specials",
        _id: "c3",
        slug: "chef-specials",
        name: "Chef Specials",
        displayName: "Chef Specials",
        itemCount: 2,
        image: "",
      }),
    ];

    render(
      <ExploreMenuSection
        categories={categories}
        products={[
          makeProduct({
            id: "cloud-bread",
            categoryId: "bread",
            image: "https://res.cloudinary.com/hom/image/upload/v1/product-bread.webp",
          }),
        ]}
        apiMode={true}
        loading={false}
        error={null}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByText("Our Menu")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Explore Our Menu/i })).toBeInTheDocument();
    expect(
      screen.getByText(/A delicious range of favourites, freshly prepared/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View Full Menu/i })).toHaveAttribute("href", "/menu");

    const breadImg = screen.getByRole("img", { name: "Bread" });
    expect(breadImg).toHaveAttribute("src", "/images/categories/breads-category.png");
    expect(breadImg.className).toContain("object-contain");
    expect(screen.getByText("6 Items")).toBeInTheDocument();

    const eggImg = screen.getByRole("img", { name: "Boiled Egg" });
    expect(eggImg).toHaveAttribute("src", "/images/categories/boiled-egg-category.png");
    expect(eggImg.className).toContain("object-contain");
    expect(screen.getByText("3 Items")).toBeInTheDocument();

    expect(screen.getByText("Photo Soon")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Bread/i })).toHaveAttribute("href", "/menu#bread");
    expect(screen.getByRole("link", { name: /Boiled Egg/i })).toHaveAttribute(
      "href",
      "/menu#boiled-egg",
    );
  });

  it("supports loading, empty, and error + retry states", () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <ExploreMenuSection
        categories={[]}
        products={[]}
        apiMode={true}
        loading={true}
        error={null}
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole("status", { name: /Loading menu categories/i })).toBeInTheDocument();

    rerender(
      <ExploreMenuSection
        categories={[]}
        products={[]}
        apiMode={true}
        loading={false}
        error="Network timeout"
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Network timeout");
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <ExploreMenuSection
        categories={[]}
        products={[]}
        apiMode={true}
        loading={false}
        error={null}
        onRetry={onRetry}
      />,
    );
    expect(screen.getByText(/No active categories available/i)).toBeInTheDocument();
  });
});
