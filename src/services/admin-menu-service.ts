import { adminCategoryStates, adminProductStates } from "@/mocks/admin-menu";
import { apiClient, shouldUseBackendApi } from "@/services/api";
import {
  mapBackendCategory,
  mapBackendProduct,
  type BackendAddOnGroupView,
  type BackendAddOnOptionView,
  type BackendCategoryView,
  type BackendProductView,
} from "@/services/backend-mappers";
import { menuService } from "@/services/menu-service";
import { menuActions, menuStore } from "@/stores/menu-store";
import type { Category, Product, ProductMediaAsset } from "@/types";

export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PRODUCT_GALLERY_IMAGES = 10;
export const ACCEPTED_PRODUCT_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
] as const;
const ACCEPTED_IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "avif"]);
export const PRODUCT_IMAGE_ACCEPT_ATTR =
  "image/jpeg,image/png,image/webp,image/avif,.jpg,.jpeg,.png,.webp,.avif";

export interface UploadedCloudinaryMedia {
  publicId: string;
  url: string;
  secureUrl: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  bytes?: number;
  format?: string;
}

export function validateProductImageFile(
  file: Pick<File, "name" | "type" | "size">,
): string | null {
  const mime = file.type.trim().toLowerCase();
  const ext = file.name.split(".").pop()?.trim().toLowerCase() ?? "";
  const isAcceptedMime = (ACCEPTED_PRODUCT_IMAGE_MIME_TYPES as readonly string[]).includes(mime);
  const isAcceptedExt = ACCEPTED_IMAGE_EXTENSIONS.has(ext);

  if (mime ? !isAcceptedMime : !isAcceptedExt) {
    return "Only JPEG, PNG, WebP, and AVIF images are allowed.";
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return "Selected image file is empty.";
  }
  if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
    return "Image size must be 5 MB or less.";
  }
  return null;
}

export interface MenuProductDraft {
  name: string;
  categoryId: Product["categoryId"];
  price: string;
  description: string;
  veg?: boolean;
  prepMinutes?: number;
  featured?: boolean;
  badge?: string;
  available?: boolean;
}

export type AdminCategory = Omit<Category, "id"> & { id: string };

interface BackendAdminPaginatedProducts {
  items: BackendProductView[];
  total: number;
  page: number;
  limit: number;
}

