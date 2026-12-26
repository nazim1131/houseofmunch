import { describe, expect, it } from "vitest";
import {
  adminMenuService,
  MAX_PRODUCT_IMAGE_BYTES,
  validateProductImageFile,
} from "./admin-menu-service";
import { categories, products } from "@/mocks/menu";
import type { MenuProductDraft } from "./admin-menu-service";

const draft: MenuProductDraft = {
  name: " Test Burger ",
  categoryId: "burgers",
  price: "12.50",
  description: " A freshly prepared burger. ",
};

describe("admin menu session edits", () => {
  it("validates name, category, price and description", () => {
    expect(adminMenuService.validateProduct(draft, categories)).toBeNull();
    expect(adminMenuService.validateProduct({ ...draft, name: " " }, categories)).toContain("name");
    expect(adminMenuService.validateProduct(draft, [])).toContain("category");
    for (const price of ["", "0", "-3", "Infinity", "12.123", "10000.01"]) {
      expect(adminMenuService.validateProduct({ ...draft, price }, categories)).toContain("price");
    }
    expect(adminMenuService.validateProduct({ ...draft, description: " " }, categories)).toContain(
      "description",
    );
  });

  it("creates a complete new product without changing the source catalogue", () => {
    const product = adminMenuService.productFromDraft(draft, categories, null);
    expect(product).toMatchObject({
      name: "Test Burger",
      price: 12.5,
      available: true,
      description: "A freshly prepared burger.",
    });
    expect(product.id).toMatch(/^demo-product-/);
    expect(product.gallery).toEqual([product.image]);
    expect(products.some((item) => item.id === product.id)).toBe(false);
  });

  it("preserves existing product metadata when editing", () => {
    const original = products[0];
    if (!original) throw new Error("Expected seeded products");
    const edited = adminMenuService.productFromDraft(draft, categories, original);
    expect(edited.id).toBe(original.id);
    expect(edited.addOns).toEqual(original.addOns);
    expect(edited.name).toBe("Test Burger");
    expect(original.name).not.toBe("Test Burger");
  });

  it("validates category uniqueness and display order", () => {
    expect(adminMenuService.validateCategory("New", "1", categories, null)).toBeNull();
    expect(adminMenuService.validateCategory(" Pizza ", "1", categories, null)).toContain(
      "already exists",
    );
    expect(adminMenuService.validateCategory("New", "0", categories, null)).toContain(
      "display order",
    );
    expect(adminMenuService.validateCategory("New", "1.5", categories, null)).toContain(
      "display order",
    );
    expect(adminMenuService.validateCategory("New", "100", categories, null)).toContain(
      "display order",
    );
    expect(adminMenuService.validateCategory("", "1", categories, null)).toContain("name");
  });

  it("preserves category identity and image on edit", () => {
    const original = categories[0];
    if (!original) throw new Error("Expected seeded categories");
    const category = adminMenuService.categoryFromDraft("Renamed", false, original);
    expect(category).toMatchObject({
      id: original.id,
      image: original.image,
      name: "Renamed",
      active: false,
    });
    expect(original.name).toBe("Pizza");
    const created = adminMenuService.categoryFromDraft(" New ", true, null);
    expect(created.name).toBe("New");
    expect(created.id).toMatch(/^demo-category-/);
  });
});

describe("owner-side menu states from the designs", () => {
  it("loads Belgian Choco Shake as unavailable and Parathas as inactive", async () => {
    const { products, categories } = await adminMenuService.load();
    expect(products.find((p) => p.id === "belgian-choco-shake")?.available).toBe(false);
    expect(products.find((p) => p.id === "double-smash-melt")?.available).toBe(true);
    expect(categories.find((c) => c.id === "parathas")?.active).toBe(false);
    expect(categories.find((c) => c.id === "pizza")?.active).toBe(true);
  });
});

describe("Cloudinary product image validation", () => {
  it("accepts JPEG, PNG, WebP, and AVIF images up to 5 MB", () => {
    for (const [name, type] of [
      ["burger.jpg", "image/jpeg"],
      ["pizza.png", "image/png"],
      ["roll.webp", "image/webp"],
      ["shake.avif", "image/avif"],
    ] as const) {
      expect(
        validateProductImageFile({
          name,
          type,
          size: MAX_PRODUCT_IMAGE_BYTES,
        }),
      ).toBeNull();
    }
  });

  it("rejects unsupported formats, empty files, and files over 5 MB", () => {
    expect(
      validateProductImageFile({
        name: "bad.svg",
        type: "image/svg+xml",
        size: 1024,
      }),
    ).toContain("JPEG, PNG, WebP, and AVIF");

    expect(
      validateProductImageFile({
        name: "anim.gif",
        type: "image/gif",
        size: 2048,
      }),
    ).toContain("JPEG, PNG, WebP, and AVIF");

    expect(
      validateProductImageFile({
        name: "empty.png",
        type: "image/png",
        size: 0,
      }),
    ).toContain("empty");

    expect(
      validateProductImageFile({
        name: "huge.webp",
        type: "image/webp",
        size: MAX_PRODUCT_IMAGE_BYTES + 1,
      }),
    ).toContain("5 MB");
  });
});
