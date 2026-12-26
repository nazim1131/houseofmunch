import { createFileRoute } from "@tanstack/react-router";
import { siteContentService } from "@/services/site-content-service";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { getProductAvailability } from "@/lib/availability";
import { isEligiblePublicProduct, productBelongsToCategory } from "@/lib/category-showcase";
import { Icon } from "@/components/common/Icon";
import { shouldUseBackendApi } from "@/services/api";
import { menuService } from "@/services/menu-service";
import { publicSettingsService, usePublicSettings } from "@/services/public-settings-service";
import { useMenuCatalog } from "@/stores/menu-store";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { MenuCategoryBar } from "@/components/storefront/MenuCategoryBar";
import { MenuHeroSection } from "@/components/storefront/MenuHeroSection";
import { ProductCard } from "@/components/storefront/ProductCard";
import type { Category, Product } from "@/types";

export const Route = createFileRoute("/menu")({
  head: () => siteContentService.head("menu"),
  component: MenuPage,
});

function MenuPage() {
  const apiMode = shouldUseBackendApi();
  const publicSettings = usePublicSettings();
  const storeAvailability = publicSettings.availability;
  const storeClosed = storeAvailability
    ? !storeAvailability.storeOpen
    : publicSettings.status
      ? !publicSettings.status.storeOpen
      : false;
  const catalog = useMenuCatalog();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtering, setFiltering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadingRef = useRef(false);
  const hasMountedFilterRef = useRef(false);
  const filterSeqRef = useRef(0);
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [veg, setVeg] = useState(false);

  const loadMenu = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const [loadedProducts, loadedCategories] = await Promise.all([
        menuService.listProducts(),
        menuService.listCategories(),
      ]);
      setProducts(loadedProducts);
      setCategories(loadedCategories);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load the menu. Please retry.");
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMenu();
    void publicSettingsService.getAvailability({ force: true });
    const update = () => setCategory(window.location.hash.slice(1) || "all");
    update();
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, [loadMenu]);

  useEffect(() => {
    if (!apiMode) return;
    const handleFocusRefresh = () => {
      void menuService
        .listProducts({
          ...(category !== "all" ? { category } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(veg ? { veg: true } : {}),
        })
        .then((nextProducts) => {
          setProducts(nextProducts);
        })
        .catch(() => {});
    };
    window.addEventListener("focus", handleFocusRefresh);
    return () => {
      window.removeEventListener("focus", handleFocusRefresh);
    };
  }, [apiMode, category, search, veg]);

  // In live API mode, sync category/search/veg filter queries with GET /api/v1/menu/products
  useEffect(() => {
    if (!apiMode) return;
    if (!hasMountedFilterRef.current) {
      hasMountedFilterRef.current = true;
      return;
    }

    const seq = ++filterSeqRef.current;
    const delayMs = search.trim() ? 220 : 0;
    const timer = window.setTimeout(() => {
      setFiltering(true);
      void menuService
        .listProducts({
          ...(category !== "all" ? { category } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(veg ? { veg: true } : {}),
        })
        .then((nextProducts) => {
          if (filterSeqRef.current === seq) {
            setProducts(nextProducts);
            setError(null);
          }
        })
        .catch((err) => {
          if (filterSeqRef.current === seq) {
            setError(err instanceof Error ? err.message : "Failed to filter menu items.");
          }
        })
        .finally(() => {
          if (filterSeqRef.current === seq) {
            setFiltering(false);
          }
        });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [apiMode, category, search, veg]);

  // Reflect live catalog toggles while preserving error/loading state and active backend filters
  const displayProducts = useMemo(() => {
    if (
      products.length > 0 &&
      catalog.products.length > 0 &&
      category === "all" &&
      !search.trim() &&
      !veg
    ) {
      return catalog.products;
    }
    return products;
  }, [products, catalog.products, category, search, veg]);

  const displayCategories = useMemo(() => {
    const base =
      categories.length > 0 && catalog.categories.length > 0 ? catalog.categories : categories;
    return [...base].sort((a, b) => (a.displayOrder ?? 1) - (b.displayOrder ?? 1));
  }, [categories, catalog.categories]);

  const selectedCategoryObj = useMemo(
    () =>
      category === "all"
        ? undefined
        : displayCategories.find(
            (c) => c.id === category || c.slug === category || c._id === category,
          ),
    [category, displayCategories],
  );

  const filtered = useMemo(() => {
    const query = search.toLowerCase().trim();
    return displayProducts
      .filter((p) => {
        if (apiMode && !isEligiblePublicProduct(p)) {
          return false;
        }
        if (category !== "all") {
          const matchesCat = selectedCategoryObj
            ? productBelongsToCategory(p, selectedCategoryObj)
            : p.categoryId === category || p.categoryObjectId === category;
          if (!matchesCat) return false;
        }
        if (veg && !p.veg) {
          return false;
        }
        if (query) {
          const haystack =
            `${p.name} ${p.description} ${p.shortDescription ?? ""} ${p.categoryName ?? ""}`.toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          Number(getProductAvailability(b, displayCategories).orderable) -
          Number(getProductAvailability(a, displayCategories).orderable),
      );
  }, [apiMode, category, displayCategories, displayProducts, search, selectedCategoryObj, veg]);

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      {/* Shared Storefront Header */}
      <StorefrontHeader active="menu" />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* Menu Hero Section — The Munch Collection */}
        <MenuHeroSection />

        {/* Category Pills, Horizontal Scroll Track, Search & Veg Only */}
        <MenuCategoryBar
          categories={displayCategories}
          selectedCategory={category}
          onSelectCategory={setCategory}
          search={search}
          onSearchChange={setSearch}
          vegOnly={veg}
          onVegOnlyChange={setVeg}
        />

        {/* Menu Grid */}
        <section className="py-section-sm">
          <div className="max-w-7xl mx-auto px-gutter-lg">
            {storeClosed ? (
              <div
                role="alert"
                className="mb-gutter-lg rounded-2xl border border-primary-red/30 bg-[#FFF7DB] px-gutter-lg py-gutter-md flex items-start gap-3 shadow-sm"
              >
                <Icon name="schedule" className="text-title-lg text-primary-red shrink-0 mt-0.5" />
                <div>
                  <p className="font-title text-title-sm text-[#2b1810] font-bold">
                    {storeAvailability?.closedMessage ||
                      "House Of Munch is currently closed. You can browse our menu and order when we reopen."}
                  </p>
                  {storeAvailability?.nextOpeningLabel ? (
                    <p className="font-body text-body-sm text-[#5c4b43] mt-0.5">
                      Next opening: {storeAvailability.nextOpeningLabel} ({storeAvailability.timezone})
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}
            {error ? (
              <div
                role="alert"
                className="rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-sm border border-error/30 text-center"
              >
                <Icon name="error" className="text-headline-lg text-error" />
                <h2 className="font-title text-title-lg text-light-on-surface mt-2">
                  Could not load menu
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant mt-1">{error}</p>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void loadMenu()}
                  className="mt-gutter-md px-gutter-lg py-gutter-sm rounded-full bg-primary-red text-light-on-primary font-label text-label-lg disabled:opacity-60"
                >
                  {loading ? "Retrying..." : "Retry"}
                </button>
              </div>
            ) : loading ? (
              <div
                role="status"
                aria-label="Loading menu"
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg"
              >
                {[1, 2, 3, 4, 5, 6].map((slot) => (
                  <div
                    key={slot}
                    className="rounded-2xl bg-light-surface-lowest p-gutter-md shadow-sm flex flex-col gap-gutter-md animate-pulse border border-light-outline-variant/50"
                  >
                    <div className="w-full h-48 rounded-xl bg-light-surface-container" />
                    <div className="h-5 w-2/3 rounded bg-light-surface-container" />
                    <div className="h-4 w-full rounded bg-light-surface-container" />
                    <div className="h-10 w-full rounded-full bg-light-surface-container mt-2" />
                  </div>
                ))}
              </div>
            ) : displayProducts.length === 0 && category === "all" && !search.trim() && !veg ? (
              <div
                role="status"
                className="rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-sm text-center"
              >
                <Icon name="restaurant_menu" className="text-headline-lg text-light-primary" />
                <h2 className="font-title text-title-lg text-light-on-surface mt-2">
                  No menu items available
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant mt-1">
                  The catalog is currently empty. Please check back later.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 mb-gutter-md">
                  <h2 className="sr-only">Available Dishes</h2>
                  {filtering ? (
                    <span
                      role="status"
                      className="font-label text-label-sm text-light-on-surface-variant"
                    >
                      Updating dishes...
                    </span>
                  ) : null}
                </div>
                <div
                  id="menu-grid"
                  className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch"
                >
                  {filtered.map((p) => (
                    <ProductCard key={p.id} product={p} categories={displayCategories} />
                  ))}
                </div>
                {filtered.length === 0 && (
                  <div
                    role="status"
                    className="rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-sm text-center"
                  >
                    <Icon name="search_off" className="text-headline-lg text-light-primary" />
                    <h2 className="font-title text-title-lg text-light-on-surface mt-2">
                      No dishes found
                    </h2>
                    <p className="font-body text-body-md text-light-on-surface-variant mt-1">
                      Try another search, dietary filter, or category.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        setVeg(false);
                        setCategory("all");
                      }}
                      className="mt-gutter-md px-gutter-lg py-gutter-sm rounded-full bg-primary-red text-light-on-primary font-label text-label-lg"
                    >
                      Clear filters
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </main>
      <StorefrontFooter />
    </div>
  );
}
