import type { Category, Product } from "@/types";

export interface AvailabilityResult {
  orderable: boolean;
  reason: string | null;
}

export function isCategoryActive(categoryId: string, categories: readonly Category[]): boolean {
  const category = categories.find((c) => c.id === categoryId);
  return Boolean(category?.active);
}

/**
 * Evaluates whether a menu item can currently be added to the bag or ordered.
 * Authoritative inventory & category status must still be verified on the NestJS backend.
 */
export function getProductAvailability(
  product: Product | undefined,
  categories: readonly Category[],
): AvailabilityResult {
  if (!product) {
    return {
      orderable: false,
      reason: "This dish is no longer available on the menu.",
    };
  }
  const category = categories.find((c) => c.id === product.categoryId);
  if (!category || !category.active) {
    return {
      orderable: false,
      reason: `${category?.name ?? "This"} category is currently inactive.`,
    };
  }
  if (
    product.priceApproved === false ||
    product.rawPrice === null ||
    !Number.isFinite(product.price)
  ) {
    return {
      orderable: false,
      reason: "Price pending confirmation. Not available for online ordering yet.",
    };
  }
  if (!product.available) {
    return {
      orderable: false,
      reason: "Currently sold out / unavailable.",
    };
  }
  return { orderable: true, reason: null };
}
