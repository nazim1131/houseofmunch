import { getProductAvailability } from "@/lib/availability";
import { resolveImageUrl } from "@/lib/images";
import { isProductPriced } from "@/lib/pricing";
import type { Category, Product } from "@/types";

function findMatchingCategory(
  product: Product,
  categories: readonly Category[],
): Category | undefined {
  return categories.find(
    (category) =>
      category.id === product.categoryId ||
      (Boolean(category.slug) && category.slug === product.categoryId) ||
      (Boolean(category._id) && category._id === product.categoryObjectId),
  );
}

/**
 * Returns whether a product is eligible to appear in Our Kitchen Best Sellers:
 * active category, price approved, positive price, and marked available.
 */
export function isEligibleBestSellerProduct(
  product: Product,
  categories: readonly Category[],
): boolean {
  const category = findMatchingCategory(product, categories);
  if (!category || !category.active) return false;
  const normalizedProduct =
    product.categoryId === category.id ? product : { ...product, categoryId: category.id };
  return (
    getProductAvailability(normalizedProduct, categories).orderable &&
    isProductPriced(product) &&
    product.price > 0
  );
}

/**
 * Selects up to `limit` best-seller showcase dishes using only eligible public products.
 * Prioritizes items marked `featured` (ordered by backend `displayOrder`, then list order);
 * if none are marked featured yet, falls back to the leading eligible items.
 * Never hardcodes dish names or replaces descriptions/prices with static mock entries.
 */
export function selectBestSellerProducts(
  products: readonly Product[],
  categories: readonly Category[],
  limit = 3,
): Product[] {
  const eligible = products
    .filter((product) => isEligibleBestSellerProduct(product, categories))
    .map((product, index) => ({ product, index }));

  eligible.sort((a, b) => {
    const orderA = a.product.displayOrder ?? Number.MAX_SAFE_INTEGER;
    const orderB = b.product.displayOrder ?? Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    return a.index - b.index;
  });

  const sorted = eligible.map((entry) => entry.product);
  const featured = sorted.filter((product) => Boolean(product.featured));
  const pool = featured.length > 0 ? featured : sorted;
  return pool.slice(0, limit);
}

/**
 * Ordered deduplicated image URL candidates for a Best Seller dish card:
 * 1. Product's primary image (`product.image` and primary Cloudinary `mediaAssets` entry).
 * 2. Gallery images (`product.gallery`) and any secondary `mediaAssets` entries.
 * Returns `[]` when no valid product image exists (caller renders clean branded placeholder).
 */
export function resolveBestSellerImageCandidates(product: Product): string[] {
  const candidates: string[] = [];
  const push = (raw?: string | null) => {
    if (!raw) return;
    const url = resolveImageUrl(raw);
    if (url && !candidates.includes(url)) {
      candidates.push(url);
    }
  };

  push(product.image);

  const primaryAsset = product.mediaAssets?.find((asset) => asset.isPrimary);
  push(primaryAsset?.secureUrl || primaryAsset?.url);

  for (const galleryItem of product.gallery ?? []) {
    push(galleryItem);
  }

  for (const asset of product.mediaAssets ?? []) {
    push(asset.secureUrl || asset.url || asset.thumbnailUrl);
  }

  return candidates;
}
