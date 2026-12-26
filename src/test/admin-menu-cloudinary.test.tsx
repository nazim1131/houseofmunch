import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route as AdminMenuRoute } from "@/routes/admin.menu";
import { Route as ProductDetailRoute } from "@/routes/product.$productId";
import { ProductCard } from "@/components/storefront/ProductCard";
import { adminMenuService, MAX_PRODUCT_GALLERY_IMAGES } from "@/services/admin-menu-service";
import * as apiModule from "@/services/api";
import { menuStore } from "@/stores/menu-store";
import type { Category, Product, ProductMediaAsset } from "@/types";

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

const SAMPLE_CATEGORY: Category = {
  id: "burgers",
  _id: "cat_1",
  slug: "burgers",
  name: "Burger & Sandwich",
  displayName: "Burger & Sandwich",
  image: "",
  active: true,
  itemCount: 1,
};

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: "cloud-burger",
    _id: "prod_1",
    slug: "cloud-burger",
    name: "Cloud Smash Burger",
    categoryId: "burgers",
    categoryObjectId: "cat_1",
    description: "Juicy smash patty",
    longDescription: "Juicy smash patty with signature sauce",
    price: 249,
    rawPrice: 249,
    priceApproved: true,
    discountedPrice: null,
    veg: false,
    image: "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_1200,c_limit/primary.webp",
    gallery: [
      "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_1200,c_limit/gallery-1.webp",
    ],
    mediaAssets: [
      {
        publicId: "house-of-munch/products/cloud-burger/primary",
        url: "https://res.cloudinary.com/hom/image/upload/v1/primary.webp",
        secureUrl:
          "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_1200,c_limit/primary.webp",
        thumbnailUrl:
          "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_480,c_limit/primary.webp",
        width: 1200,
        height: 900,
        bytes: 102400,
        format: "webp",
        isPrimary: true,
      },
      {
        publicId: "house-of-munch/products/cloud-burger/gallery-1",
        url: "https://res.cloudinary.com/hom/image/upload/v1/gallery-1.webp",
        secureUrl:
          "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_1200,c_limit/gallery-1.webp",
        thumbnailUrl:
          "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_480,c_limit/gallery-1.webp",
        width: 1200,
        height: 900,
        bytes: 84000,
        format: "webp",
        isPrimary: false,
      },
    ],
    addOns: [],
    addOnGroups: [],
    defaultNote: "Regular size",
    prepMinutes: 15,
    available: true,
    featured: false,
    pairsWith: [],
    ...overrides,
  };
}

