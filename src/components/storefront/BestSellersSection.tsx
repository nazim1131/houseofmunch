import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/common/Icon";
import { getProductAvailability } from "@/lib/availability";
import { resolveBestSellerImageCandidates, selectBestSellerProducts } from "@/lib/best-sellers";
import { formatProductPrice } from "@/lib/pricing";
import { cartActions } from "@/stores/cart-store";
import { favoritesActions, useFavoriteIds } from "@/stores/favorites-store";
import type { Category, Product } from "@/types";

interface BestSellersSectionProps {
  products: readonly Product[];
  categories: readonly Category[];
  title: string;
  subtitle: string;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

function BestSellerDishImage({ product }: { product: Product }) {
  const candidates = useMemo(() => resolveBestSellerImageCandidates(product), [product]);
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const activeUrl = candidates.find((url) => !failedUrls.includes(url)) ?? "";

  useEffect(() => {
    setFailedUrls([]);
  }, [candidates]);

  useEffect(() => {
    const img = imgRef.current;
    if (!activeUrl || !img) return;
    if (img.complete && img.naturalWidth === 0) {
      setFailedUrls((prev) => (prev.includes(activeUrl) ? prev : [...prev, activeUrl]));
    }
  }, [activeUrl]);

  if (!activeUrl) {
    return (
      <div
        role="img"
        aria-label={`${product.name} dish preview unavailable`}
        className="w-full h-full flex flex-col items-center justify-center gap-2 text-center px-4"
      >
        <span className="w-14 h-14 rounded-full bg-light-surface-lowest/90 shadow-sm flex items-center justify-center text-primary-red">
          <Icon name="restaurant" className="text-headline-sm" />
        </span>
        <span className="px-3 py-0.5 rounded-full bg-light-surface-lowest/85 text-light-on-surface-variant font-label text-label-sm">
          Dish Photo Soon
        </span>
      </div>
    );
  }

  return (
    <img
      ref={imgRef}
      src={activeUrl}
      alt={product.name}
      width={400}
      height={224}
      loading="eager"
      decoding="async"
      onError={() =>
        setFailedUrls((prev) => (prev.includes(activeUrl) ? prev : [...prev, activeUrl]))
      }
      className="w-full h-full object-contain drop-shadow-sm transition-transform duration-state-change group-hover:scale-[1.03]"
    />
  );
}

function BestSellerHeading({ title }: { title: string }) {
  const trimmed = title.trim();
  const displayTitle =
    trimmed.toLowerCase() === "kitchen best sellers" ? "Our Kitchen Best Sellers" : trimmed;
  const match = displayTitle.match(/^(.*?)(Best Sellers)(.*)$/i);

  if (!match) {
    return <>{displayTitle}</>;
  }

  return (
    <>
      {match[1]}
      <span className="text-primary-red whitespace-nowrap">{match[2]}</span>
      {match[3]}
    </>
  );
}

function BestSellerSubtitle({ subtitle }: { subtitle: string }) {
  const match = subtitle.match(/^(.*?)(cloud kitchen)(.*)$/i);
  if (!match) {
    return <>{subtitle}</>;
  }

  return (
    <>
      {match[1]}
      <span className="relative inline-block">
        {match[2]}
        <svg
          aria-hidden="true"
          viewBox="0 0 140 12"
          fill="none"
          className="pointer-events-none absolute left-0 -bottom-1.5 w-full h-2.5 text-primary-red"
          preserveAspectRatio="none"
        >
          <path
            d="M3 8.5C38 3 98 2.5 137 6.5"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      </span>
      {match[3]}
    </>
  );
}

function BestSellerCard({
  product,
  index,
  categories,
  allProducts,
  isFavorite,
  onToggleFavorite,
}: {
  product: Product;
  index: number;
  categories: readonly Category[];
  allProducts: readonly Product[];
  isFavorite: boolean;
  onToggleFavorite: (product: Product) => void;
}) {
  const [selectedQty, setSelectedQty] = useState(1);
  const [busy, setBusy] = useState(false);

  const isYellowAccent = index % 2 === 0;
  const availability = getProductAvailability(product, categories);
  const rankNumber = index + 1;

  async function handleAddToCart() {
    if (busy || !availability.orderable) return;
    setBusy(true);
    try {
      const catalog = {
        categories: [...categories],
        products: allProducts.length > 0 ? [...allProducts] : [product],
      };
      const res = await cartActions.addViaApi(product.id, [], selectedQty, catalog);
      if (!res.ok) {
        if (res.reason) toast.error(res.reason);
        return;
      }
      toast.success(`Added ${selectedQty} × ${product.name} to cart.`);
      setSelectedQty(1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article
      className={`rounded-2xl bg-light-surface-lowest shadow-lg hover:shadow-xl transition-shadow duration-state-change flex flex-col justify-between h-full overflow-hidden border border-b-4 group ${
        isYellowAccent
          ? "border-primary-yellow/60 border-b-primary-yellow"
          : "border-primary-red/45 border-b-primary-red"
      }`}
    >
      <div className="p-3.5 sm:p-4 flex-1 flex flex-col">
        {/* Top Product Visual Area + Overlays */}
        <div className="relative h-48 sm:h-52 rounded-xl bg-light-primary-container/50 overflow-hidden mb-3.5">
          <Link
            to="/product/$productId"
            params={{ productId: product.id }}
            aria-label={`View ${product.name}`}
            className="block w-full h-full p-2"
          >
            <BestSellerDishImage product={product} />
          </Link>

          {/* Top-left Highlight Order Pill Badge */}
          <span
            aria-label={`Featured highlight ${rankNumber}`}
            title="Featured kitchen highlight"
            className={`absolute top-2.5 left-2.5 z-10 inline-flex items-center px-3 py-1 rounded-full font-label text-label-sm shadow-sm -rotate-2 select-none ${
              isYellowAccent
                ? "bg-primary-yellow text-light-on-secondary"
                : "bg-primary-red text-light-on-primary"
            }`}
          >
            #{rankNumber} Best Seller
          </span>

          {/* Top-right Circular Favourite Toggle Button */}
          <button
            type="button"
            aria-pressed={isFavorite}
            aria-label={
              isFavorite
                ? `Remove ${product.name} from favorites`
                : `Save ${product.name} to favorites`
            }
            onClick={() => onToggleFavorite(product)}
            className="absolute top-2.5 right-2.5 z-10 w-9 h-9 rounded-full bg-light-surface-lowest shadow-md border border-light-outline-variant/40 flex items-center justify-center text-primary-red hover:scale-105 transition-transform duration-state-change"
          >
            <Icon
              name="favorite"
              filled={isFavorite}
              solid={isFavorite}
              className="text-title-md"
            />
          </button>
        </div>

        {/* Product Name & Veg/Non-Veg Indicator */}
        <div className="flex items-start justify-between gap-2.5">
          <h3 className="font-title font-bold text-title-md sm:text-title-lg text-light-on-surface leading-snug min-w-0">
            <Link
              to="/product/$productId"
              params={{ productId: product.id }}
              className="hover:text-primary-red transition-colors duration-state-change"
            >
              {product.name}
            </Link>
          </h3>

          <span
            role="img"
            aria-label={product.veg ? "Vegetarian" : "Non-Vegetarian"}
            title={product.veg ? "Veg" : "Non-Veg"}
            className={`mt-1 inline-flex items-center justify-center w-5 h-5 rounded-sm border-2 shrink-0 ${
              product.veg ? "border-veg" : "border-non-veg"
            }`}
          >
            <span className={`w-2.5 h-2.5 rounded-full ${product.veg ? "bg-veg" : "bg-non-veg"}`} />
          </span>
        </div>

        {/* Product Description */}
        <p className="font-body text-body-sm sm:text-body-md text-light-on-surface-variant mt-1.5 line-clamp-3">
          {product.description}
        </p>
      </div>

      {/* Divider + Bottom Action Row */}
      <footer className="px-3.5 sm:px-4 pb-3.5 sm:pb-4 pt-3 border-t border-light-outline-variant/60 flex items-center justify-between gap-2 flex-wrap">
        <span className="font-title font-bold text-title-lg sm:text-headline-sm text-light-on-surface tabular-nums">
          {formatProductPrice(product)}
        </span>

        <div className="flex items-center gap-2 ml-auto">
          {/* Cream Rounded Quantity Controls */}
          <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-light-surface-container border border-light-outline-variant/40">
            <button
              type="button"
              disabled={!availability.orderable || busy || selectedQty <= 1}
              aria-label={`Decrease quantity for ${product.name}`}
              onClick={() => setSelectedQty((q) => Math.max(1, q - 1))}
              className="w-7 h-7 rounded-full inline-flex items-center justify-center text-light-on-surface hover:bg-light-surface-lowest transition-colors disabled:opacity-40"
            >
              <Icon name="remove" className="text-body-md" />
            </button>
            <span
              aria-label={`Selected quantity for ${product.name}`}
              className="min-w-5 text-center font-label text-label-lg text-light-on-surface tabular-nums"
            >
              {selectedQty}
            </span>
            <button
              type="button"
              disabled={!availability.orderable || busy || selectedQty >= 99}
              aria-label={`Increase quantity for ${product.name}`}
              onClick={() => setSelectedQty((q) => Math.min(99, q + 1))}
              className="w-7 h-7 rounded-full inline-flex items-center justify-center text-primary-red hover:bg-light-surface-lowest transition-colors disabled:opacity-40"
            >
              <Icon name="add" className="text-body-md" />
            </button>
          </div>

          {/* Red Add to Cart Pill */}
          <button
            type="button"
            disabled={!availability.orderable || busy}
            onClick={() => void handleAddToCart()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary-red text-light-on-primary font-label text-label-md shadow-sm hover:opacity-95 transition-opacity duration-state-change disabled:opacity-60 whitespace-nowrap"
          >
            <Icon name="shopping_cart" className="text-body-md" />
            <span>{busy ? "Adding..." : "Add to Cart"}</span>
          </button>
        </div>
      </footer>
    </article>
  );
}

export function BestSellersSection({
  products,
  categories,
  title,
  subtitle,
  loading,
  error,
  onRetry,
}: BestSellersSectionProps) {
  const favoriteIds = useFavoriteIds();
  const bestSellers = useMemo(
    () => selectBestSellerProducts(products, categories, 3),
    [products, categories],
  );

  function handleToggleFavorite(product: Product) {
    const added = favoritesActions.toggle(product.id);
    toast.success(
      added
        ? `Saved ${product.name} to favorites on this browser.`
        : `Removed ${product.name} from favorites.`,
    );
  }

  return (
    <section
      id="best-sellers"
      aria-labelledby="best-sellers-heading"
      className="relative bg-light-surface pt-section-sm pb-16 sm:pb-20 md:pt-section-lg md:pb-24 overflow-hidden scroll-mt-20"
    >
      {/* Subtle Chef Hat Watermark Above Cards (Desktop/Tablet) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 72 64"
        fill="none"
        className="hidden md:block pointer-events-none absolute top-10 left-[58%] w-16 h-14 text-light-outline/30 -rotate-12"
      >
        <path
          d="M19 40C13 38 9 32 10 25C11 19 17 15 23 16C26 10 32 7 38 7C44 7 50 10 53 16C59 15 65 19 66 25C67 32 63 38 57 40V54H19V40Z"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M19 47H57" stroke="currentColor" strokeWidth="2" />
      </svg>

      {/* Left Edge Decorative Yellow Accent Strokes */}
      <svg
        aria-hidden="true"
        viewBox="0 0 32 28"
        fill="none"
        className="hidden xl:block pointer-events-none absolute top-44 left-5 w-7 h-6 text-primary-yellow"
      >
        <path
          d="M6 8L18 14M4 18L15 20"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>

      {/* Right Edge Decorative Red Accent Strokes */}
      <svg
        aria-hidden="true"
        viewBox="0 0 32 28"
        fill="none"
        className="hidden xl:block pointer-events-none absolute bottom-32 right-5 w-7 h-6 text-primary-red"
      >
        <path
          d="M12 10L24 6M14 20L26 18"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>

      <div className="relative z-10 max-w-7xl mx-auto px-gutter-lg">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md mb-gutter-xl">
          <div className="flex flex-col items-start">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm shadow-sm mb-2">
              <Icon
                name="local_fire_department"
                filled
                solid
                className="text-body-md text-primary-red"
              />
              <span>Kitchen Best Sellers</span>
            </span>

            <div className="relative inline-block">
              <svg
                aria-hidden="true"
                viewBox="0 0 36 32"
                fill="none"
                className="pointer-events-none absolute -top-2.5 -right-8 w-7 h-6 text-primary-yellow"
              >
                <path
                  d="M6 12L12 3M14 18L26 10M18 24L31 23"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </svg>
              <h2
                id="best-sellers-heading"
                className="font-display font-bold text-display-md-mobile md:text-display-md text-light-on-surface tracking-tight"
              >
                <BestSellerHeading title={title} />
              </h2>
            </div>

            <p className="font-body text-body-md sm:text-body-lg text-light-on-surface-variant mt-1.5">
              <BestSellerSubtitle subtitle={subtitle} />
            </p>
          </div>

          <Link
            to="/menu"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary-red text-light-on-primary font-label text-label-lg w-fit shrink-0 shadow-sm hover:opacity-95 transition-opacity duration-state-change"
          >
            <Icon name="crown" filled solid className="text-body-lg text-primary-yellow" />
            <span>Order Best Sellers</span>
            <Icon name="arrow_forward" className="text-title-md" />
          </Link>
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-2xl bg-light-surface-lowest p-gutter-lg shadow-sm border border-error/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md"
          >
            <div>
              <h3 className="font-title text-title-md text-error">Unable to load best sellers</h3>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-1">{error}</p>
            </div>
            <button
              type="button"
              onClick={onRetry}
              disabled={loading}
              className="px-gutter-lg py-gutter-sm rounded-full bg-primary-red text-light-on-primary font-label text-label-md shrink-0 disabled:opacity-60"
            >
              {loading ? "Retrying..." : "Retry"}
            </button>
          </div>
        ) : loading ? (
          <div
            role="status"
            aria-label="Loading best sellers"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg"
          >
            {[1, 2, 3].map((slot) => (
              <div
                key={slot}
                className="rounded-2xl bg-light-surface-lowest p-4 shadow-md flex flex-col gap-gutter-md animate-pulse border border-light-outline-variant/40"
              >
                <div className="w-full h-48 rounded-xl bg-light-surface-container" />
                <div className="h-5 w-2/3 rounded bg-light-surface-container" />
                <div className="h-4 w-full rounded bg-light-surface-container" />
                <div className="h-9 w-full rounded-full bg-light-surface-container mt-2" />
              </div>
            ))}
          </div>
        ) : bestSellers.length === 0 ? (
          <div
            role="status"
            className="rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-sm text-center"
          >
            <h3 className="font-title text-title-lg text-light-on-surface">
              No best sellers available right now
            </h3>
            <p className="font-body text-body-md text-light-on-surface-variant mt-1">
              Browse the full menu to see what is cooking today.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch">
            {bestSellers.map((product, index) => (
              <BestSellerCard
                key={product.id}
                product={product}
                index={index}
                categories={categories}
                allProducts={products}
                isFavorite={favoriteIds.includes(product.id)}
                onToggleFavorite={handleToggleFavorite}
              />
            ))}
          </div>
        )}
      </div>

      {/* Bottom Red Organic Wave Edge Flowing Into Next Section */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 w-full overflow-hidden leading-none">
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 72"
          fill="none"
          preserveAspectRatio="none"
          className="w-full h-8 sm:h-11 md:h-14 block"
        >
          <path d="M0 44C215 12 455 12 745 50C985 80 1225 78 1440 24V72H0V44Z" fill="#D32F2F" />
        </svg>
      </div>
    </section>
  );
}
