import { FEATURED_PRODUCT_ID } from "@/mocks/menu";
import { menuActions, menuStore } from "@/stores/menu-store";
import type { Category, Product } from "@/types";
import { apiClient, mockResponse, shouldUseBackendApi } from "@/services/api";
import {
  mapBackendCategory,
  mapBackendProduct,
  type BackendCategoryView,
  type BackendProductView,
} from "@/services/backend-mappers";

interface BackendPaginatedProducts {
  items: BackendProductView[];
  total: number;
  page: number;
  limit: number;
}

export const menuService = {
  async listCategories(): Promise<Category[]> {
    if (shouldUseBackendApi()) {
      const rows = await apiClient.get<BackendCategoryView[]>("/menu/categories");
      const mapped = rows.map(mapBackendCategory);
      menuActions.setCatalog({
        categories: mapped,
        products: menuStore.get().products,
      });
      return mapped;
    }
    return mockResponse(menuStore.get().categories);
  },

  async listProducts(params?: {
    category?: string;
    search?: string;
    veg?: boolean;
    featured?: boolean;
  }): Promise<Product[]> {
    if (shouldUseBackendApi()) {
      const qs = new URLSearchParams();
      qs.set("limit", "100");
      if (params?.category && params.category !== "all") qs.set("category", params.category);
      if (params?.search?.trim()) qs.set("search", params.search.trim());
      if (params?.veg) qs.set("veg", "true");
      if (params?.featured) qs.set("featured", "true");
      const res = await apiClient.get<BackendPaginatedProducts>(`/menu/products?${qs.toString()}`);
      const mapped = res.items.map(mapBackendProduct);
      if (!params?.category && !params?.search && !params?.veg && !params?.featured) {
        menuActions.setCatalog({
          categories: menuStore.get().categories,
          products: mapped,
        });
      }
      return mapped;
    }
    return mockResponse(menuStore.get().products);
  },

  async getProduct(idOrSlug: string): Promise<Product | null> {
    if (shouldUseBackendApi()) {
      const raw = await apiClient.get<BackendProductView>(
        `/menu/products/${encodeURIComponent(idOrSlug)}`,
      );
      const mapped = mapBackendProduct(raw);
      const current = menuStore.get();
      const exists = current.products.some((p) => p.id === mapped.id || p._id === mapped._id);
      menuActions.setCatalog({
        categories: current.categories,
        products: exists
          ? current.products.map((p) => (p.id === mapped.id || p._id === mapped._id ? mapped : p))
          : [...current.products, mapped],
      });
      return mapped;
    }
    return mockResponse(menuStore.get().products.find((p) => p.id === idOrSlug) ?? null);
  },

  async getFeatured(): Promise<Product | null> {
    if (shouldUseBackendApi()) {
      const res = await apiClient.get<BackendPaginatedProducts>(
        "/menu/products?featured=true&limit=1",
      );
      const first = res.items[0];
      return first ? mapBackendProduct(first) : null;
    }
    return mockResponse(menuStore.get().products.find((p) => p.id === FEATURED_PRODUCT_ID) ?? null);
  },
};

/** Synchronous lookups for SSR metadata and screens reading from cached store state. */
export const findProduct = (id: string): Product | undefined =>
  menuStore.get().products.find((p) => p.id === id || p._id === id || p.slug === id);
export const findCategory = (id: string): Category | undefined =>
  menuStore.get().categories.find((c) => c.id === id || c._id === id || c.slug === id);
