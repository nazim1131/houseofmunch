import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { shouldUseBackendApi } from "@/services/api";
import { authService } from "@/services/auth-service";
import { menuService } from "@/services/menu-service";
import { pricingService } from "@/services/pricing-service";
import { publicSettingsService, usePublicSettings } from "@/services/public-settings-service";
import { siteContentService } from "@/services/site-content-service";
import {
  cartActions,
  cartCount,
  cartSubtotal,
  revalidateCart,
  useCartLines,
  useCartQuote,
  useCartSync,
} from "@/stores/cart-store";
import { useMenuCatalog } from "@/stores/menu-store";
import { formatMoney } from "@/lib/pricing";
import { resolveImageUrl } from "@/lib/images";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { SafeImage } from "@/components/common/SafeImage";
import { Icon } from "@/components/common/Icon";
import {
  BagSummaryHeaderWave,
  CartHeadingAccent,
  CartPageBottomWave,
  CartTopFoodDoodles,
} from "@/components/storefront/CartDecorations";

export const Route = createFileRoute("/cart")({
  head: () => siteContentService.head("cart"),
  component: CartPage,
});

function CartPage() {
  const apiMode = shouldUseBackendApi();
  const lines = useCartLines();
  const catalog = useMenuCatalog();
  const cartQuote = useCartQuote();
  const cartSync = useCartSync();
  const authState = authService.useAuthState();
  const [mutatingLineId, setMutatingLineId] = useState<string | null>(null);
  const [showTaxInfo, setShowTaxInfo] = useState(false);

  const validation = revalidateCart(lines, catalog);
  const details = validation.details;
  const showEmpty = details.length === 0;
  const hasUnavailable = validation.unavailableLines.length > 0;
  const totalItemsCount = cartCount(lines);
  const computedSubtotal = cartSubtotal(lines, catalog);

  // Authoritative quote: server cart quote in API mode when synced, or local quote only in non-API demo mode.
  const effectiveQuote = apiMode ? cartQuote : pricingService.quote(computedSubtotal);
  const hasConfiguredTaxQuote = Boolean(
    effectiveQuote &&
    effectiveQuote.taxConfigured !== false &&
    effectiveQuote.taxTotal !== null &&
    effectiveQuote.total !== null,
  );
  const taxConfigMissing = Boolean(
    apiMode &&
    cartQuote &&
    (cartQuote.taxConfigured === false || cartQuote.taxTotal === null || cartQuote.total === null),
  );
  const displaySubtotal = effectiveQuote?.subtotal ?? computedSubtotal;

  useEffect(() => {
    if (!apiMode) return;
    if (catalog.categories.length === 0 && catalog.products.length === 0) {
      void Promise.all([menuService.listCategories(), menuService.listProducts()]).catch(() => {});
    }
    if (authState.status === "authenticated" && authState.session?.role === "customer") {
      void cartActions.syncFromBackend(true).catch(() => {});
    }
  }, [
    apiMode,
    authState.status,
    authState.session?.role,
    catalog.categories.length,
    catalog.products.length,
  ]);

  const publicSettings = usePublicSettings();
  const storeAvailability = publicSettings.availability;
  const storeClosed = storeAvailability
    ? !storeAvailability.storeOpen
    : publicSettings.status
      ? !publicSettings.status.storeOpen
      : false;

  useEffect(() => {
    void publicSettingsService.getAvailability({ force: true });
  }, []);

  async function handleChangeQty(lineId: string, delta: number) {
    if (mutatingLineId) return;
    setMutatingLineId(lineId);
    try {
      const res = await cartActions.changeQuantityViaApi(lineId, delta, catalog);
      if (!res.ok && res.reason) {
        toast.error(res.reason);
      }
    } finally {
      setMutatingLineId(null);
    }
  }

  async function handleRemoveLine(lineId: string) {
    if (mutatingLineId) return;
    setMutatingLineId(lineId);
    try {
      await cartActions.removeViaApi(lineId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove item.");
    } finally {
      setMutatingLineId(null);
    }
  }

  return (
    <div className="bg-warm-cream text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <StorefrontHeader />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 w-full bg-warm-cream relative overflow-x-clip flex flex-col justify-between"
      >
        <CartTopFoodDoodles />

        <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-10 pt-8 sm:pt-10 pb-14 sm:pb-20 flex flex-col gap-6 sm:gap-8">
          {/* Cart Page Header */}
          <header className="flex flex-col items-start">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-primary-yellow text-[#23150e] font-label text-xs font-semibold shadow-xs">
              <Icon name="shopping_cart" className="text-sm shrink-0" />
              <span>Your Cart</span>
            </span>

            <h1 className="font-display text-4xl sm:text-[42px] leading-tight font-bold text-[#2b1810] mt-3 inline-flex items-center flex-wrap">
              <span>
                Your <span className="text-primary-red">Munch</span> Bag
              </span>
              <CartHeadingAccent />
            </h1>

            <p className="font-body text-base text-[#5c4b43] mt-1.5">
              Review your items and proceed to checkout.
            </p>
          </header>

          {cartSync.error ? (
            <div
              role="alert"
              className="rounded-2xl bg-white border border-error/30 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs"
            >
              <span className="font-body text-sm text-error">{cartSync.error}</span>
              <button
                type="button"
                onClick={() => void cartActions.syncFromBackend(false).catch(() => {})}
                className="min-h-10 px-4 py-1.5 rounded-full bg-primary-red text-white font-label text-xs font-semibold"
              >
                Retry
              </button>
            </div>
          ) : null}

          {cartSync.loading && showEmpty ? (
            <div
              role="status"
              className="rounded-3xl bg-white border border-[#f2e8dc] p-10 text-center shadow-xs"
            >
              <p className="font-body text-base text-[#5c4b43]">
                Syncing your bag with the kitchen...
              </p>
            </div>
          ) : !showEmpty ? (
            <div
              id="cart-filled"
              className="grid grid-cols-1 lg:grid-cols-[65fr_35fr] gap-6 lg:gap-8 xl:gap-10 items-start"
            >
              {/* Left Column (~65%): Cart Items */}
              <div className="flex flex-col gap-4">
                {hasUnavailable ? (
                  <div
                    role="alert"
                    className="rounded-2xl bg-light-primary-container text-light-on-primary-container p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-error/30"
                  >
                    <div className="flex flex-col gap-1">
                      <span className="font-display text-base font-bold">
                        Some items in your bag are currently unavailable
                      </span>
                      <span className="font-body text-sm">
                        Remove unavailable items before proceeding to checkout:{" "}
                        {validation.unavailableLines.map((item) => item.product.name).join(", ")}.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void cartActions
                          .removeUnavailableViaApi(catalog)
                          .then(() => toast.info("Removed unavailable items from your bag."))
                          .catch((err) =>
                            toast.error(
                              err instanceof Error ? err.message : "Could not remove items.",
                            ),
                          );
                      }}
                      className="min-h-10 px-4 py-2 rounded-full bg-error text-on-error font-label text-xs font-semibold shrink-0 w-fit"
                    >
                      Remove Unavailable Items
                    </button>
                  </div>
                ) : null}

                {details.map((line) => {
                  const isLineBusy = mutatingLineId === line.lineId;
                  return (
                    <article
                      key={line.lineId}
                      className={`rounded-3xl bg-white border border-[#f2e8dc] shadow-[0_6px_24px_rgba(61,32,20,0.06)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                        line.orderable ? "" : "border-2 border-error/40 opacity-85"
                      }`}
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <SafeImage
                          src={resolveImageUrl(line.product.image)}
                          alt={line.product.name}
                          width={88}
                          height={88}
                          loading="lazy"
                          className="w-20 h-20 sm:w-[88px] sm:h-[88px] rounded-2xl object-cover shrink-0 border border-[#f2e8dc]"
                        />
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <h2 className="font-display text-lg sm:text-xl font-bold text-[#2b1810] leading-snug break-words">
                            {line.product.name}
                          </h2>
                          {line.note ? (
                            <p className="font-body text-sm text-[#5c4b43] break-words">
                              {line.note}
                            </p>
                          ) : null}
                          {!line.orderable ? (
                            <span className="font-label text-xs font-semibold text-error mt-0.5">
                              Unavailable: {line.unavailableReason}
                            </span>
                          ) : (
                            <span className="font-label text-sm sm:text-base font-bold text-primary-red tabular-nums mt-0.5">
                              {formatMoney(line.unitPrice)} each
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-5 shrink-0">
                        <div className="inline-flex items-center gap-2 sm:gap-3 bg-[#fff6e5] border border-[#f5e3c2] px-2 py-1.5 rounded-full">
                          <button
                            type="button"
                            disabled={isLineBusy}
                            aria-label={`Decrease ${line.product.name} quantity`}
                            onClick={() => void handleChangeQty(line.lineId, -1)}
                            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#fce7b2] hover:bg-primary-yellow text-[#2b1810] font-bold flex items-center justify-center transition-colors disabled:opacity-50"
                          >
                            -
                          </button>
                          <span className="font-display text-base font-bold tabular-nums px-1 min-w-5 text-center text-[#2b1810]">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={!line.orderable || isLineBusy}
                            aria-label={`Increase ${line.product.name} quantity`}
                            onClick={() => void handleChangeQty(line.lineId, 1)}
                            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-primary-red hover:bg-[#b0251b] text-white font-bold flex items-center justify-center transition-colors disabled:opacity-40"
                          >
                            +
                          </button>
                        </div>

                        <span className="font-display text-lg sm:text-xl font-bold text-[#2b1810] tabular-nums min-w-[68px] text-right">
                          {formatMoney(line.lineTotal)}
                        </span>

                        <button
                          type="button"
                          disabled={isLineBusy}
                          aria-label={`Remove ${line.product.name}`}
                          onClick={() => void handleRemoveLine(line.lineId)}
                          className="w-10 h-10 rounded-xl bg-light-primary-container hover:bg-[#fbd5d0] text-primary-red inline-flex items-center justify-center transition-colors shrink-0 disabled:opacity-50"
                        >
                          <Icon name="delete" className="text-lg" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Right Column (~35%): Bag Summary Card */}
              <aside className="rounded-3xl bg-white border border-[#f2e8dc] shadow-[0_8px_32px_rgba(61,32,20,0.08)] overflow-hidden flex flex-col">
                <div className="relative bg-gradient-to-br from-[#b41c13] via-primary-red to-[#8f120b] px-6 pt-5 pb-10 text-white">
                  <div className="relative z-10 flex items-center gap-3">
                    <Icon name="shopping_bag" className="text-2xl text-white shrink-0" />
                    <h2 className="font-display text-2xl font-bold text-white leading-none">
                      Bag Summary
                    </h2>
                  </div>
                  <BagSummaryHeaderWave />
                </div>

                <div className="px-6 pt-2 pb-6 flex flex-col gap-5">
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2 font-body text-sm sm:text-base text-[#5c4b43]">
                      <span>
                        Items Subtotal ({totalItemsCount} {totalItemsCount === 1 ? "item" : "items"}
                        )
                      </span>
                      <span className="font-display font-bold text-[#2b1810] tabular-nums">
                        {formatMoney(displaySubtotal)}
                      </span>
                    </div>

                    {hasConfiguredTaxQuote && effectiveQuote ? (
                      <>
                        {effectiveQuote.taxLines.map((tax) => (
                          <div
                            key={tax.id}
                            className="flex items-center justify-between gap-2 font-body text-sm sm:text-base text-[#5c4b43]"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <span>{tax.label}</span>
                              <button
                                type="button"
                                aria-label="Tax information"
                                aria-expanded={showTaxInfo}
                                onClick={() => setShowTaxInfo((v) => !v)}
                                className="text-[#6b5a52] hover:text-primary-red inline-flex items-center justify-center rounded-full"
                              >
                                <Icon name="info" className="text-sm" />
                              </button>
                            </span>
                            <span className="tabular-nums text-[#2b1810]">
                              {formatMoney(tax.amount)}
                            </span>
                          </div>
                        ))}

                        {showTaxInfo ? (
                          <p className="rounded-xl bg-warm-cream px-3.5 py-2.5 font-body text-xs text-[#5c4b43] border border-[#f2e8dc]">
                            Tax amounts and rates are configured by Store Settings on the server and
                            calculated using integer paise precision.
                          </p>
                        ) : null}

                        <div className="border-t border-[#ebdfd2] pt-3 mt-1 flex items-center justify-between gap-2">
                          <span className="font-display text-lg font-bold text-[#2b1810]">
                            Total Payable
                          </span>
                          <span className="font-display text-2xl font-bold text-primary-red tabular-nums">
                            {formatMoney(effectiveQuote.total)}
                          </span>
                        </div>
                      </>
                    ) : storeClosed ? (
                      <div
                        role="alert"
                        className="rounded-xl border border-primary-red/30 bg-[#FFF7DB] px-3.5 py-3 font-body text-xs text-[#2b1810]"
                      >
                        {storeAvailability?.closedMessage ||
                          "House Of Munch is currently closed. Checkout will reopen during kitchen hours."}
                      </div>
                    ) : taxConfigMissing ? (
                      <div
                        role="alert"
                        className="rounded-xl border border-error/30 bg-light-primary-container px-3.5 py-3 font-body text-xs text-error"
                      >
                        Tax pricing configuration is currently missing on the server. Checkout is
                        blocked until tax settings are configured in Admin Settings.
                      </div>
                    ) : (
                      <p className="font-body text-xs text-[#5c4b43] border-t border-[#ebdfd2] pt-3">
                        Applicable taxes and total payable are calculated by the server once you
                        sign in for Checkout.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-3">
                    {hasUnavailable ? (
                      <button
                        type="button"
                        disabled
                        aria-disabled="true"
                        className="min-h-12 w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-display text-base font-bold cursor-not-allowed"
                      >
                        Remove Unavailable Items to Checkout
                      </button>
                    ) : storeClosed ? (
                      <button
                        type="button"
                        disabled
                        aria-disabled="true"
                        className="min-h-12 w-full inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-display text-base font-bold cursor-not-allowed"
                      >
                        <Icon name="schedule" className="text-lg shrink-0" />
                        <span>Store Currently Closed</span>
                      </button>
                    ) : taxConfigMissing ? (
                      <button
                        type="button"
                        disabled
                        aria-disabled="true"
                        className="min-h-12 w-full inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-display text-base font-bold cursor-not-allowed"
                      >
                        <Icon name="payments" className="text-lg shrink-0" />
                        <span>Proceed to Checkout</span>
                        <Icon name="arrow_forward" className="text-lg shrink-0" />
                      </button>
                    ) : (
                      <Link
                        to="/checkout"
                        className="min-h-12 w-full inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-full bg-primary-red hover:bg-[#b0251b] text-white font-display text-base font-bold shadow-sm transition-colors"
                      >
                        <Icon name="payments" className="text-lg text-white shrink-0" />
                        <span>Proceed to Checkout</span>
                        <Icon name="arrow_forward" className="text-lg text-white shrink-0" />
                      </Link>
                    )}

                    <Link
                      to="/menu"
                      className="min-h-12 w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#fdf1d6] hover:bg-primary-yellow text-[#2b1810] font-display text-base font-bold transition-colors"
                    >
                      <Icon name="arrow_back" className="text-lg shrink-0" />
                      <span>Continue Shopping</span>
                    </Link>
                  </div>
                </div>
              </aside>
            </div>
          ) : (
            <div
              id="cart-empty"
              className="rounded-3xl bg-white border border-[#f2e8dc] p-8 sm:p-12 text-center max-w-xl mx-auto shadow-[0_6px_28px_rgba(61,32,20,0.06)] flex flex-col items-center gap-4"
            >
              <span className="w-24 h-24 rounded-full bg-[#fff3d1] text-primary-red flex items-center justify-center shadow-xs">
                <Icon name="shopping_bag" className="text-5xl text-primary-red" />
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#2b1810]">
                Your Munch Bag is Empty
              </h2>
              <p className="font-body text-base text-[#5c4b43]">
                Looks like you haven&apos;t added any burgers, pizzas, or shakes yet. Explore our
                fresh kitchen menu to start an order.
              </p>
              <Link
                to="/menu"
                className="min-h-12 inline-flex items-center gap-2 px-8 py-3 rounded-full bg-primary-red hover:bg-[#b0251b] text-white font-display text-base font-bold shadow-sm transition-colors mt-1"
              >
                <span>Explore Menu</span>
                <Icon name="arrow_forward" className="text-lg text-white" />
              </Link>
            </div>
          )}
        </div>

        <CartPageBottomWave />
      </main>

      <StorefrontFooter />
    </div>
  );
}
