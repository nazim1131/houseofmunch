import { images } from "@/lib/images";
import type { Category, Product } from "@/types";

export type CategoryIconKey =
  "bread" | "pizza" | "burger" | "fries" | "roll" | "shake" | "meal" | "noodles" | "egg" | "dish";

const EXACT_SLUG_KEYS: Record<string, CategoryIconKey> = {
  bread: "bread",
  breads: "bread",
  paratha: "bread",
  parathas: "bread",
  pizza: "pizza",
  pizzas: "pizza",
  "burger-and-sandwich": "burger",
  "burger-sandwich": "burger",
  "burgers-and-sandwiches": "burger",
  burgers: "burger",
  sandwiches: "burger",
  snacks: "fries",
  fries: "fries",
  rolls: "roll",
  roll: "roll",
  drinks: "shake",
  "drinks-beverages": "shake",
  beverages: "shake",
  shakes: "shake",
  meals: "meal",
  meal: "meal",
  combos: "meal",
  maggie: "noodles",
  maggi: "noodles",
  noodles: "noodles",
  "boiled-egg": "egg",
  "boiled-eggs": "egg",
  egg: "egg",
  eggs: "egg",
};

const CATEGORY_STATIC_IMAGES: Partial<Record<CategoryIconKey, string>> = {
  bread: images.categoryBreads,
  pizza: images.categoryPizza,
  burger: images.categoryBurgerAndSandwich,
  fries: images.categorySnacks,
  roll: images.categoryRolls,
  shake: images.categoryDrinks,
  meal: images.categoryMeals,
  noodles: images.categoryMaggie,
  egg: images.categoryBoiledEgg,
};

export function isEligiblePublicProduct(product: Product): boolean {
  if (product.priceApproved === false) return false;
  if (product.rawPrice !== undefined) {
    return product.rawPrice !== null && product.rawPrice > 0;
  }
  return product.price > 0;
}

export function productBelongsToCategory(product: Product, category: Category): boolean {
  if (product.categoryId === category.id) return true;
  if (category.slug && product.categoryId === category.slug) return true;
  if (category._id && product.categoryObjectId === category._id) return true;
  return false;
}

/**
 * Resolves static local artwork (`/images/categories/*.png`) for a homepage category card.
 * Never reads Admin-uploaded product photos, category.image, or Cloudinary URLs.
 * Unmapped custom categories return "" for branded fallback.
 */
export function resolveCategoryShowcaseImage(category: Category): string {
  return CATEGORY_STATIC_IMAGES[getCategoryIconKey(category)] ?? "";
}

/**
 * Resolves eligible product count for display ("N Items").
 * Uses backend-computed `category.itemCount` in API mode, falling back to eligible product count.
 */
export function resolveCategoryItemCount(
  category: Category,
  products: Product[],
  apiMode: boolean,
): number {
  if (apiMode && typeof category.itemCount === "number" && category.itemCount >= 0) {
    return category.itemCount;
  }
  const eligibleCount = products.filter(
    (product) => productBelongsToCategory(product, category) && isEligiblePublicProduct(product),
  ).length;
  return eligibleCount > 0 ? eligibleCount : Math.max(0, category.itemCount ?? 0);
}

/** Checkerboard red/yellow alternation across the 4-column desktop grid. */
export function getCategoryCardTone(index: number): "yellow" | "red" {
  const row = Math.floor(index / 4);
  const col = index % 4;
  return (row + col) % 2 === 0 ? "yellow" : "red";
}

export function getCategoryIconKey(category: Category): CategoryIconKey {
  for (const identifier of [category.slug, category.id]) {
    const normalized = identifier?.trim().toLowerCase();
    if (normalized && EXACT_SLUG_KEYS[normalized]) {
      return EXACT_SLUG_KEYS[normalized];
    }
  }

  const signature = `${category.slug ?? ""} ${category.id} ${category.name}`.toLowerCase();
  if (signature.includes("bread") || signature.includes("paratha")) return "bread";
  if (signature.includes("pizza")) return "pizza";
  if (signature.includes("burger") || signature.includes("sandwich")) return "burger";
  if (signature.includes("snack") || signature.includes("fries")) return "fries";
  if (signature.includes("roll")) return "roll";
  if (
    signature.includes("shake") ||
    signature.includes("drink") ||
    signature.includes("beverage")
  ) {
    return "shake";
  }
  if (signature.includes("meal") || signature.includes("combo")) return "meal";
  if (signature.includes("magg") || signature.includes("noodle")) return "noodles";
  if (signature.includes("boiled") || /\beggs?\b/.test(signature)) return "egg";
  return "dish";
}
