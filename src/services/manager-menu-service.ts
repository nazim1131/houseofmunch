import { products, categories } from "@/mocks/menu";
import { managerMenuAuthorizations } from "@/mocks/manager-menu";
import { apiClient, shouldUseBackendApi } from "@/services/api";
import { mapBackendProduct, type BackendProductView } from "@/services/backend-mappers";
import type { Product } from "@/types";
export interface ManagerMenuItem {
  product: Product;
  category: string;
}
interface BackendPaginatedProducts {
  items: BackendProductView[];
  total: number;
  page: number;
  limit: number;
}
export const managerMenuService = {
  list: (): ManagerMenuItem[] =>
    shouldUseBackendApi()
      ? []
      : managerMenuAuthorizations.flatMap((authorization) => {
          const product = products.find((item) => item.id === authorization.productId);
          if (!product) return [];
          return [
            {
              product: { ...product, available: authorization.available },
              category:
                categories.find((category) => category.id === product.categoryId)?.name ??
                product.categoryId,
            },
          ];
        }),
  async listFromBackend(): Promise<ManagerMenuItem[]> {
    const res = await apiClient.get<BackendPaginatedProducts>("/manager/menu/products?limit=100");
    return res.items.map((raw) => {
      const product = mapBackendProduct(raw);
      return {
        product,
        category: product.categoryName || product.categoryId || "Menu",
      };
    });
  },
};
