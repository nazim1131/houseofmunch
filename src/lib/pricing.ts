import type { Product } from "@/types";

/** The most a kitchen may extend an order's preparation time, in minutes. */
export const MAX_PREP_EXTENSION = 10;

/**
 * Formats an amount in Indian Rupees (INR) using Indian digit grouping.
 * Whole numbers omit trailing `.00` (e.g. `₹99`, `₹1,299`), while fractional
 * amounts show two decimal places (e.g. `₹12,500.50`).
 */
export function formatMoney(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) {
    return "Price pending";
  }
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round(safeAmount * 100) / 100;
  const hasDecimals = Math.abs(rounded % 1) > 0.001;
  const formatted = Math.abs(rounded).toLocaleString("en-IN", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${rounded < 0 ? "-" : ""}₹${formatted}`;
}

export function isProductPriced(
  product: Pick<Product, "price" | "rawPrice" | "priceApproved">,
): boolean {
  return (
    product.priceApproved !== false && product.rawPrice !== null && Number.isFinite(product.price)
  );
}

export function formatProductPrice(
  product: Pick<Product, "price" | "rawPrice" | "priceApproved">,
): string {
  return isProductPriced(product) ? formatMoney(product.price) : "Price pending";
}

/** Returns the extension actually allowed when `requested` minutes are added to `current`. */
export function clampPrepExtension(current: number, requested: number): number {
  return Math.max(0, Math.min(MAX_PREP_EXTENSION, current + requested));
}
