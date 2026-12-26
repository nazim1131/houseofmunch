import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Icon } from "@/components/common/Icon";
import { resolveImageUrl } from "@/lib/images";
import { formatProductPrice } from "@/lib/pricing";
import { getProductAvailability } from "@/lib/availability";
import { useMenuCatalog } from "@/stores/menu-store";
import type { Category, Product } from "@/types";
import { cartActions } from "@/stores/cart-store";
import { favoritesActions, useFavoriteIds } from "@/stores/favorites-store";
import { usePublicSettings } from "@/services/public-settings-service";

function ClochePlaceholderIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 52" fill="none" className="w-16 h-13 text-[#C2A88B]">
      <path
        d="M24 10C24 7.5 26 6 26 4M32 9C32 6 34 4.5 34 2M40 10C40 7.5 42 6 42 4"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M10 38C10 25.8 19.8 17 32 17C44.2 17 54 25.8 54 38H10Z"
        fill="currentColor"
        fillOpacity="0.82"
      />
      <path d="M28 16.5C28 14.5 29.8 13 32 13C34.2 13 36 14.5 36 16.5" fill="currentColor" />
      <rect x="6" y="40" width="52" height="4.5" rx="2.25" fill="currentColor" />
    </svg>
  );
}

function NonVegDrumstickIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="w-3.5 h-3.5 shrink-0">
      <path
        d="M12.5 4.2a3.3 3.3 0 0 1 3.3 5.5l-4.2 4.2a2.2 2.2 0 0 1-3.1 0l-1.4-1.4a2.2 2.2 0 0 1 0-3.1l4.2-4.2c.35-.35.76-.68 1.2-1Z"
        fill="currentColor"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M7 13l-2.3 2.3M4 14.3a1.1 1.1 0 1 0 1.6 1.6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function resolveMenuPrimaryImage(product: Product): string {
  const direct = resolveImageUrl(product.image);
  if (direct) return direct;
  const primaryAsset = product.mediaAssets?.find((asset) => asset.isPrimary);
  if (primaryAsset) {
    return resolveImageUrl(primaryAsset.secureUrl || primaryAsset.url);
  }
  return "";
}

function CardImageStage({
  product,
  orderable,
  isMenuVariant,
}: {
  product: Product;
  orderable: boolean;
  isMenuVariant: boolean;
}) {
  const imageUrl = resolveMenuPrimaryImage(product);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [useContain, setUseContain] = useState(() => imageUrl.toLowerCase().includes(".png"));
  const imgRef = useRef<HTMLImageElement | null>(null);
  const showFallback = !imageUrl || failedUrl === imageUrl;

  useEffect(() => {
    setFailedUrl(null);
    setUseContain(imageUrl.toLowerCase().includes(".png"));
  }, [imageUrl]);

  useEffect(() => {
    const img = imgRef.current;
    if (!imageUrl || !img) return;
    if (img.complete) {
      if (img.naturalWidth === 0) {
        setFailedUrl(imageUrl);
      } else if (img.naturalHeight > img.naturalWidth * 1.15) {
        setUseContain(true);
      }
    }
  }, [imageUrl]);

  return (
    <div
      className={`relative w-full overflow-hidden ${
        isMenuVariant ? "h-48 sm:h-52 rounded-xl" : "h-44 rounded-lg"
      } ${
        showFallback
          ? "bg-gradient-to-b from-[#FFFDF7] to-[#FFECC7]"
          : "bg-light-surface-container/40"
      }${orderable ? "" : " opacity-60"}`}
    >
      {showFallback ? (
        <div
          role="img"
          aria-label={`${product.name} image coming soon`}
          className="w-full h-full flex flex-col items-center justify-center gap-1.5 px-4 pb-4 text-center"
        >
          <ClochePlaceholderIcon />
          <span className="font-label text-label-md text-light-on-surface">Image Coming Soon</span>
        </div>
      ) : (
        <img
          ref={imgRef}
          src={imageUrl}
          alt={product.name}
          width={400}
          height={224}
          loading="lazy"
          decoding="async"
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > img.naturalWidth * 1.15) {
              setUseContain(true);
            }
          }}
          onError={() => setFailedUrl(imageUrl)}
          className={`w-full h-full ${
            useContain ? "object-contain p-2" : "object-cover object-center"
          } transition-transform duration-state-change group-hover:scale-[1.03]`}
        />
      )}

      {!product.available ? (
        <span
          role="status"
          aria-label="Sold Out"
          className="absolute bottom-3 left-2.5 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-error text-on-error font-label text-label-sm font-bold tracking-wide shadow-sm uppercase"
        >
          SOLD OUT
        </span>
      ) : null}

      {/* Decorative Red & Yellow Curved Accent Along Bottom Edge of Image Area */}
      {isMenuVariant ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 400 28"
          fill="none"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-5 sm:h-6"
        >
          {showFallback ? (
            <>
              <path d="M0 10C95 26 215 24 400 8V28H0V10Z" fill="#F5B900" fillOpacity="0.9" />
              <path d="M0 17C120 28 280 28 400 13V28H0V17Z" fill="#FFD54F" fillOpacity="0.85" />
            </>
          ) : (
            <>
              <path d="M0 6C92 26 260 28 400 8V28H0V6Z" fill="#F5B900" />
              <path d="M0 12C82 28 190 28 272 22C332 17 372 12 400 16V28H0V12Z" fill="#C92E22" />
            </>
          )}
        </svg>
      ) : null}
    </div>
  );
}