export const adminMenuService = {
  async load() {
    if (shouldUseBackendApi()) {
      const [productsRes, categoriesRes] = await Promise.all([
        apiClient.get<BackendAdminPaginatedProducts>("/admin/products?limit=100"),
        apiClient.get<BackendCategoryView[]>("/admin/categories"),
      ]);
      const mapped = {
        products: productsRes.items.map(mapBackendProduct),
        categories: categoriesRes.map(mapBackendCategory),
      };
      menuActions.setCatalog(mapped);
      return mapped;
    }
    const [products, categories] = await Promise.all([
      menuService.listProducts(),
      menuService.listCategories(),
    ]);
    return {
      products: products.map((product) => {
        const state = adminProductStates.find((entry) => entry.productId === product.id);
        if (!state) return product;
        return {
          ...product,
          available: state.available,
          description: state.available ? product.description : (state.note ?? product.description),
        };
      }),
      categories: categories.map((category) => {
        const state = adminCategoryStates.find((entry) => entry.categoryId === category.id);
        return state ? { ...category, active: state.active } : category;
      }),
    };
  },
  validateProduct(draft: MenuProductDraft, categories: readonly Category[]): string | null {
    const price = Number(draft.price);
    if (!draft.name.trim() || draft.name.trim().length > 120) {
      return "Enter a product name of up to 120 characters.";
    }
    if (!categories.some((category) => category.id === draft.categoryId)) {
      return "Choose a valid category.";
    }
    if (
      !draft.price.trim() ||
      !Number.isFinite(price) ||
      price <= 0 ||
      price > 10000 ||
      Math.abs(price * 100 - Math.round(price * 100)) > 0.000001
    ) {
      return "Enter a price from ₹0.01 to ₹10,000 with at most two decimal places.";
    }
    if (!draft.description.trim() || draft.description.trim().length > 2000) {
      return "Enter a description of up to 2,000 characters.";
    }
    return null;
  },
  productFromDraft(
    draft: MenuProductDraft,
    categories: readonly Category[],
    existing: Product | null,
  ): Product {
    const changed = {
      name: draft.name.trim(),
      categoryId: draft.categoryId,
      price: Math.round(Number(draft.price) * 100) / 100,
      description: draft.description.trim(),
    };
    if (existing) return { ...existing, ...changed };
    const image =
      categories.find((category) => category.id === draft.categoryId)?.image ?? "smashBurger";
    return {
      ...changed,
      id: `demo-product-${crypto.randomUUID()}`,
      longDescription: changed.description,
      veg: false,
      image,
      gallery: [image],
      addOns: [],
      defaultNote: "Regular size",
      prepMinutes: 20,
      available: true,
      pairsWith: [],
    };
  },
  validateCategory(
    name: string,
    position: string,
    categories: readonly AdminCategory[],
    current: AdminCategory | null,
  ): string | null {
    const order = Number(position);
    if (!name.trim() || name.trim().length > 80)
      return "Enter a category name of up to 80 characters.";
    if (!Number.isInteger(order) || order < 1 || order > categories.length + (current ? 0 : 1))
      return "Enter a valid display order.";
    if (
      categories.some(
        (category) =>
          category.id !== current?.id &&
          category.name.trim().toLowerCase() === name.trim().toLowerCase(),
      )
    ) {
      return "A category with this name already exists.";
    }
    return null;
  },
  categoryFromDraft(name: string, active: boolean, existing: AdminCategory | null): AdminCategory {
    if (existing)
      return {
        ...existing,
        name: name.trim(),
        displayName: name.trim(),
        active,
      };
    return {
      id: `demo-category-${crypto.randomUUID()}`,
      name: name.trim(),
      displayName: name.trim(),
      active,
      image: "smashBurger",
      itemCount: 0,
    };
  },

  async createCategory(payload: {
    name: string;
    displayName?: string;
    description?: string;
    active?: boolean;
    displayOrder?: number;
  }): Promise<Category> {
    const raw = await apiClient.post<BackendCategoryView>("/admin/categories", payload);
    const mapped = mapBackendCategory(raw);
    const cur = menuStore.get();
    menuActions.setCatalog({ ...cur, categories: [...cur.categories, mapped] });
    return mapped;
  },
  async updateCategory(
    idOrSlug: string,
    payload: {
      name?: string;
      displayName?: string;
      description?: string;
      active?: boolean;
      displayOrder?: number;
    },
  ): Promise<Category> {
    const raw = await apiClient.patch<BackendCategoryView>(
      `/admin/categories/${encodeURIComponent(idOrSlug)}`,
      payload,
    );
    const mapped = mapBackendCategory(raw);
    const cur = menuStore.get();
    menuActions.setCatalog({
      ...cur,
      categories: cur.categories.map((c) =>
        c.id === mapped.id || c._id === mapped._id ? mapped : c,
      ),
    });
    return mapped;
  },
  async setCategoryStatus(idOrSlug: string, active: boolean): Promise<Category> {
    const raw = await apiClient.patch<BackendCategoryView>(
      `/admin/categories/${encodeURIComponent(idOrSlug)}/status`,
      { active },
    );
    return mapBackendCategory(raw);
  },
  async setCategoryOrder(idOrSlug: string, displayOrder: number): Promise<Category> {
    const raw = await apiClient.patch<BackendCategoryView>(
      `/admin/categories/${encodeURIComponent(idOrSlug)}/order`,
      { displayOrder },
    );
    return mapBackendCategory(raw);
  },
  async deleteCategory(idOrSlug: string): Promise<void> {
    await apiClient.delete(`/admin/categories/${encodeURIComponent(idOrSlug)}`);
  },

  async createProduct(payload: {
    name: string;
    categoryId: string;
    price: number;
    description: string;
    veg?: boolean;
    prepMinutes?: number;
    available?: boolean;
    featured?: boolean;
    badge?: string;
    image?: string;
    gallery?: string[];
    mediaAssets?: ProductMediaAsset[];
  }): Promise<Product> {
    const raw = await apiClient.post<BackendProductView>("/admin/products", payload);
    const mapped = mapBackendProduct(raw);
    const cur = menuStore.get();
    menuActions.setCatalog({ ...cur, products: [mapped, ...cur.products] });
    return mapped;
  },
  async updateProduct(
    idOrSlug: string,
    payload: {
      name?: string;
      categoryId?: string;
      price?: number;
      description?: string;
      veg?: boolean;
      prepMinutes?: number;
      available?: boolean;
      featured?: boolean;
      badge?: string;
    },
  ): Promise<Product> {
    const raw = await apiClient.patch<BackendProductView>(
      `/admin/products/${encodeURIComponent(idOrSlug)}`,
      payload,
    );
    const mapped = mapBackendProduct(raw);
    const cur = menuStore.get();
    menuActions.setCatalog({
      ...cur,
      products: cur.products.map((p) => (p.id === mapped.id || p._id === mapped._id ? mapped : p)),
    });
    return mapped;
  },
  async setProductAvailability(idOrSlug: string, available: boolean): Promise<Product> {
    const raw = await apiClient.patch<BackendProductView>(
      `/admin/products/${encodeURIComponent(idOrSlug)}/availability`,
      { available },
    );
    return mapBackendProduct(raw);
  },
  async deleteProduct(idOrSlug: string): Promise<void> {
    await apiClient.delete(`/admin/products/${encodeURIComponent(idOrSlug)}`);
  },
  async uploadProductImage(
    idOrSlug: string,
    file: File,
    options?: { role?: "primary" | "gallery"; replacePublicId?: string },
  ): Promise<Product> {
    const formData = new FormData();
    formData.append("file", file);
    if (options?.role) formData.append("role", options.role);
    if (options?.replacePublicId) formData.append("replacePublicId", options.replacePublicId);
    const raw = await apiClient.upload<BackendProductView>(
      `/admin/products/${encodeURIComponent(idOrSlug)}/images`,
      formData,
    );
    const mapped = mapBackendProduct(raw);
    const cur = menuStore.get();
    menuActions.setCatalog({
      ...cur,
      products: cur.products.map((p) => (p.id === mapped.id || p._id === mapped._id ? mapped : p)),
    });
    return mapped;
  },
  async deleteProductImage(idOrSlug: string, publicId: string): Promise<Product> {
    const raw = await apiClient.delete<BackendProductView>(
      `/admin/products/${encodeURIComponent(idOrSlug)}/images?publicId=${encodeURIComponent(publicId)}`,
    );
    const mapped = mapBackendProduct(raw);
    const cur = menuStore.get();
    menuActions.setCatalog({
      ...cur,
      products: cur.products.map((p) => (p.id === mapped.id || p._id === mapped._id ? mapped : p)),
    });
    return mapped;
  },
  async uploadDraftImage(
    file: File,
    options?: { subfolder?: string; publicId?: string },
  ): Promise<UploadedCloudinaryMedia> {
    const formData = new FormData();
    formData.append("file", file);
    if (options?.subfolder) formData.append("subfolder", options.subfolder);
    if (options?.publicId) formData.append("publicId", options.publicId);
    return apiClient.upload<UploadedCloudinaryMedia>("/admin/media/upload", formData);
  },
  async deleteDraftMedia(publicId: string): Promise<void> {
    await apiClient.delete(`/admin/media?publicId=${encodeURIComponent(publicId)}`);
  },
  async listProductAddOns(idOrSlug: string): Promise<{ groups: BackendAddOnGroupView[] }> {
    return apiClient.get<{ groups: BackendAddOnGroupView[] }>(
      `/admin/products/${encodeURIComponent(idOrSlug)}/addons`,
    );
  },
  async createAddOnGroup(
    idOrSlug: string,
    payload: {
      name: string;
      required?: boolean;
      minSelections?: number;
      maxSelections?: number;
    },
  ): Promise<BackendAddOnGroupView> {
    return apiClient.post<BackendAddOnGroupView>(
      `/admin/products/${encodeURIComponent(idOrSlug)}/addons/groups`,
      payload,
    );
  },
  async deleteAddOnGroup(groupId: string): Promise<void> {
    await apiClient.delete(`/admin/addons/groups/${encodeURIComponent(groupId)}`);
  },
  async createAddOnOption(
    groupId: string,
    payload: { name: string; shortName?: string; price: number; available?: boolean },
  ): Promise<BackendAddOnOptionView> {
    return apiClient.post<BackendAddOnOptionView>(
      `/admin/addons/groups/${encodeURIComponent(groupId)}/options`,
      payload,
    );
  },
  async toggleAddOnOptionAvailability(
    optionId: string,
    available: boolean,
  ): Promise<BackendAddOnOptionView> {
    return apiClient.patch<BackendAddOnOptionView>(
      `/admin/addons/options/${encodeURIComponent(optionId)}/availability`,
      { available },
    );
  },
  async deleteAddOnOption(optionId: string): Promise<void> {
    await apiClient.delete(`/admin/addons/options/${encodeURIComponent(optionId)}`);
  },
};
