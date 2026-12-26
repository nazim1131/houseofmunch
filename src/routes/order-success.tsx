import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ensureAreaSession } from "@/lib/route-guards";
import { shouldUseBackendApi } from "@/services/api";
import { siteContentService } from "@/services/site-content-service";
import { storefrontOrdersService } from "@/services/storefront-orders-service";
import { formatMoney } from "@/lib/pricing";
import { shortAddress } from "@/lib/address";
import { formatPaymentStatus } from "@/types";
import { authService } from "@/services/auth-service";
import { OrderEmptyState } from "@/components/storefront/OrderEmptyState";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { Icon } from "@/components/common/Icon";
import { BrandLogo } from "@/components/common/BrandLogo";
export const Route = createFileRoute("/order-success")({
  ssr: false,
  beforeLoad: ({ location }) => ensureAreaSession("customer", location.pathname),
  head: () => siteContentService.head("orderSuccess"),
  component: OrderSuccessPage,
});
function OrderSuccessPage() {
  const order = storefrontOrdersService.useCurrentOrder();
  const session = authService.getSession("customer");
  const [loading, setLoading] = useState(() => !order && shouldUseBackendApi());

  useEffect(() => {
    if (!shouldUseBackendApi() || order) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void storefrontOrdersService
      .fetchCurrentOrder()
      .catch(() => null)
      .finally(() => setLoading(false));
  }, [order]);

  if (loading && !order) {
    return (
      <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col items-center justify-center gap-gutter-md p-gutter-lg">
        <BrandLogo variant="auth" compact surface="light" />
        <p role="status" className="font-body text-body-md text-light-on-surface-variant">
          Loading order confirmation...
        </p>
      </div>
    );
  }
  if (!order || order.paymentStatus !== "paid")
    return (
      <OrderEmptyState
        title="No confirmed paid order"
        message="Order confirmation appears here only after backend payment verification completes."
      />
    );
  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <header className="bg-primary-red text-light-on-primary">
        <div className="max-w-5xl mx-auto px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
          <Link to="/" className="flex items-center gap-gutter-sm shrink-0">
            <BrandLogo variant="header" surface="red" />
            <span className="font-display text-title-md sm:text-title-lg text-light-on-primary whitespace-nowrap">
              House of Munch
            </span>
          </Link>
          <span className="px-gutter-md py-gutter-xs rounded-full bg-success text-on-success font-label text-label-sm">
            {formatPaymentStatus(order.paymentStatus)}
          </span>
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 flex items-center justify-center px-gutter-lg py-section-sm"
      >
        <section className="max-w-2xl w-full rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-lg flex flex-col items-center text-center gap-gutter-lg">
          <div className="w-24 h-24 rounded-full bg-primary-yellow text-light-on-secondary flex items-center justify-center shadow-md">
            <Icon name="check_circle" className="text-display-lg" />
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-md text-light-primary">Order #{order.id}</span>
            <h1 className="font-display text-display-md-mobile md:text-display-md text-light-on-surface">
              Order Confirmed!
            </h1>
            <p className="font-body text-body-lg text-light-on-surface-variant max-w-md mx-auto">
              Thank you{session?.name ? `, ${session.name}` : ""}! Our cloud kitchen has received
              your verified order.
            </p>
          </div>
          <div className="w-full rounded-xl bg-light-secondary-container p-gutter-lg flex flex-col sm:flex-row items-center justify-between gap-gutter-md text-left">
            <div className="flex items-center gap-gutter-md">
              <Icon name="skillet" className="text-headline-lg text-light-on-secondary-container" />
              <div>
                <p className="font-label text-label-sm text-light-on-secondary-container">
                  Estimated Preparation Time
                </p>
                <p className="font-headline text-headline-md text-light-on-secondary-container tabular-nums">
                  18 – 22 mins
                </p>
              </div>
            </div>
            <span className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-lowest text-light-on-surface font-label text-label-sm">
              {formatPaymentStatus(order.paymentStatus)} • {formatMoney(order.total)}
            </span>
          </div>
          <div className="w-full rounded-xl border border-light-outline-variant p-gutter-lg text-left flex flex-col gap-gutter-sm">
            <h2 className="font-title text-title-md text-light-on-surface">Order Summary</h2>
            <div className="flex justify-between font-body text-body-md text-light-on-surface-variant">
              <span>{order.items.map((item) => `${item.quantity}x ${item.name}`).join(", ")}</span>
              <span className="tabular-nums font-bold text-light-on-surface">
                {formatMoney(order.total)}
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Delivering to: {shortAddress(order.address)} (External delivery partner charges paid
              at handoff)
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-gutter-md w-full pt-gutter-xs">
            <Link
              to="/track-order"
              className="px-gutter-xl py-gutter-md rounded-full bg-primary-red text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90"
            >
              Track Order
            </Link>
            <Link
              to="/"
              className="px-gutter-xl py-gutter-md rounded-full bg-light-surface-container text-light-on-surface font-label text-label-lg hover:bg-primary-yellow"
            >
              Back to Home
            </Link>
          </div>
        </section>
      </main>
      <StorefrontFooter />
    </div>
  );
}
