import type { CategoryView, ProductView } from "@/types/api";

export interface ProductCategoryGroup {
  categoryId: string;
  categoryName: string;
  displayOrder: number;
  products: ProductView[];
}

export function groupProductsByCategory(
  products: ProductView[],
  categories: CategoryView[],
  options: { categorySlugOrId?: string; search?: string } = {},
): ProductCategoryGroup[] {
  const categoryMap = new Map<string, CategoryView>();
  for (const cat of categories) {
    categoryMap.set(cat.id, cat);
    categoryMap.set(cat._id, cat);
    categoryMap.set(cat.slug, cat);
  }

  const normalizedSearch = options.search?.trim().toLowerCase() ?? "";
  const selectedCategory = options.categorySlugOrId?.trim() ?? "";

  const filtered = products.filter((product) => {
    if (selectedCategory && selectedCategory !== "ALL") {
      const matchesCat =
        product.categoryId === selectedCategory ||
        product.categoryObjectId === selectedCategory;
      if (!matchesCat) return false;
    }
    if (normalizedSearch) {
      const nameMatch = product.name.toLowerCase().includes(normalizedSearch);
      const catMatch = (product.categoryName ?? "").toLowerCase().includes(normalizedSearch);
      if (!nameMatch && !catMatch) return false;
    }
    return true;
  });

  const groups = new Map<string, ProductCategoryGroup>();

  for (const product of filtered) {
    const matchedCategory =
      categoryMap.get(product.categoryObjectId) ?? categoryMap.get(product.categoryId);
    const key = matchedCategory?.id ?? product.categoryObjectId ?? product.categoryId ?? "uncategorized";
    const categoryName =
      matchedCategory?.displayName ||
      matchedCategory?.name ||
      product.categoryName ||
      "Other Items";
    const displayOrder = matchedCategory?.displayOrder ?? 9999;

    const existing = groups.get(key);
    if (existing) {
      existing.products.push(product);
    } else {
      groups.set(key, {
        categoryId: key,
        categoryName,
        displayOrder,
        products: [product],
      });
    }
  }

  const sortedGroups = Array.from(groups.values()).sort(
    (a, b) => a.displayOrder - b.displayOrder || a.categoryName.localeCompare(b.categoryName),
  );

  for (const group of sortedGroups) {
    group.products.sort(
      (a, b) => (a.displayOrder ?? 9999) - (b.displayOrder ?? 9999) || a.name.localeCompare(b.name),
    );
  }

  return sortedGroups;
}
