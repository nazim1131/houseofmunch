import { apiClient } from "@/services/api-client";
import type {
  CategoryView,
  ListProductsQueryParams,
  PaginatedResponse,
  ProductView,
} from "@/types/api";

export const productsKeys = {
  all: ["admin-products"] as const,
  categories: () => ["admin-products", "categories"] as const,
  lists: () => ["admin-products", "list"] as const,
  list: (params?: ListProductsQueryParams) =>
    [
      "admin-products",
      "list",
      params?.category ?? "ALL",
      params?.search ?? "",
      params?.available ?? "ALL",
      params?.page ?? 1,
      params?.limit ?? 100,
    ] as const,
};

export function buildProductsQueryParams(
  params?: ListProductsQueryParams,
): Record<string, string | number | boolean> | undefined {
  if (!params) return undefined;
  const query: Record<string, string | number | boolean> = {};
  if (params.category?.trim()) query.category = params.category.trim();
  if (params.search?.trim()) query.search = params.search.trim();
  if (typeof params.available === "boolean") query.available = params.available;
  if (typeof params.page === "number") query.page = params.page;
  if (typeof params.limit === "number") query.limit = params.limit;
  return Object.keys(query).length > 0 ? query : undefined;
}

export const productsApi = {
  async listCategories(): Promise<CategoryView[]> {
    const response = await apiClient.get<CategoryView[]>("/admin/categories");
    return response.data;
  },

  async listProducts(
    params?: ListProductsQueryParams,
  ): Promise<PaginatedResponse<ProductView>> {
    const response = await apiClient.get<PaginatedResponse<ProductView>>("/admin/products", {
      params: buildProductsQueryParams(params),
    });
    return response.data;
  },

  async updateProductAvailability(
    idOrSlug: string,
    available: boolean,
  ): Promise<ProductView> {
    const response = await apiClient.patch<ProductView>(
      `/admin/products/${encodeURIComponent(idOrSlug)}/availability`,
      { available },
    );
    return response.data;
  },
};
