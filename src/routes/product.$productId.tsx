import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { resolveImageUrl, type MediaSource } from "@/lib/images";
import { formatMoney, formatProductPrice, isProductPriced } from "@/lib/pricing";
import { getProductAvailability } from "@/lib/availability";
import { menuService, findProduct, findCategory } from "@/services/menu-service";
import { shouldUseBackendApi } from "@/services/api";
import { publicHead, privateHead, SITE_ORIGIN } from "@/lib/seo";
import { useMenuCatalog } from "@/stores/menu-store";
import { cartActions } from "@/stores/cart-store";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { ProductCard } from "@/components/storefront/ProductCard";
import { SafeImage } from "@/components/common/SafeImage";
import { Icon } from "@/components/common/Icon";

export const Route = createFileRoute("/product/$productId")({
  head: ({ params }) => {
    const product = findProduct(params.productId);
    if (!product) {
      return privateHead(
        "Dish Not Found — House of Munch",
        "The requested dish was not found on the House of Munch menu.",
      );
    }
    const category = findCategory(product.categoryId);
    const title = `${product.name} — House of Munch`;
    const description =
      product.longDescription || product.description || "Explore the House of Munch menu.";
    return publicHead({
      title,
      description,
      path: `/product/${product.id}`,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_ORIGIN}/` },
            { "@type": "ListItem", position: 2, name: "Menu", item: `${SITE_ORIGIN}/menu` },
            {
              "@type": "ListItem",
              position: 3,
              name: product.name,
              item: `${SITE_ORIGIN}/product/${product.id}`,
            },
          ],
        },
        {
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.name,
          description,
          ...(category ? { category: category.name } : {}),
        },
      ],
    });
  },
  component: ProductPage,
});

function ProductPage() {
  const { productId } = Route.useParams();
  return <ProductDetails key={productId} productId={productId} />;
}

function ProductDetails({ productId }: { productId: string }) {
  const navigate = useNavigate();
  const catalog = useMenuCatalog();
  const cachedProduct =
    catalog.products.find(
      (p) => p.id === productId || p._id === productId || p.slug === productId,
    ) ?? findProduct(productId);
  const [fetchedProduct, setFetchedProduct] = useState<typeof cachedProduct>(undefined);
  const [loading, setLoading] = useState(() => !cachedProduct && shouldUseBackendApi());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [selectedImage, setSelectedImage] = useState<MediaSource | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [addOnIds, setAddOnIds] = useState<string[]>([]);

  const fetchedForRef = useRef<string | null>(null);
  const categoriesCountRef = useRef(catalog.categories.length);
  categoriesCountRef.current = catalog.categories.length;

  useEffect(() => {
    if (!shouldUseBackendApi()) return;
    if (fetchedForRef.current === productId) return;
    fetchedForRef.current = productId;
    let cancelled = false;
    setLoading(!cachedProduct);
    setLoadError(null);
    Promise.all([
      menuService.getProduct(productId),
      categoriesCountRef.current === 0
        ? menuService.listCategories()
        : Promise.resolve(catalog.categories),
    ])
      .then(([prod]) => {
        if (!cancelled) {
          setFetchedProduct(prod ?? undefined);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          fetchedForRef.current = null;
          setLoadError(err instanceof Error ? err.message : "Could not load dish details.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  const product = cachedProduct ?? fetchedProduct;

  if (loading && !product) {
    return (
      <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
        <StorefrontHeader active="menu" />
        <main className="flex-1 max-w-7xl mx-auto px-gutter-lg py-section-lg w-full">
          <h1 className="sr-only">Dish Details</h1>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl animate-pulse">
            <div className="lg:col-span-6 h-96 rounded-2xl bg-light-surface-container" />
            <div className="lg:col-span-6 h-96 rounded-2xl bg-light-surface-lowest" />
          </div>
        </main>
        <StorefrontFooter />
      </div>
    );
  }

  if (loadError && !product) {
    return (
      <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
        <StorefrontHeader active="menu" />
        <main className="flex-1 max-w-7xl mx-auto px-gutter-lg py-section-lg text-center">
          <h1 className="font-display text-display-md text-error">Could not load dish</h1>
          <p className="font-body text-body-lg text-light-on-surface-variant py-gutter-md">
            {loadError}
          </p>
          <Link
            to="/menu"
            className="px-gutter-xl py-gutter-md rounded-full bg-primary-red text-light-on-primary font-label text-label-lg"
          >
            Back to Menu
          </Link>
        </main>
        <StorefrontFooter />
      </div>
    );
  }

  if (!product)
    return (
      <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
        <StorefrontHeader active="menu" />
        <main className="flex-1 max-w-7xl mx-auto px-gutter-lg py-section-lg text-center">
          <h1 className="font-display text-display-md text-light-on-surface">Dish not found</h1>
          <p className="font-body text-body-lg text-light-on-surface-variant py-gutter-lg">
            This dish isn't on our menu. Find your next favorite instead.
          </p>
          <Link
            to="/menu"
            className="px-gutter-xl py-gutter-md rounded-full bg-primary-red text-light-on-primary font-label text-label-lg"
          >
            Explore Our Menu
          </Link>
        </main>
        <StorefrontFooter />
      </div>
    );

  const availability = getProductAvailability(product, catalog.categories);
  const category =
    catalog.categories.find(
      (c) => c.id === product.categoryId || c._id === product.categoryObjectId,
    ) ?? findCategory(product.categoryId);
  const galleryItems = Array.from(
    new Set([product.image, ...(product.gallery ?? [])].filter((item) => Boolean(item))),
  );
  const galleryImage =
    selectedImage && galleryItems.includes(selectedImage)
      ? selectedImage
      : (galleryItems[0] ?? product.image);
  const priced = isProductPriced(product);
  const total = priced
    ? quantity *
      (product.price +
        product.addOns.filter((a) => addOnIds.includes(a.id)).reduce((sum, a) => sum + a.price, 0))
    : 0;

  async function handleAddToCart() {
    if (!product || submitting || !availability.orderable) return;
    for (const group of (product.addOnGroups ?? []).filter((g) => g.active !== false)) {
      const optionIds = new Set(group.options.map((opt) => opt.id));
      const selectedCount = addOnIds.filter((id) => optionIds.has(id)).length;
      const minRequired = group.required ? Math.max(1, group.minSelect) : group.minSelect;
      if (selectedCount < minRequired) {
        toast.error(`Select at least ${minRequired} option(s) for "${group.name}".`);
        return;
      }
      if (group.maxSelect > 0 && selectedCount > group.maxSelect) {
        toast.error(`Select at most ${group.maxSelect} option(s) for "${group.name}".`);
        return;
      }
    }
    setSubmitting(true);
    try {
      const res = await cartActions.addViaApi(product.id, addOnIds, quantity, catalog);
      if (!res.ok) {
        toast.error(res.reason ?? "This item is currently unavailable.");
        return;
      }
      void navigate({ to: "/cart" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      {/* Shared Storefront Header */}
      <StorefrontHeader active="menu" />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 max-w-7xl mx-auto w-full px-gutter-lg py-section-sm flex flex-col gap-section-sm"
      >
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-gutter-sm font-body text-body-sm text-light-on-surface-variant"
        >
          <Link to="/menu" className="inline-flex items-center min-h-6 hover:text-light-primary">
            Menu
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            to="/menu"
            hash={product.categoryId}
            className="inline-flex items-center min-h-6 hover:text-light-primary"
          >
            {category?.name ?? product.categoryId}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-light-on-surface font-bold">{product.name}</span>
        </nav>
        {/* Product Split Layout */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          {/* Image Gallery */}
          <div className="lg:col-span-6 flex flex-col gap-gutter-md">
            <div className="rounded-2xl bg-light-surface-lowest p-gutter-sm shadow-lg overflow-hidden">
              <SafeImage
                id="main-product-img"
                src={resolveImageUrl(galleryImage)}
                alt={product.name}
                width={640}
                height={384}
                loading="eager"
                fetchPriority="high"
                className={`w-full h-80 sm:h-96 object-cover rounded-xl${availability.orderable ? "" : " opacity-60"}`}
              />
            </div>
            {galleryItems.length > 0 ? (
              <div className="grid grid-cols-3 gap-gutter-md">
                {galleryItems.map((image, index) => (
                  <button
                    key={`${image}-${index}`}
                    type="button"
                    onClick={() => setSelectedImage(image)}
                    aria-label={`View ${product.name} image ${index + 1}`}
                    aria-pressed={galleryImage === image}
                    className={`rounded-xl overflow-hidden ${galleryImage === image ? "border-2 border-primary-red" : "border border-light-outline-variant hover:border-primary-red"} p-gutter-xs bg-light-surface-lowest`}
                  >
                    <SafeImage
                      src={resolveImageUrl(image)}
                      alt={`${product.name} view ${index + 1}`}
                      width={160}
                      height={80}
                      loading="lazy"
                      className="w-full h-20 object-cover rounded-lg"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          {/* Product Info & Optional Add-ons */}
          <div className="lg:col-span-6 flex flex-col gap-gutter-lg bg-light-surface-lowest rounded-2xl p-gutter-xl shadow-md">
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-md">
                <span className="px-gutter-md py-gutter-xs rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm">
                  {product.badge ? `${product.badge} • ` : ""}
                  {product.prepMinutes} mins prep
                </span>
                {!product.available ? (
                  <span
                    role="status"
                    className="px-gutter-md py-gutter-xs rounded-full bg-error text-on-error font-label text-label-sm font-bold uppercase"
                  >
                    SOLD OUT
                  </span>
                ) : null}
                <span
                  className={`inline-flex items-center gap-gutter-xs font-label text-label-sm ${product.veg ? "text-veg" : "text-non-veg"}`}
                >
                  <span
                    className={`inline-flex items-center justify-center w-5 h-5 rounded-sm border-2 ${product.veg ? "border-veg" : "border-non-veg"}`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${product.veg ? "bg-veg" : "bg-non-veg"}`}
                    ></span>
                  </span>{" "}
                  {product.veg ? "Veg" : "Non-Veg"}
                </span>
              </div>
              <h1 className="font-display text-display-md-mobile md:text-display-md text-light-on-surface">
                {product.name}
              </h1>
              <p className="font-headline text-headline-md text-light-primary tabular-nums">
                {formatProductPrice(product)}
              </p>
              {!availability.orderable ? (
                <div
                  role="status"
                  className="p-gutter-md rounded-xl bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                >
                  {availability.reason} This dish cannot be added to your bag right now.
                </div>
              ) : null}
              <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
                {product.longDescription}
              </p>
            </div>
            {/* Optional Customization (Grouped when addOnGroups provided) */}
            {(product.addOnGroups && product.addOnGroups.length > 0) ||
            product.addOns.length > 0 ? (
              <div className="flex flex-col gap-gutter-md pt-gutter-md border-t border-light-outline-variant">
                <div className="flex items-center justify-between">
                  <h2 className="font-title text-title-md text-light-on-surface">Add-ons</h2>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    Customize
                  </span>
                </div>
                {product.addOnGroups && product.addOnGroups.length > 0 ? (
                  <div className="flex flex-col gap-gutter-md">
                    {product.addOnGroups.map((group) => {
                      const groupOptionIds = new Set(group.options.map((opt) => opt.id));
                      const selectedInGroup = addOnIds.filter((id) =>
                        groupOptionIds.has(id),
                      ).length;
                      const maxReached = group.maxSelect > 0 && selectedInGroup >= group.maxSelect;
                      return (
                        <div key={group.id} className="flex flex-col gap-gutter-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-label text-label-md text-light-on-surface">
                              {group.name}
                            </span>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {group.required
                                ? `Required (${group.minSelect}–${group.maxSelect})`
                                : `Optional (up to ${group.maxSelect})`}
                            </span>
                          </div>
                          <div className="flex flex-col gap-gutter-sm">
                            {group.options.map((addon) => {
                              const checked = addOnIds.includes(addon.id);
                              const disabled =
                                !availability.orderable ||
                                addon.available === false ||
                                (!checked && maxReached);
                              return (
                                <label
                                  key={addon.id}
                                  className="flex items-center justify-between p-gutter-md rounded-xl border border-light-outline-variant hover:bg-light-surface cursor-pointer"
                                >
                                  <span className="flex items-center gap-gutter-sm">
                                    <input
                                      type="checkbox"
                                      disabled={disabled}
                                      checked={checked}
                                      onChange={(e) => {
                                        if (
                                          e.target.checked &&
                                          group.maxSelect > 0 &&
                                          selectedInGroup >= group.maxSelect
                                        ) {
                                          toast.error(
                                            `Select at most ${group.maxSelect} option(s) for "${group.name}".`,
                                          );
                                          return;
                                        }
                                        setAddOnIds((ids) =>
                                          e.target.checked
                                            ? [...ids, addon.id]
                                            : ids.filter((id) => id !== addon.id),
                                        );
                                      }}
                                      className="rounded-sm border-light-outline text-light-primary focus:ring-light-primary"
                                    />
                                    <span className="font-body text-body-md text-light-on-surface">
                                      {addon.name}
                                      {addon.available === false ? " (Unavailable)" : ""}
                                    </span>
                                  </span>
                                  <span className="font-label text-label-lg text-light-on-surface tabular-nums">
                                    +{formatMoney(addon.price)}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-col gap-gutter-sm">
                    {product.addOns.map((addon) => (
                      <label
                        key={addon.id}
                        className="flex items-center justify-between p-gutter-md rounded-xl border border-light-outline-variant hover:bg-light-surface cursor-pointer"
                      >
                        <span className="flex items-center gap-gutter-sm">
                          <input
                            type="checkbox"
                            disabled={!availability.orderable || addon.available === false}
                            checked={addOnIds.includes(addon.id)}
                            onChange={(e) =>
                              setAddOnIds((ids) =>
                                e.target.checked
                                  ? [...ids, addon.id]
                                  : ids.filter((id) => id !== addon.id),
                              )
                            }
                            className="rounded-sm border-light-outline text-light-primary focus:ring-light-primary"
                          />
                          <span className="font-body text-body-md text-light-on-surface">
                            {addon.name}
                          </span>
                        </span>
                        <span className="font-label text-label-lg text-light-on-surface tabular-nums">
                          +{formatMoney(addon.price)}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
            {/* Quantity & Add to Cart */}
            <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-md border-t border-light-outline-variant">
              <div className="flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-full bg-light-surface-container">
                <button
                  type="button"
                  disabled={!availability.orderable}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-8 h-8 rounded-full bg-light-surface-lowest text-light-on-surface font-label text-label-lg disabled:opacity-50"
                >
                  -
                </button>
                <span
                  id="detail-qty"
                  className="font-label text-label-lg tabular-nums w-6 text-center"
                >
                  {quantity}
                </span>
                <button
                  type="button"
                  disabled={!availability.orderable}
                  onClick={() => setQuantity((q) => q + 1)}
                  aria-label="Increase quantity"
                  className="w-8 h-8 rounded-full bg-primary-red text-light-on-primary font-label text-label-lg disabled:opacity-50"
                >
                  +
                </button>
              </div>
              <button
                type="button"
                disabled={!availability.orderable || submitting}
                onClick={() => void handleAddToCart()}
                className="flex-1 inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-full bg-primary-red text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Icon name="shopping_bag" className="text-title-lg" />
                <span>
                  {submitting
                    ? "Adding..."
                    : availability.orderable
                      ? `Add to Cart • ${formatMoney(total)}`
                      : !product.available
                        ? "Sold Out"
                        : "Currently Unavailable"}
                </span>
              </button>
            </div>
          </div>
        </section>
        {/* Related Items */}
        <section className="flex flex-col gap-gutter-lg">
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
            Pairs Great With
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
            {product.pairsWith.map((id) => {
              const p = catalog.products.find((item) => item.id === id) ?? findProduct(id);
              return p ? (
                <ProductCard
                  key={p.id}
                  product={p}
                  variant="pair"
                  description={p.shortDescription ?? p.description}
                />
              ) : null;
            })}
          </div>
        </section>
      </main>
      <StorefrontFooter />
    </div>
  );
}