describe("Admin Menu Cloudinary Product Images UI & Customer Display", () => {
  const originalCreateObjectUrl = URL.createObjectURL;
  const originalRevokeObjectUrl = URL.revokeObjectURL;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => "blob:http://localhost/preview");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(apiModule, "shouldUseBackendApi").mockReturnValue(true);
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
    vi.restoreAllMocks();
  });

  it("uploads draft primary/gallery images on Add Product, rejects bad files, cleans up on Cancel, and persists on Save", async () => {
    const existing = makeProduct();
    vi.spyOn(adminMenuService, "load").mockResolvedValue({
      products: [existing],
      categories: [SAMPLE_CATEGORY],
    });
    const uploadDraftSpy = vi.spyOn(adminMenuService, "uploadDraftImage").mockResolvedValue({
      publicId: "house-of-munch/products/drafts/hero",
      url: "https://res.cloudinary.com/hom/image/upload/v1/hero.png",
      secureUrl:
        "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_1200,c_limit/hero.png",
      thumbnailUrl:
        "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_480,c_limit/hero.png",
      width: 1000,
      height: 800,
      bytes: 65536,
      format: "png",
    });
    const deleteDraftSpy = vi.spyOn(adminMenuService, "deleteDraftMedia").mockResolvedValue();
    const createSpy = vi
      .spyOn(adminMenuService, "createProduct")
      .mockResolvedValueOnce(
        makeProduct({
          id: "new-dish",
          _id: "prod_2",
          slug: "new-dish",
          name: "Paneer Tikka Roll",
          image:
            "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_1200,c_limit/hero.png",
          mediaAssets: [
            {
              publicId: "house-of-munch/products/drafts/hero",
              url: "https://res.cloudinary.com/hom/image/upload/v1/hero.png",
              secureUrl:
                "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_1200,c_limit/hero.png",
              thumbnailUrl:
                "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_480,c_limit/hero.png",
              width: 1000,
              height: 800,
              bytes: 65536,
              format: "png",
              isPrimary: true,
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        makeProduct({
          id: "plain-naan",
          _id: "prod_3",
          slug: "plain-naan",
          name: "Plain Naan",
          image: "",
          gallery: [],
          mediaAssets: [],
        }),
      );

    const AdminMenuPage = AdminMenuRoute.options.component;
    if (!AdminMenuPage) throw new Error("AdminMenuPage missing");

    render(<AdminMenuPage />);
    await waitFor(() => {
      expect(screen.getByText("Cloud Smash Burger")).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole("button", { name: /\+ add (new )?product/i })[0]!);
    expect(screen.getByText("Product Images")).toBeInTheDocument();

    // Reject invalid file type before API call
    const primaryInput = screen.getByLabelText(/upload primary product image/i);
    const badSvg = new File(["<svg></svg>"], "xss.svg", { type: "image/svg+xml" });
    fireEvent.change(primaryInput, { target: { files: [badSvg] } });
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/JPEG, PNG, WebP, and AVIF/i);
    });
    expect(uploadDraftSpy).not.toHaveBeenCalled();

    // Reject > 5 MB file before API call
    const oversized = new File(["x"], "huge.jpg", { type: "image/jpeg" });
    Object.defineProperty(oversized, "size", { value: 5 * 1024 * 1024 + 10 });
    fireEvent.change(primaryInput, { target: { files: [oversized] } });
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/5 MB/i);
    });
    expect(uploadDraftSpy).not.toHaveBeenCalled();

    // Upload valid PNG draft primary image
    const validPng = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "hero.png", {
      type: "image/png",
    });
    fireEvent.change(primaryInput, { target: { files: [validPng] } });

    await waitFor(() => {
      expect(uploadDraftSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByAltText(/primary preview/i)).toHaveAttribute(
        "src",
        "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_480,c_limit/hero.png",
      );
    });

    // Save new product with draft Cloudinary mediaAssets
    fireEvent.change(screen.getByLabelText(/product name/i), {
      target: { value: "Paneer Tikka Roll" },
    });
    fireEvent.change(screen.getByLabelText(/price/i), {
      target: { value: "219" },
    });
    fireEvent.change(screen.getByLabelText(/description/i), {
      target: { value: "Smoky roasted paneer wrapped in warm paratha" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save product/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Paneer Tikka Roll",
          image:
            "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_1200,c_limit/hero.png",
          mediaAssets: [
            expect.objectContaining({
              publicId: "house-of-munch/products/drafts/hero",
              isPrimary: true,
            }),
          ],
        }),
      );
    });
    expect(deleteDraftSpy).not.toHaveBeenCalled();

    // Open Add Product again, upload a draft, then Cancel -> verifies orphan Cloudinary cleanup
    fireEvent.click(screen.getAllByRole("button", { name: /\+ add (new )?product/i })[0]!);
    fireEvent.change(screen.getByLabelText(/upload primary product image/i), {
      target: { files: [validPng] },
    });
    await waitFor(() => {
      expect(uploadDraftSpy).toHaveBeenCalledTimes(2);
    });
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    await waitFor(() => {
      expect(deleteDraftSpy).toHaveBeenCalledWith("house-of-munch/products/drafts/hero");
    });

    // Creating a product without an uploaded image still succeeds cleanly
    fireEvent.click(screen.getAllByRole("button", { name: /\+ add (new )?product/i })[0]!);
    fireEvent.change(screen.getByLabelText(/product name/i), {
      target: { value: "Plain Naan" },
    });
    fireEvent.change(screen.getByLabelText(/price/i), {
      target: { value: "60" },
    });
    fireEvent.change(screen.getByLabelText(/description/i), {
      target: { value: "Soft tandoori naan" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save product/i }));
    await waitFor(() => {
      expect(createSpy).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ mediaAssets: expect.anything(), image: expect.anything() }),
      );
    });
  });

  it("handles upload failure safely, preserves existing images on edit, and enforces 10-image gallery limit", async () => {
    const tenGalleryAssets: ProductMediaAsset[] = Array.from(
      { length: MAX_PRODUCT_GALLERY_IMAGES },
      (_, idx) => ({
        publicId: `house-of-munch/products/cloud-burger/g-${idx}`,
        url: `https://res.cloudinary.com/hom/image/upload/v1/g-${idx}.webp`,
        secureUrl: `https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_1200,c_limit/g-${idx}.webp`,
        thumbnailUrl: `https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_480,c_limit/g-${idx}.webp`,
        isPrimary: false,
      }),
    );
    const fullProduct = makeProduct({
      mediaAssets: [makeProduct().mediaAssets![0]!, ...tenGalleryAssets],
      gallery: tenGalleryAssets.map((a) => a.secureUrl),
    });

    vi.spyOn(adminMenuService, "load").mockResolvedValue({
      products: [fullProduct],
      categories: [SAMPLE_CATEGORY],
    });
    const uploadProductSpy = vi
      .spyOn(adminMenuService, "uploadProductImage")
      .mockRejectedValueOnce(new Error("Cloudinary upload timed out."));
    const updateSpy = vi.spyOn(adminMenuService, "updateProduct").mockResolvedValue(fullProduct);

    const AdminMenuPage = AdminMenuRoute.options.component;
    if (!AdminMenuPage) throw new Error("AdminMenuPage missing");

    render(<AdminMenuPage />);
    await waitFor(() => {
      expect(screen.getByText("Cloud Smash Burger")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /^edit$/i }));
    expect(
      screen.getByText(
        `Gallery Images (${MAX_PRODUCT_GALLERY_IMAGES}/${MAX_PRODUCT_GALLERY_IMAGES})`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/add gallery product image/i)).toBeDisabled();

    // Failed primary replacement surfaces error without wiping existing image
    const replacement = new File([new Uint8Array([0xff, 0xd8, 0xff])], "next.jpg", {
      type: "image/jpeg",
    });
    fireEvent.change(screen.getByLabelText(/upload primary product image/i), {
      target: { files: [replacement] },
    });

    await waitFor(() => {
      expect(uploadProductSpy).toHaveBeenCalledWith(
        "prod_1",
        replacement,
        expect.objectContaining({
          role: "primary",
          replacePublicId: "house-of-munch/products/cloud-burger/primary",
        }),
      );
      expect(screen.getByRole("alert")).toHaveTextContent(/Cloudinary upload timed out/i);
    });
    expect(screen.getByAltText(/primary preview/i)).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/hom/image/upload/f_auto,q_auto,w_480,c_limit/primary.webp",
    );

    // Updating non-image fields does not overwrite existing image URLs
    fireEvent.change(screen.getByLabelText(/product name/i), {
      target: { value: "Cloud Smash Burger Deluxe" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save product/i }));
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        "prod_1",
        expect.not.objectContaining({ image: expect.anything() }),
      );
    });
  });

  it("displays primary and gallery Cloudinary images on storefront card and product detail switcher", async () => {
    const product = makeProduct();
    menuStore.set({
      categories: [SAMPLE_CATEGORY],
      products: [product],
    });

    const { unmount } = render(<ProductCard product={product} />);
    expect(screen.getByRole("img", { name: product.name })).toHaveAttribute("src", product.image);
    unmount();

    vi.spyOn(ProductDetailRoute, "useParams").mockReturnValue({
      productId: "cloud-burger",
    } as never);
    const DetailPage = ProductDetailRoute.options.component;
    if (!DetailPage) throw new Error("DetailPage missing");

    render(<DetailPage />);

    const thumb1 = await screen.findByRole("button", { name: /Cloud Smash Burger image 1/i });
    const thumb2 = screen.getByRole("button", { name: /Cloud Smash Burger image 2/i });
    expect(thumb1).toHaveAttribute("aria-pressed", "true");
    expect(thumb2).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(thumb2);
    expect(thumb2).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("img", { name: product.name })).toHaveAttribute(
      "src",
      product.gallery[0],
    );
  });
});
