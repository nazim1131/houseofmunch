import { createStore } from "@/lib/create-store";
import { categories as initialCategories, products as initialProducts } from "@/mocks/menu";
import { shouldUseBackendApi } from "@/services/api";
import type { Category, Product } from "@/types";

export interface MenuCatalog {
  categories: Category[];
  products: Product[];
}

const cloneInitialCatalog = (): MenuCatalog =>
  shouldUseBackendApi()
    ? { categories: [], products: [] }
    : {
        categories: structuredClone(initialCategories),
        products: structuredClone(initialProducts),
      };

/**
 * Shared client-side catalog state for storefront, cart, and operations views.
 * Authoritative menu state and persistence live in the future NestJS backend.
 */
export const menuStore = createStore<MenuCatalog>(cloneInitialCatalog());

export const menuActions = {
  setCatalog(next: MenuCatalog) {
    menuStore.set({
      categories: structuredClone(next.categories),
      products: structuredClone(next.products),
    });
  },
  setProductAvailability(productId: string, available: boolean) {
    menuStore.set((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === productId ? { ...p, available } : p)),
    }));
  },
  setCategoryActive(categoryId: string, active: boolean) {
    menuStore.set((prev) => ({
      ...prev,
      categories: prev.categories.map((c) => (c.id === categoryId ? { ...c, active } : c)),
    }));
  },
  reset() {
    menuStore.set(cloneInitialCatalog());
  },
};

export const useMenuCatalog = () => menuStore.use((s) => s);
