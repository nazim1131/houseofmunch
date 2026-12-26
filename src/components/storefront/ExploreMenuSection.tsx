import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/common/Icon";
import {
  getCategoryCardTone,
  getCategoryIconKey,
  resolveCategoryItemCount,
  resolveCategoryShowcaseImage,
  type CategoryIconKey,
} from "@/lib/category-showcase";
import type { Category, Product } from "@/types";

interface ExploreMenuSectionProps {
  categories: Category[];
  products: Product[];
  apiMode: boolean;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

function CategoryGlyph({
  kind,
  className = "w-5 h-5",
}: {
  kind: CategoryIconKey;
  className?: string;
}) {
  switch (kind) {
    case "bread":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
          <ellipse cx="12" cy="13" rx="8.5" ry="5.5" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M8 10.5l2 3M12 9.5l2 3M15.5 10.5l1.5 2.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case "pizza":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
          <path
            d="M5 19L12 4l8 13.5L5 19Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="11.5" cy="12" r="1.1" fill="currentColor" />
          <circle cx="14.5" cy="14.5" r="1.1" fill="currentColor" />
          <circle cx="9.5" cy="15.2" r="1" fill="currentColor" />
        </svg>
      );
    case "burger":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
          <path
            d="M5 11a7 5.5 0 0 1 14 0H5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M4.5 14h15M5 17h14a1.5 1.5 0 0 1-1.5 2h-11A1.5 1.5 0 0 1 5 17Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "fries":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
          <path
            d="M6.5 11l1.5 9h8l1.5-9h-11Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 11V6M12 11V4.5M15.5 11V6.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case "roll":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
          <path
            d="M7 17L16.5 7.5a2.8 2.8 0 0 1 4 4L11 21a2.8 2.8 0 0 1-4-4Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M11 13l2 2M14 10l2 2"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case "shake":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
          <path
            d="M8 9h8l-1.2 10.5H9.2L8 9Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M7 9c0-2 2.2-3.5 5-3.5S17 7 17 9M14.5 5.5L16.5 3"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case "meal":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
          <path
            d="M5 16a7 7 0 0 1 14 0H5ZM4 19h16M12 9V7"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "noodles":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
          <path
            d="M5 13h14a6.5 6.5 0 0 1-14 0Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M8 13V8M11.5 13V7M15 13V8.5M6 7l12 2.5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case "egg":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
          <path
            d="M12 4.5C8.9 4.5 6.5 9.2 6.5 13.5a5.5 5.5 0 0 0 11 0C17.5 9.2 15.1 4.5 12 4.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="14" r="2.3" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
    default:
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
          <circle cx="12" cy="12" r="7.5" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="3.5" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
  }
}

function CategoryStageVisual({
  src,
  alt,
  iconKey,
  isYellow,
}: {
  src: string;
  alt: string;
  iconKey: CategoryIconKey;
  isYellow: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const showFallback = !src || failedSrc === src;

  useEffect(() => {
    const img = imgRef.current;
    if (!src || !img) return;
    if (img.complete && img.naturalWidth === 0) {
      setFailedSrc((prev) => (prev === src ? prev : src));
    }
  }, [src]);

  if (showFallback) {
    return (
      <div
        role="img"
        aria-label={`${alt} category preview`}
        className="relative z-10 flex flex-col items-center justify-center gap-1.5 text-center px-2"
      >
        <span
          className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center shadow-sm ${
            isYellow
              ? "bg-light-surface-lowest/90 text-primary-red"
              : "bg-light-surface-lowest/95 text-primary-red"
          }`}
        >
          <CategoryGlyph kind={iconKey} className="w-7 h-7 sm:w-8 sm:h-8" />
        </span>
        <span
          className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
            isYellow
              ? "bg-light-on-secondary/15 text-light-on-secondary"
              : "bg-light-on-primary/20 text-light-on-primary"
          }`}
        >
          Photo Soon
        </span>
      </div>
    );
  }

  return (
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      width={320}
      height={160}
      loading="eager"
      decoding="async"
      onError={() => setFailedSrc((prev) => (prev === src ? prev : src))}
      className="relative z-10 w-full h-full object-contain drop-shadow-md group-hover:scale-105 transition-transform duration-state-change"
    />
  );
}