/**
 * Customer-facing dish card used on the Menu page (`variant="menu"`) and Product Detail
 * pairings (`variant="pair"`). Preserves Admin-uploaded Cloudinary primary images, branded
 * fallback, local wishlist persistence, dietary markers, quantity controls, and Add to Cart.
 */
export function ProductCard({
  product: p,
  variant = "menu",
  description,
  categories: propCategories,
}: {
  product: Product;
  variant?: "menu" | "home" | "pair";
  description?: string;
  categories?: readonly Category[];
}) {
  const catalog = useMenuCatalog();
  const publicSettings = usePublicSettings();
  const storeClosed = publicSettings.availability
    ? !publicSettings.availability.storeOpen
    : publicSettings.status
      ? !publicSettings.status.storeOpen
      : false;
  const favoriteIds = useFavoriteIds();
  const [selectedQty, setSelectedQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const categories = propCategories ?? catalog.categories;
  const availability = getProductAvailability(p, categories);
  const isFavorite = favoriteIds.includes(p.id);
  const isMenu = variant === "menu";
  const home = variant === "home";
  const pair = variant === "pair";

  function handleToggleFavorite() {
    const added = favoritesActions.toggle(p.id);
    toast.success(
      added ? `Saved ${p.name} to favorites on this browser.` : `Removed ${p.name} from favorites.`,
    );
  }

  async function handleAdd() {
    if (busy || !availability.orderable) return;
    if (storeClosed) {
      toast.error(
        publicSettings.availability?.closedMessage ||
          "House Of Munch is currently closed. Ordering will resume when we reopen.",
      );
      return;
    }
    const requiredGroup = (p.addOnGroups ?? []).find(
      (g) => g.active !== false && (g.required || g.minSelect > 0),
    );
    if (requiredGroup) {
      toast.error(`Select required options for "${requiredGroup.name}" on the dish page.`);
      return;
    }
    setBusy(true);
    try {
      const effectiveCatalog =
        propCategories && catalog.categories.length === 0
          ? {
              categories: [...propCategories],
              products: catalog.products.length > 0 ? catalog.products : [p],
            }
          : catalog.products.length > 0
            ? catalog
            : { categories: [...categories], products: [p] };
      const res = await cartActions.addViaApi(p.id, [], selectedQty, effectiveCatalog);
      if (!res.ok) {
        if (res.reason) toast.error(res.reason);
        return;
      }
      toast.success(`Added ${selectedQty} × ${p.name} to cart.`);
      setSelectedQty(1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article
      className={
        home
          ? "rounded-2xl bg-light-surface-lowest p-gutter-lg shadow-lg flex flex-col justify-between gap-gutter-md h-full"
          : pair
            ? "rounded-xl bg-light-surface-lowest p-gutter-md shadow-sm flex flex-col justify-between gap-gutter-md h-full"
            : "menu-item group rounded-2xl bg-light-surface-lowest border border-light-outline-variant/60 p-3.5 shadow-sm hover:shadow-md transition-shadow duration-state-change flex flex-col justify-between gap-3 h-full"
      }
    >
      <div className="flex flex-col">
        {/* Top Image Stage with Wishlist (Top-Left) & Dietary Square Mark (Top-Right) */}
        <div className="relative">
          <Link
            to="/product/$productId"
            params={{ productId: p.id }}
            aria-label={`View ${p.name}`}
            className="block"
          >
            <CardImageStage product={p} orderable={availability.orderable} isMenuVariant={!pair} />
          </Link>

          {!pair ? (
            <button
              type="button"
              aria-pressed={isFavorite}
              aria-label={
                isFavorite ? `Remove ${p.name} from favorites` : `Save ${p.name} to favorites`
              }
              onClick={handleToggleFavorite}
              className="absolute top-2.5 left-2.5 z-10 w-9 h-9 rounded-full bg-light-surface-lowest shadow-sm border border-light-outline-variant/60 flex items-center justify-center text-primary-red hover:scale-105 transition-transform duration-state-change"
            >
              <Icon
                name="favorite"
                filled={isFavorite}
                solid={isFavorite}
                className="text-title-md"
              />
            </button>
          ) : null}

          {!pair ? (
            <span className="absolute top-2.5 right-2.5 z-10 w-6 h-6 rounded bg-light-surface-lowest shadow-sm border border-light-outline-variant/50 flex items-center justify-center">
              <span
                role="img"
                aria-label={p.veg ? "Vegetarian" : "Non-Vegetarian"}
                title={p.veg ? "Veg" : "Non-Veg"}
                className={`inline-flex items-center justify-center w-4 h-4 rounded-xs border-2 ${
                  p.veg ? "border-veg" : "border-non-veg"
                } shrink-0`}
              >
                <span className={`w-2 h-2 rounded-full ${p.veg ? "bg-veg" : "bg-non-veg"}`} />
              </span>
            </span>
          ) : null}
        </div>

        {/* Title & Veg / Non-Veg Badge */}
        <div className={`flex items-start justify-between gap-2 ${isMenu ? "mt-3.5" : "mt-3"}`}>
          <h3 className="font-title font-bold text-title-lg text-light-on-surface leading-snug min-w-0">
            <Link
              to="/product/$productId"
              params={{ productId: p.id }}
              className="hover:text-primary-red transition-colors duration-state-change"
            >
              {p.name}
            </Link>
          </h3>

          {!pair ? (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-label-sm shrink-0 border ${
                p.veg
                  ? "bg-veg/10 border-veg/25 text-veg"
                  : "bg-non-veg/10 border-non-veg/25 text-non-veg"
              }`}
            >
              {p.veg ? <Icon name="eco" className="text-body-sm" /> : <NonVegDrumstickIcon />}
              <span>{p.veg ? "Veg" : "Non-Veg"}</span>
            </span>
          ) : null}
        </div>

        {!availability.orderable ? (
          <p className="font-label text-label-sm text-error mt-1">{availability.reason}</p>
        ) : null}

        <p className="font-body text-body-sm text-light-on-surface-variant mt-1.5 leading-relaxed line-clamp-3">
          {description ?? p.description}
        </p>
      </div>

      {/* Footer: Bold Price | Quantity Pill | Deep Red Add to Cart */}
      <footer className="pt-3 border-t border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-2">
        <span className="font-title font-bold text-2xl text-primary-red tabular-nums shrink-0">
          {formatProductPrice(p)}
        </span>

        {!availability.orderable ? (
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="ml-auto px-gutter-md py-2 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-label text-label-sm cursor-not-allowed"
          >
            {!p.available ? "Sold Out" : "Unavailable"}
          </button>
        ) : pair ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAdd()}
            className="ml-auto px-gutter-md py-2 rounded-full bg-primary-red text-light-on-primary font-label text-label-sm disabled:opacity-60"
          >
            {busy ? "Adding..." : "Add to Cart"}
          </button>
        ) : (
          <div className="flex items-center gap-2 ml-auto">
            <span
              aria-hidden="true"
              className="hidden min-[380px]:block w-px h-7 bg-light-outline-variant shrink-0"
            />
            <div className="qty-control inline-flex items-center gap-1 px-1.5 py-1 rounded-full bg-light-surface border border-light-outline-variant">
              <button
                type="button"
                disabled={busy || selectedQty <= 1}
                aria-label={`Decrease quantity for ${p.name}`}
                onClick={() => setSelectedQty((q) => Math.max(1, q - 1))}
                className="w-7 h-7 rounded-full inline-flex items-center justify-center text-light-on-surface hover:bg-light-surface-container disabled:opacity-40"
              >
                <Icon name="remove" className="text-body-sm" />
              </button>
              <span
                aria-label={`Selected quantity for ${p.name}`}
                className="qty-val min-w-5 text-center font-label text-label-md text-light-on-surface tabular-nums"
              >
                {selectedQty}
              </span>
              <button
                type="button"
                disabled={busy || selectedQty >= 99}
                aria-label={`Increase quantity for ${p.name}`}
                onClick={() => setSelectedQty((q) => Math.min(99, q + 1))}
                className="w-7 h-7 rounded-full inline-flex items-center justify-center text-light-on-surface hover:bg-light-surface-container disabled:opacity-40"
              >
                <Icon name="add" className="text-body-sm" />
              </button>
            </div>

            <button
              type="button"
              disabled={busy || storeClosed}
              onClick={() => void handleAdd()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full bg-primary-red text-light-on-primary font-label text-label-sm sm:text-label-md shadow-sm hover:opacity-95 transition-opacity duration-state-change disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Icon name={storeClosed ? "schedule" : "shopping_cart"} className="text-body-md" />
              <span>{storeClosed ? "Store Closed" : busy ? "Adding..." : "Add to Cart"}</span>
            </button>
          </div>
        )}
      </footer>
    </article>
  );
}
