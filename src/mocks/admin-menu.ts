import type { CategoryId } from "@/types";

/**
 * DEMO DATA — owner-side menu states exactly as the admin designs show them.
 * The customer menu keeps its own designed state (both still on sale), so these
 * are applied only when the admin screens load the catalogue.
 */
export interface AdminProductState {
  productId: string;
  available: boolean;
  /** Replaces the description in the admin table while the dish is off sale. */
  note?: string;
}

export interface AdminCategoryState {
  categoryId: CategoryId;
  active: boolean;
}

export const adminProductStates: readonly AdminProductState[] = [
  { productId: "belgian-choco-shake", available: false, note: "Temporarily sold out for today" },
];

export const adminCategoryStates: readonly AdminCategoryState[] = [
  { categoryId: "parathas", active: false },
];
