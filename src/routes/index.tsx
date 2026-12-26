import { createFileRoute, Link } from "@tanstack/react-router";
import { siteContentService } from "@/services/site-content-service";
import { useState, useEffect, useCallback, useRef } from "react";
import { shouldUseBackendApi } from "@/services/api";
import { menuService } from "@/services/menu-service";
import { SafeImage } from "@/components/common/SafeImage";
import { Icon } from "@/components/common/Icon";
import { publicSettingsService, usePublicSettings } from "@/services/public-settings-service";
import { formatKitchenAddress, isStoreOpenNow } from "@/lib/store-hours";
import { BestSellersSection } from "@/components/storefront/BestSellersSection";
import { ExploreMenuSection } from "@/components/storefront/ExploreMenuSection";
import { InsideKitchenSection } from "@/components/storefront/InsideKitchenSection";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { images } from "@/lib/images";
import type { Category, Product } from "@/types";
import { storefrontHomeService } from "@/services/storefront-home-service";
export const Route = createFileRoute("/")({
  head: () => siteContentService.head("home"),
  component: HomePage,
});
function HomePage() {
  const apiMode = shouldUseBackendApi();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const publicSettingsState = usePublicSettings();
  const publicStatus = publicSettingsState.status;
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const loadingCatalogRef = useRef(false);
  const content = storefrontHomeService.getContent();
  const site = siteContentService.getHome();
  const contact = siteContentService.getContact();

  const loadCatalog = useCallback(async () => {
    if (loadingCatalogRef.current) return;
    loadingCatalogRef.current = true;
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [loadedCategories, loadedProducts] = await Promise.all([
        menuService.listCategories(),
        menuService.listProducts(),
      ]);
      setCategories(loadedCategories);
      setProducts(loadedProducts);
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : "Unable to load menu highlights right now.",
      );
    } finally {
      loadingCatalogRef.current = false;
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    if (apiMode) {
      void publicSettingsService.getStatus({ force: true }).catch(() => null);
    }
  }, [apiMode, loadCatalog]);

  const activeCategories = categories.filter((c) => c.active);
  const heroQuotes =
    "quotes" in site.hero && Array.isArray(site.hero.quotes) && site.hero.quotes.length >= 2
      ? site.hero.quotes
      : ["Freshly Made, Always Delicious.", "Burgers That Hit Different."];
  const heroTitleLines =
    site.hero.title.trim() === "Order Your Favorites."
      ? (["Order Your", "Favorites."] as const)
      : ([site.hero.title] as const);
  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <StorefrontHeader active="home" />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* Hero Section: Asymmetrical Red & Yellow Split */}
        {site.sections.hero ? (
          <section
            aria-label="Featured promotion"
            className="relative bg-primary-red overflow-hidden"
          >
            {/* Desktop Organic Yellow Curved Backdrop */}
            <svg
              aria-hidden="true"
              viewBox="0 0 1440 560"
              preserveAspectRatio="none"
              className="hidden lg:block pointer-events-none absolute inset-0 w-full h-full"
            >
              <path
                d="M1440 0H1360C1215 12 1085 118 978 242C882 352 748 362 644 434C572 484 532 532 512 560H1440V0Z"
                fill="#F5B900"
              />
            </svg>

            {/* Mobile / Tablet Curved Yellow Lower Backdrop */}
            <svg
              aria-hidden="true"
              viewBox="0 0 800 420"
              preserveAspectRatio="none"
              className="lg:hidden pointer-events-none absolute inset-x-0 bottom-0 w-full h-[54%]"
            >
              <path
                d="M800 18C610 18 465 118 285 168C148 206 58 248 0 302V420H800V18Z"
                fill="#F5B900"
              />
            </svg>

            {/* Subtle Decorative White & Yellow Line Doodles */}
            <svg
              aria-hidden="true"
              viewBox="0 0 56 56"
              fill="none"
              className="hidden xl:block pointer-events-none absolute top-16 left-5 w-11 h-11 text-light-on-primary/70 -rotate-12"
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
                strokeLinejoin="round"
              />
            </svg>

            <svg
              aria-hidden="true"
              viewBox="0 0 56 64"
              fill="none"
              className="hidden xl:block pointer-events-none absolute bottom-16 left-4 w-11 h-12 text-primary-yellow/80 -rotate-12"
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
              viewBox="0 0 56 48"
              fill="none"
              className="hidden lg:block pointer-events-none absolute top-12 left-[41%] w-11 h-9 text-light-on-primary/70 rotate-[26deg]"
            >
              <path
                d="M10 38L8 16L20 25L28 11L36 25L48 16L46 38H10Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="8" cy="13" r="2" fill="currentColor" />
              <circle cx="28" cy="8" r="2" fill="currentColor" />
              <circle cx="48" cy="13" r="2" fill="currentColor" />
            </svg>

            <svg
              aria-hidden="true"
              viewBox="0 0 56 56"
              fill="none"
              className="hidden lg:block pointer-events-none absolute top-[48%] left-[39%] w-10 h-10 text-light-on-primary/70 -rotate-12"
            >
              <path
                d="M12 42L26 10L46 34L12 42Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="26" cy="24" r="2.5" stroke="currentColor" strokeWidth="1.8" />
              <circle cx="33" cy="31" r="2.5" stroke="currentColor" strokeWidth="1.8" />
              <circle cx="21" cy="34" r="2" stroke="currentColor" strokeWidth="1.8" />
            </svg>

            <div className="relative z-10 max-w-7xl mx-auto px-gutter-lg pt-8 pb-14 sm:pt-10 sm:pb-20 lg:pt-12 lg:pb-24 grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg lg:gap-gutter-xl items-center">
              {/* Hero Left Content */}
              <div className="lg:col-span-6 flex flex-col items-start gap-gutter-md text-light-on-primary">
                <span className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm shadow-sm">
                  {site.hero.badge}
                </span>

                <div className="relative inline-block">
                  {/* Small Yellow Splash Strokes Top-Right of Heading */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 36 32"
                    fill="none"
                    className="pointer-events-none absolute -top-1 -right-4 sm:-right-6 w-7 h-6 text-primary-yellow"
                  >
                    <path
                      d="M6 12L12 3M14 18L26 10M18 24L31 23"
                      stroke="currentColor"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                  </svg>

                  <h1 className="font-display font-bold text-display-lg-mobile sm:text-[50px] lg:text-[58px] leading-[1.05] text-light-on-primary tracking-tight">
                    {heroTitleLines.map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                  </h1>

                  {/* Yellow Curved Brush Underline */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 310 18"
                    fill="none"
                    className="mt-1.5 w-52 sm:w-64 h-3.5 text-primary-yellow"
                  >
                    <path
                      d="M4 13C82 4 218 3 306 10"
                      stroke="currentColor"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>

                <p className="font-body text-body-md sm:text-body-lg text-light-on-primary/95 max-w-md leading-relaxed text-pretty">
                  {site.hero.description}
                </p>

                <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-xs">
                  <Link
                    to="/menu"
                    className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-lg shadow-lg hover:opacity-95 active:scale-95 transition-transform duration-state-change"
                  >
                    <span>Order Now</span>
                    <Icon name="arrow_forward" className="text-title-lg" />
                  </Link>
                  <a
                    href="#best-sellers"
                    className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-full bg-light-surface-lowest text-light-on-surface font-label text-label-lg shadow-md hover:bg-light-surface transition-colors duration-state-change"
                  >
                    <span>See Best Sellers</span>
                  </a>
                </div>
              </div>

              {/* Hero Right Visual: Floating Exploded Burger Slot + Floating Quote Cards */}
              <div className="lg:col-span-6 relative flex flex-col items-center justify-center pt-2 lg:pt-0">
                <div className="relative w-full max-w-[480px] flex flex-col items-center">
                  {/* Small Yellow Splash Strokes Top-Right of Burger */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 44 40"
                    fill="none"
                    className="pointer-events-none absolute -top-1 right-6 sm:right-10 w-9 h-8 text-primary-yellow z-10"
                  >
                    <path
                      d="M8 14L14 3M18 21L30 11M23 29L39 27"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </svg>

                  {/* Top Floating Quote Card */}
                  <aside
                    aria-label="Kitchen promise highlight"
                    className="z-20 self-start mb-3 sm:mb-0 sm:absolute sm:top-2 sm:-left-6 rounded-[26px] bg-light-surface-lowest shadow-xl px-4 py-2.5 flex items-center gap-3 max-w-[238px]"
                  >
                    <span
                      aria-hidden="true"
                      className="w-10 h-10 rounded-xl bg-light-primary-container text-primary-red flex items-center justify-center shrink-0"
                    >
                      <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
                        <path d="M9.8 6.5H5.2A1.7 1.7 0 0 0 3.5 8.2v4.6a1.7 1.7 0 0 0 1.7 1.7h2.4c-.1 1.6-.9 2.7-2.6 3.5l1.1 1.9c3.1-1.3 4.8-3.8 4.8-7.4V8.2a1.7 1.7 0 0 0-1.1-1.7Zm10 0h-4.6a1.7 1.7 0 0 0-1.7 1.7v4.6a1.7 1.7 0 0 0 1.7 1.7h2.4c-.1 1.6-.9 2.7-2.6 3.5l1.1 1.9c3.1-1.3 4.8-3.8 4.8-7.4V8.2a1.7 1.7 0 0 0-1.1-1.7Z" />
                      </svg>
                    </span>
                    <p className="font-title text-title-sm text-light-on-surface leading-snug">
                      {heroQuotes[0]}
                    </p>
                  </aside>

                  {/* Official Floating Exploded Burger Visual */}
                  <div className="relative z-10 w-full flex items-center justify-center lg:translate-x-2">
                    <SafeImage
                      src={images.heroBurger}
                      alt="House of Munch floating signature burger"
                      fallbackLabel="House of Munch signature burger"
                      width={1312}
                      height={1199}
                      loading="eager"
                      fetchPriority="high"
                      className="w-full max-w-[340px] sm:max-w-[430px] lg:max-w-[460px] h-auto max-h-[340px] sm:max-h-[410px] object-contain drop-shadow-2xl select-none"
                    />
                  </div>

                  {/* Bottom Floating Quote Card */}
                  <aside
                    aria-label="Burger quality highlight"
                    className="z-20 self-end mt-3 sm:mt-0 sm:absolute sm:bottom-2 sm:right-0 rounded-[26px] bg-light-surface-lowest shadow-xl px-4 py-2.5 flex items-center gap-3 max-w-[232px]"
                  >
                    <span
                      aria-hidden="true"
                      className="w-10 h-10 rounded-xl bg-light-primary-container text-primary-red flex items-center justify-center shrink-0"
                    >
                      <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
                        <path d="M9.8 6.5H5.2A1.7 1.7 0 0 0 3.5 8.2v4.6a1.7 1.7 0 0 0 1.7 1.7h2.4c-.1 1.6-.9 2.7-2.6 3.5l1.1 1.9c3.1-1.3 4.8-3.8 4.8-7.4V8.2a1.7 1.7 0 0 0-1.1-1.7Zm10 0h-4.6a1.7 1.7 0 0 0-1.7 1.7v4.6a1.7 1.7 0 0 0 1.7 1.7h2.4c-.1 1.6-.9 2.7-2.6 3.5l1.1 1.9c3.1-1.3 4.8-3.8 4.8-7.4V8.2a1.7 1.7 0 0 0-1.1-1.7Z" />
                      </svg>
                    </span>
                    <p className="font-title text-title-sm text-light-on-surface leading-snug">
                      {heroQuotes[1]}
                    </p>
                  </aside>
                </div>
              </div>
            </div>

            {/* Bottom Cream Organic Wave Transition */}
            <div className="relative z-10 w-full overflow-hidden leading-none pointer-events-none">
              <svg
                aria-hidden="true"
                viewBox="0 0 1440 72"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-full h-10 sm:h-14 md:h-16 block"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 44C215 12 455 12 745 50C985 80 1225 78 1440 68V72H0V44Z"
                  fill="#FFF9ED"
                />
              </svg>
            </div>
          </section>
        ) : null}
        {/* Explore Our Menu (Categories) */}
        {site.sections.categories ? (
          <ExploreMenuSection
            categories={activeCategories}
            products={products}
            apiMode={apiMode}
            loading={catalogLoading}
            error={catalogError}
            onRetry={() => void loadCatalog()}
          />
        ) : null}
        {/* Our Kitchen Best Sellers */}
        {site.sections.bestSellers ? (
          <BestSellersSection
            products={products}
            categories={activeCategories}
            title={site.bestSellers.title}
            subtitle={site.bestSellers.subtitle}
            loading={catalogLoading}
            error={catalogError}
            onRetry={() => void loadCatalog()}
          />
        ) : null}
        {/* Inside House of Munch Brand Story Section */}
        {site.sections.about ? (
          <InsideKitchenSection
            badge={site.about.badge}
            title={site.about.title}
            body={site.about.body}
            imageAlt={site.about.imageAlt}
            features={site.about.features}
          />
        ) : null}
        {/* Customer Testimonials */}
        {!apiMode && site.sections.testimonials ? (
          <section className="bg-light-surface py-section-lg">
            <div className="max-w-7xl mx-auto px-gutter-lg">
              <div className="text-center max-w-2xl mx-auto mb-gutter-xl">
                <h2 className="font-display text-display-md-mobile md:text-display-md text-light-on-surface">
                  {site.testimonials.title}
                </h2>
                <p className="font-body text-body-lg text-light-on-surface-variant mt-gutter-xs">
                  {site.testimonials.subtitle}
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
                {content.testimonials.map((t) => (
                  <article
                    key={t.name}
                    className="rounded-2xl bg-light-surface-lowest p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md h-full"
                  >
                    <p className="font-body text-body-md text-light-on-surface text-pretty">
                      {t.quote}
                    </p>
                    <div className="flex items-center justify-between pt-gutter-sm border-t border-light-outline-variant">
                      <span className="font-title text-title-md text-light-on-surface">
                        {t.name}
                      </span>
                      <span className="font-label text-label-sm text-light-on-secondary bg-primary-yellow px-gutter-sm py-gutter-xs rounded-full">
                        {t.rating}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        ) : null}
        {/* Contact & Location Section */}
        {site.sections.kitchen ? (
          <section id="contact" className="bg-light-surface-container py-section-sm">
            <div className="max-w-7xl mx-auto px-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-gutter-xl items-center">
              <div className="flex flex-col gap-gutter-sm">
                <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
                  {site.kitchen.title}
                </h2>
                {apiMode ? (
                  publicSettingsState.loading && !publicStatus ? (
                    <p
                      role="status"
                      className="font-body text-body-md text-light-on-surface-variant"
                    >
                      Loading kitchen hours and contact details...
                    </p>
                  ) : publicStatus ? (
                    (() => {
                      const kitchenAddress = formatKitchenAddress(publicStatus);
                      const hasHours = Boolean(
                        publicStatus.openingTime?.trim() && publicStatus.closingTime?.trim(),
                      );
                      const openNow = isStoreOpenNow(publicStatus);
                      const statusLabel = openNow ? "Kitchen Open Now" : "Kitchen Closed";
                      const supportEmail = publicStatus.supportEmail?.trim() ?? "";
                      const supportPhone = publicStatus.supportPhone?.trim() ?? "";
                      const supportParts = [supportEmail, supportPhone].filter(Boolean);
                      return (
                        <>
                          <p className="font-body text-body-md text-light-on-surface-variant">
                            {kitchenAddress || "Kitchen address coming soon."} •{" "}
                            <span
                              className={openNow ? "font-label text-veg" : "font-label text-error"}
                            >
                              {statusLabel}
                            </span>
                            {hasHours
                              ? ` (${publicStatus.openingTime} – ${publicStatus.closingTime} IST)`
                              : ""}
                          </p>
                          {supportParts.length > 0 ? (
                            <p className="font-body text-body-md text-light-on-surface">
                              Support: {supportParts.join(" • ")}
                            </p>
                          ) : null}
                        </>
                      );
                    })()
                  ) : (
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Kitchen hours and contact details are temporarily unavailable.
                    </p>
                  )
                ) : (
                  <>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      {contact.address} • Open Daily {contact.hours}
                    </p>
                    <p className="font-body text-body-md text-light-on-surface">
                      Support: {contact.email} • {contact.phone}
                    </p>
                  </>
                )}
              </div>
              <div className="flex md:justify-end gap-gutter-md">
                <Link
                  to="/menu"
                  className="px-gutter-xl py-gutter-md rounded-full bg-primary-red text-light-on-primary font-label text-label-lg shadow-sm"
                >
                  {site.kitchen.cta}
                </Link>
              </div>
            </div>
          </section>
        ) : null}
      </main>
      <StorefrontFooter />
    </div>
  );
}