export function ExploreMenuSection({
  categories,
  products,
  apiMode,
  loading,
  error,
  onRetry,
}: ExploreMenuSectionProps) {
  return (
    <section
      aria-labelledby="explore-menu-heading"
      className="relative bg-light-surface pt-section-sm pb-16 sm:pb-20 md:pt-section-lg md:pb-24 overflow-hidden scroll-mt-20"
    >
      {/* Subtle Outer Food Line Doodles Behind Grid */}
      <svg
        aria-hidden="true"
        viewBox="0 0 56 56"
        fill="none"
        className="hidden xl:block pointer-events-none absolute top-44 left-5 w-12 h-12 text-light-outline/30 -rotate-12"
      >
        <path
          d="M12 24C12 16 19 11 28 11C37 11 44 16 44 24H12Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M10 29H46M11 34C14 37 18 32 22 35C26 38 30 32 34 35C38 38 42 33 45 34M12 39H44V42C44 44 41 46 28 46C15 46 12 44 12 42V39Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>

      <svg
        aria-hidden="true"
        viewBox="0 0 56 64"
        fill="none"
        className="hidden xl:block pointer-events-none absolute bottom-32 left-4 w-11 h-12 text-light-outline/30 rotate-12"
      >
        <path
          d="M14 28L18 54H38L42 28H14Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M17 28V14M23 28V9M29 28V11M35 28V10M40 28V16"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>

      <svg
        aria-hidden="true"
        viewBox="0 0 56 56"
        fill="none"
        className="hidden xl:block pointer-events-none absolute bottom-36 right-5 w-12 h-12 text-light-outline/30 -rotate-12"
      >
        <path
          d="M12 42L26 10L46 34L12 42Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="26" cy="24" r="2.5" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="33" cy="31" r="2.5" stroke="currentColor" strokeWidth="1.8" />
      </svg>

      <div className="relative z-10 max-w-7xl mx-auto px-gutter-lg">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md mb-gutter-xl">
          <div className="flex flex-col items-start">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm shadow-sm mb-2">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="w-4 h-4">
                <path
                  d="M6.5 14.5C4.6 14 3.5 12.2 3.8 10.3C4.1 8.5 5.8 7.3 7.6 7.5C8.5 5.7 10.2 4.8 12 4.8C13.8 4.8 15.5 5.7 16.4 7.5C18.2 7.3 19.9 8.5 20.2 10.3C20.5 12.2 19.4 14 17.5 14.5V19H6.5V14.5Z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <path d="M6.5 16.8H17.5" stroke="currentColor" strokeWidth="1.6" />
              </svg>
              <span>Our Menu</span>
            </span>

            <div className="relative inline-block">
              <svg
                aria-hidden="true"
                viewBox="0 0 36 32"
                fill="none"
                className="pointer-events-none absolute -top-2 -right-8 w-7 h-6 text-primary-yellow"
              >
                <path
                  d="M6 12L12 3M14 18L26 10M18 24L31 23"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </svg>
              <h2
                id="explore-menu-heading"
                className="font-display font-bold text-display-md-mobile md:text-display-md text-light-on-surface tracking-tight"
              >
                Explore Our <span className="text-primary-red">Menu</span>
              </h2>
            </div>

            <p className="font-body text-body-md sm:text-body-lg text-light-on-surface-variant mt-1.5">
              A delicious range of favourites, freshly prepared{" "}
              <span className="relative inline-block">
                just for you.
                <svg
                  aria-hidden="true"
                  viewBox="0 0 110 10"
                  fill="none"
                  className="absolute -bottom-1.5 left-0 w-full h-2 text-primary-red"
                >
                  <path
                    d="M2 7C32 2 76 2 108 5"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </p>
          </div>

          <Link
            to="/menu"
            className="inline-flex items-center gap-2 px-gutter-lg py-2.5 rounded-full border-2 border-primary-red text-primary-red bg-light-surface-lowest font-label text-label-md hover:bg-primary-red hover:text-light-on-primary transition-colors duration-state-change w-fit shrink-0 shadow-xs"
          >
            <span>View Full Menu</span>
            <Icon name="arrow_forward" className="text-title-md" />
          </Link>
        </div>

        {/* Category Grid States */}
        {error ? (
          <div
            role="alert"
            className="rounded-2xl bg-light-surface-lowest p-gutter-lg shadow-sm border border-error/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md"
          >
            <div>
              <h3 className="font-title text-title-md text-error">
                Unable to load menu categories
              </h3>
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
            aria-label="Loading menu categories"
            className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-gutter-lg"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((slot) => (
              <div
                key={slot}
                className="rounded-2xl bg-light-surface-lowest shadow-sm overflow-hidden flex flex-col animate-pulse"
              >
                <div className="w-full h-32 sm:h-40 bg-light-surface-container" />
                <div className="p-3 sm:p-4 flex items-center justify-between gap-2">
                  <div className="h-5 w-2/3 rounded bg-light-surface-container" />
                  <div className="w-8 h-8 rounded-full bg-light-surface-container" />
                </div>
              </div>
            ))}
          </div>
        ) : categories.length === 0 ? (
          <div
            role="status"
            className="rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-sm text-center"
          >
            <h3 className="font-title text-title-lg text-light-on-surface">
              No active categories available
            </h3>
            <p className="font-body text-body-md text-light-on-surface-variant mt-1">
              Our kitchen catalog is currently being updated. Check back shortly.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-gutter-lg items-stretch">
            {categories.map((category, index) => {
              const tone = getCategoryCardTone(index);
              const isYellow = tone === "yellow";
              const iconKey = getCategoryIconKey(category);
              const imageUrl = resolveCategoryShowcaseImage(category);
              const itemCount = resolveCategoryItemCount(category, products, apiMode);

              return (
                <Link
                  key={category.id}
                  to="/menu"
                  hash={category.id}
                  className="rounded-2xl bg-light-surface-lowest shadow-md hover:shadow-xl transition-all duration-state-change overflow-hidden flex flex-col h-full group border border-light-outline-variant/40"
                >
                  {/* Upper Colored Food Visual Area */}
                  <div
                    className={`relative h-32 sm:h-40 px-3 pt-2.5 pb-4 flex items-center justify-center overflow-hidden ${
                      isYellow ? "bg-primary-yellow" : "bg-primary-red"
                    }`}
                  >
                    {/* Subtle Playful Rays Inside Stage */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 36 28"
                      fill="none"
                      className={`pointer-events-none absolute top-2.5 right-4 w-7 h-5 ${
                        isYellow ? "text-light-on-primary/65" : "text-light-on-primary/55"
                      }`}
                    >
                      <path
                        d="M5 12L10 3M14 16L24 8M18 22L30 20"
                        stroke="currentColor"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                      />
                    </svg>

                    <CategoryStageVisual
                      src={imageUrl}
                      alt={category.displayName || category.name}
                      iconKey={iconKey}
                      isYellow={isYellow}
                    />

                    {/* Soft White Organic Curve Transition to Card Footer */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 320 26"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-4 sm:h-5 z-20"
                    >
                      <path
                        d="M0 14C78 2 162 24 238 14C275 9 302 8 320 12V26H0V14Z"
                        fill="#FFFFFF"
                      />
                    </svg>
                  </div>

                  {/* Lower White Information Area */}
                  <div className="bg-light-surface-lowest px-2.5 sm:px-4 pt-1.5 pb-3 sm:pb-4 flex items-center justify-between gap-1.5 sm:gap-2 flex-1">
                    <div className="flex items-center gap-2 sm:gap-2.5 flex-1 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`hidden sm:flex w-10 h-10 rounded-xl shrink-0 items-center justify-center ${
                          isYellow
                            ? "bg-light-secondary-container text-[#9A5B00]"
                            : "bg-light-primary-container text-primary-red"
                        }`}
                      >
                        <CategoryGlyph kind={iconKey} className="w-5 h-5" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-title font-bold text-[13px] sm:text-title-md text-light-on-surface leading-snug break-words">
                          {category.name}
                        </h3>
                        <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5 tabular-nums">
                          {itemCount} {itemCount === 1 ? "Item" : "Items"}
                        </p>
                      </div>
                    </div>

                    <span
                      aria-hidden="true"
                      className={`w-7 h-7 sm:w-9 sm:h-9 rounded-full shrink-0 flex items-center justify-center shadow-xs transition-transform duration-state-change group-hover:translate-x-0.5 ${
                        isYellow
                          ? "bg-primary-yellow text-light-on-secondary"
                          : "bg-primary-red text-light-on-primary"
                      }`}
                    >
                      <Icon name="arrow_forward" className="text-body-md sm:text-title-md" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Red Organic Wave Edge */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 w-full overflow-hidden leading-none">
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 72"
          fill="none"
          preserveAspectRatio="none"
          className="w-full h-8 sm:h-11 md:h-14 block"
        >
          <path d="M0 32C180 58 410 66 720 62C1040 58 1245 34 1440 8V72H0V32Z" fill="#C92E22" />
        </svg>
      </div>
    </section>
  );
}
