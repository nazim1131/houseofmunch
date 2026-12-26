import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChefHat,
  Clock,
  CookingPot,
  CreditCard,
  History,
  Layers,
  Package,
  ReceiptText,
  ShoppingBag,
  User,
  XCircle,
  Zap,
} from "lucide-react";
import { siteContentService } from "@/services/site-content-service";
import { ensureAreaSession } from "@/lib/route-guards";
import { shouldUseBackendApi } from "@/services/api";
import { resolveImageUrl } from "@/lib/images";
import { formatMoney } from "@/lib/pricing";
import { customerService } from "@/services/customer-service";
import { menuService } from "@/services/menu-service";
import { realtimeService } from "@/services/realtime-service";
import { storefrontOrdersService } from "@/services/storefront-orders-service";
import { useMenuCatalog } from "@/stores/menu-store";
import type { Order, OrderItem, OrderStatus, Product } from "@/types";
import { BrandLogo } from "@/components/common/BrandLogo";
import { SafeImage } from "@/components/common/SafeImage";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { CartHeadingAccent, CartPageBottomWave } from "@/components/storefront/CartDecorations";
import { OrdersHeaderWave, OrdersSideDoodles } from "@/components/storefront/OrdersDecorations";

export const Route = createFileRoute("/orders/")({
  ssr: false,
  beforeLoad: ({ location }) => ensureAreaSession("customer", location.pathname),
  head: () => siteContentService.head("orders"),
  component: OrdersPage,
});

type OrdersFilterTab = "all" | "current" | "past";

function isHistoricalOrder(order: Order): boolean {
  return (
    order.status === "Completed" || order.status === "Rejected" || order.status === "Cancelled"
  );
}

function sortOrdersNewestFirst(list: Order[]): Order[] {
  return [...list].sort((a, b) => {
    const aMs = a.createdAt ? Date.parse(a.createdAt) : Number.NaN;
    const bMs = b.createdAt ? Date.parse(b.createdAt) : Number.NaN;
    if (Number.isFinite(aMs) && Number.isFinite(bMs)) {
      return bMs - aMs;
    }
    if (Number.isFinite(aMs)) return -1;
    if (Number.isFinite(bMs)) return 1;
    return 0;
  });
}

function deduplicateOrders(list: Order[]): Order[] {
  const seen = new Set<string>();
  const unique: Order[] = [];
  for (const order of list) {
    const key = order._id || order.id;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(order);
  }
  return unique;
}

function formatOrderItemsSummary(items: OrderItem[]): string {
  if (!items.length) return "Order items";
  if (items.length <= 5) {
    return items.map((item) => `${item.quantity} × ${item.name}`).join(", ");
  }
  const head = items
    .slice(0, 2)
    .map((item) => `${item.quantity} × ${item.name}`)
    .join(", ");
  return `${head} + ${items.length - 2} more items`;
}

function resolveOrderThumbnail(
  order: Order,
  products: Product[],
): { src: string | undefined; alt: string } {
  for (const item of order.items) {
    const matched = products.find(
      (p) =>
        (item.productId &&
          (p.id === item.productId || p.slug === item.productId || p._id === item.productId)) ||
        p.name === item.name,
    );
    if (matched) {
      const url = resolveImageUrl(matched.image);
      if (url) {
        return { src: url, alt: item.name };
      }
    }
  }
  return { src: undefined, alt: order.items[0]?.name || `Order ${order.id}` };
}

function statusBadgeConfig(status: OrderStatus): {
  classes: string;
  icon: typeof CheckCircle2;
} {
  switch (status) {
    case "Completed":
      return {
        classes: "bg-[#15803d] text-white",
        icon: CheckCircle2,
      };
    case "Ready for Pickup":
      return {
        classes: "bg-[#15803d] text-white",
        icon: Package,
      };
    case "Rejected":
      return {
        classes: "bg-[#be1512] text-white",
        icon: XCircle,
      };
    case "Cancelled":
      return {
        classes: "bg-[#fbe8e6] text-[#a61b18] border border-[#f3c6c2]",
        icon: XCircle,
      };
    case "Preparing":
      return {
        classes: "bg-[#fef3c7] text-[#92400e] border border-[#fde68a]",
        icon: CookingPot,
      };
    case "Accepted":
      return {
        classes: "bg-[#dbeafe] text-[#1e40af] border border-[#bfdbfe]",
        icon: ChefHat,
      };
    case "New":
    case "Pending":
    default:
      return {
        classes: "bg-[#f3ede2] text-[#4f423a] border border-[#e5dac8]",
        icon: Clock,
      };
  }
}

function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { classes, icon: BadgeIcon } = statusBadgeConfig(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-xs font-semibold whitespace-nowrap ${classes}`}
    >
      <BadgeIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

interface OrderRowCardProps {
  order: Order;
  products: Product[];
  variant: "current" | "previous";
}

function OrderRowCard({ order, products, variant }: OrderRowCardProps) {
  const thumb = resolveOrderThumbnail(order, products);
  const fullSummary = order.items.map((item) => `${item.quantity} × ${item.name}`).join(", ");
  const displaySummary = formatOrderItemsSummary(order.items);
  const isCurrent = variant === "current";
  const iconToneClass = isCurrent ? "text-[#c81e1e]" : "text-[#75655c]";

  return (
    <article
      data-testid={`${variant}-order-card-${order.id}`}
      className={
        isCurrent
          ? "rounded-2xl bg-[#fdf3f3] border border-[#f6d9da] shadow-[0_2px_10px_rgba(43,24,16,0.04)] p-4 sm:px-5 sm:py-4 flex flex-col md:flex-row md:items-center gap-4"
          : "rounded-2xl bg-white border border-[#efe4d2] shadow-[0_4px_16px_rgba(43,24,16,0.04)] p-4 sm:px-5 sm:py-4 flex flex-col md:flex-row md:items-center gap-4"
      }
    >
      {/* Left: Product Primary Image */}
      <div className="flex items-start gap-4 min-w-0 flex-1">
        <div
          className={`w-20 h-20 sm:w-[104px] sm:h-[76px] rounded-xl overflow-hidden border border-[#efe2d5] shrink-0 ${
            isCurrent ? "bg-white" : "bg-[#faf5ec]"
          }`}
        >
          <SafeImage src={thumb.src} alt={thumb.alt} className="w-full h-full object-cover" />
        </div>

        {/* Middle: Order Number, Products Summary, Date/Time/Amount */}
        <div className="min-w-0 flex-1 flex flex-col gap-1">
          <div className="flex flex-wrap items-center justify-between gap-2 md:justify-start">
            <span className="font-mono text-xs text-[#6f5d54] font-medium">#{order.id}</span>
            <div className="md:hidden">
              <OrderStatusBadge status={order.status} />
            </div>
          </div>

          <p
            title={fullSummary}
            className="font-title text-sm sm:text-[15px] font-bold text-[#1f120c] leading-snug break-words"
          >
            {displaySummary}
          </p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-body text-xs sm:text-[13px] text-[#5c4b43] tabular-nums pt-0.5">
            {order.placedDate ? (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Calendar className={`w-3.5 h-3.5 shrink-0 ${iconToneClass}`} aria-hidden="true" />
                <span>{order.placedDate}</span>
              </span>
            ) : null}
            {order.placedTime ? (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Clock className={`w-3.5 h-3.5 shrink-0 ${iconToneClass}`} aria-hidden="true" />
                <span>{order.placedTime}</span>
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <CreditCard className={`w-3.5 h-3.5 shrink-0 ${iconToneClass}`} aria-hidden="true" />
              <span>
                Total:{" "}
                <strong className="font-semibold text-[#1f120c]">{formatMoney(order.total)}</strong>
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Desktop Status Badge + Right View Details Button */}
      <div className="flex items-center justify-between md:justify-end gap-3 lg:gap-5 shrink-0 w-full md:w-auto">
        <div className="hidden md:flex shrink-0">
          <OrderStatusBadge status={order.status} />
        </div>

        <Link
          to="/orders/$orderId"
          params={{ orderId: order.id }}
          className={
            isCurrent
              ? "inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full border border-[#c81e1e] bg-white hover:bg-[#fff5f5] text-[#c81e1e] font-label text-xs sm:text-sm font-semibold transition whitespace-nowrap w-full md:w-fit"
              : "inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-[#faecc3] hover:bg-[#f5df9e] text-[#1f120c] font-label text-xs sm:text-sm font-semibold transition whitespace-nowrap w-full md:w-fit"
          }
        >
          <span>View Details</span>
          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

function OrdersPage() {
  const apiMode = shouldUseBackendApi();
  const demoOrders = storefrontOrdersService.useDemoOrders();
  const backendOrders = storefrontOrdersService.useCustomerOrders();
  const pagination = storefrontOrdersService.useCustomerOrdersPagination();
  const catalog = useMenuCatalog();
  const [activeTab, setActiveTab] = useState<OrdersFilterTab>("all");
  const [loading, setLoading] = useState(() => apiMode);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!shouldUseBackendApi()) return;
    setLoading(true);
    setError(null);
    try {
      await storefrontOrdersService.fetchMyOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleLoadMore = useCallback(async () => {
    if (!shouldUseBackendApi() || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      await storefrontOrdersService.fetchMoreOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load more orders.");
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore]);

  useEffect(() => {
    void menuService.listProducts().catch(() => null);
    if (!apiMode) return;
    void loadOrders();
    return realtimeService.subscribe({
      onOrderEvent: (_event, updated) => {
        storefrontOrdersService.applyRealtimeOrder(updated);
      },
      onSyncOrders: (synced) => {
        storefrontOrdersService.applySyncOrders(synced);
      },
    });
  }, [apiMode, loadOrders]);

  const rawOrders = apiMode ? backendOrders : [...demoOrders, ...customerService.listOrders()];
  const orders = sortOrdersNewestFirst(deduplicateOrders(rawOrders));
  const currentOrders = orders.filter((order) => !isHistoricalOrder(order));
  const previousOrders = orders.filter(isHistoricalOrder);
  const empty = !loading && !error && orders.length === 0;
  const hasMorePages = apiMode && pagination.page < pagination.totalPages;

  const showCurrentSection = activeTab === "all" || activeTab === "current";
  const showPreviousSection = activeTab === "all" || activeTab === "past";

  const tabs: Array<{ key: OrdersFilterTab; label: string; icon: typeof Layers }> = [
    { key: "all", label: "All Orders", icon: Layers },
    { key: "current", label: "Current Orders", icon: Clock },
    { key: "past", label: "Past Orders", icon: CheckCircle2 },
  ];

  return (
    <div className="bg-warm-cream text-[#1f120c] font-body antialiased min-h-screen flex flex-col">
      {/* Dedicated Reference Header with Red + Yellow Wave */}
      <header className="sticky top-0 z-40">
        <div className="bg-[#b9150e] text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 h-16 sm:h-[68px] flex items-center justify-between gap-4">
            <Link to="/" className="flex items-center gap-3 shrink-0">
              <BrandLogo variant="header" compact surface="red" />
              <span className="font-display text-lg sm:text-[22px] font-bold tracking-tight text-white whitespace-nowrap">
                House of Munch
              </span>
            </Link>
            <Link
              to="/account"
              className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2 rounded-full bg-white text-[#23150e] font-label text-xs sm:text-sm font-semibold shadow-sm hover:bg-[#fffaf2] transition whitespace-nowrap shrink-0"
            >
              <User className="w-4 h-4 shrink-0 text-[#23150e]" aria-hidden="true" />
              <span>My Account</span>
            </Link>
          </div>
        </div>
        <OrdersHeaderWave />
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 w-full bg-warm-cream relative overflow-x-clip flex flex-col justify-between"
      >
        <OrdersSideDoodles />

        <div className="relative z-10 max-w-[920px] mx-auto w-full px-4 sm:px-6 pt-5 sm:pt-8 pb-10 flex flex-col gap-6">
          {/* Centered Heading + Subtitle */}
          <div className="flex flex-col items-center text-center gap-1.5">
            <div className="inline-flex items-center justify-center gap-2.5 sm:gap-3">
              <ShoppingBag
                className="w-8 h-8 sm:w-9 sm:h-9 text-[#c81e1e] stroke-[2.2] shrink-0"
                aria-hidden="true"
              />
              <h1 className="font-display text-3xl sm:text-[42px] font-extrabold text-[#1f120c] tracking-tight leading-none">
                My Orders
              </h1>
              <CartHeadingAccent />
            </div>
            <p className="font-body text-xs sm:text-sm text-[#6f5d54] mt-1">
              Track, manage, and view all your orders in one place.
            </p>
          </div>

          {/* Filter Tabs */}
          {!error && !empty && !(loading && orders.length === 0) ? (
            <div
              role="tablist"
              aria-label="Filter orders"
              className="flex items-center sm:justify-center gap-2.5 sm:gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {tabs.map((tab) => {
                const TabIcon = tab.icon;
                const isSelected = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 rounded-full font-label text-xs sm:text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                      isSelected
                        ? "bg-[#be1512] text-white border border-[#be1512] shadow-sm"
                        : "bg-[#fffdf9] hover:bg-[#fcf3e3] text-[#23150e] border border-[#e7dbc9]"
                    }`}
                  >
                    <TabIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="rounded-2xl bg-white border border-error/30 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <p className="font-body text-sm sm:text-base text-error">{error}</p>
              <button
                type="button"
                onClick={() => void loadOrders()}
                className="px-5 py-2 rounded-full bg-primary-red text-white font-label text-xs sm:text-sm font-semibold w-fit shrink-0"
              >
                Retry
              </button>
            </div>
          ) : null}

          {loading && orders.length === 0 ? (
            <div
              role="status"
              className="rounded-3xl bg-white border border-[#f0e5d4] shadow-[0_6px_22px_rgba(43,24,16,0.04)] p-8 text-center"
            >
              <p className="font-body text-sm sm:text-base text-[#6f5d54]">
                Loading your orders...
              </p>
            </div>
          ) : null}

          {!error && !empty && !(loading && orders.length === 0) ? (
            <div id="orders-list" className="flex flex-col gap-7">
              {/* Current Order Section */}
              {showCurrentSection ? (
                <section
                  aria-label="Current Order"
                  className="rounded-3xl bg-[#faeecf] border border-[#f2deb0] p-4 sm:p-6 flex flex-col gap-3.5 shadow-xs"
                >
                  <div className="flex items-center gap-2">
                    <Zap
                      className="w-5 h-5 text-[#c81e1e] stroke-[2.3] shrink-0"
                      aria-hidden="true"
                    />
                    <h2 className="font-headline text-lg sm:text-xl font-bold text-[#1f120c]">
                      Current Order
                    </h2>
                  </div>

                  {currentOrders.length > 0 ? (
                    <div className="flex flex-col gap-3.5">
                      {currentOrders.map((order) => (
                        <OrderRowCard
                          key={order._id || order.id}
                          order={order}
                          products={catalog.products}
                          variant="current"
                        />
                      ))}
                    </div>
                  ) : (
                    <div
                      data-testid="current-order-empty"
                      className="rounded-2xl bg-[#fffdf9] border border-[#f2deb0] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex flex-col gap-0.5">
                        <p className="font-title text-sm font-semibold text-[#1f120c]">
                          No active order right now
                        </p>
                        <p className="font-body text-xs sm:text-sm text-[#6f5d54]">
                          When you place a new order, live kitchen updates will appear here.
                        </p>
                      </div>
                      <Link
                        to="/menu"
                        className="inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full border border-[#c81e1e] bg-white hover:bg-[#fff5f5] text-[#c81e1e] font-label text-xs sm:text-sm font-semibold transition whitespace-nowrap w-full sm:w-fit shrink-0"
                      >
                        <span>Explore Menu</span>
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </Link>
                    </div>
                  )}
                </section>
              ) : null}

              {/* Previous Orders Section */}
              {showPreviousSection ? (
                <section aria-label="Previous Orders" className="flex flex-col gap-3.5">
                  <div className="flex items-center gap-2">
                    <History
                      className="w-5 h-5 text-[#c81e1e] stroke-[2.2] shrink-0"
                      aria-hidden="true"
                    />
                    <h2 className="font-headline text-lg sm:text-xl font-bold text-[#1f120c]">
                      Previous Orders
                    </h2>
                  </div>

                  {previousOrders.length > 0 ? (
                    <div className="flex flex-col gap-3.5">
                      {previousOrders.map((order) => (
                        <OrderRowCard
                          key={order._id || order.id}
                          order={order}
                          products={catalog.products}
                          variant="previous"
                        />
                      ))}
                    </div>
                  ) : (
                    <div
                      data-testid="previous-orders-empty"
                      className="rounded-2xl bg-white border border-[#efe4d2] px-5 py-5"
                    >
                      <p className="font-body text-sm text-[#6f5d54]">
                        No completed or closed orders yet. Your past orders will show here once
                        finished.
                      </p>
                    </div>
                  )}

                  {hasMorePages ? (
                    <div className="pt-2 flex justify-center">
                      <button
                        type="button"
                        disabled={loadingMore}
                        onClick={() => void handleLoadMore()}
                        className="inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-white border border-[#e7d7bf] hover:bg-[#fffaf2] text-[#23150e] font-label text-xs sm:text-sm font-semibold shadow-xs transition disabled:opacity-60"
                      >
                        {loadingMore ? "Loading more..." : "Load More Orders"}
                      </button>
                    </div>
                  ) : null}
                </section>
              ) : null}
            </div>
          ) : null}

          {/* Full Empty Order History State */}
          {empty ? (
            <div
              id="orders-empty"
              className="rounded-3xl bg-white border border-[#efe4d2] shadow-[0_8px_28px_rgba(43,24,16,0.06)] p-8 sm:p-12 text-center max-w-xl mx-auto flex flex-col items-center gap-4 my-4"
            >
              <span className="w-20 h-20 rounded-full bg-[#fbf0d9] text-[#c81e1e] flex items-center justify-center">
                <ReceiptText className="w-9 h-9" aria-hidden="true" />
              </span>
              <h2 className="font-headline text-2xl font-bold text-[#1f120c]">No Orders Yet</h2>
              <p className="font-body text-sm sm:text-base text-[#5c4b43] leading-relaxed">
                You haven&apos;t placed an order with House of Munch yet. Order fresh food straight
                from our kitchen.
              </p>
              <Link
                to="/menu"
                className="inline-flex items-center justify-center px-8 py-3 rounded-full bg-[#be1512] hover:brightness-95 text-white font-label text-sm font-semibold transition shadow-xs"
              >
                Explore Menu
              </Link>
            </div>
          ) : null}
        </div>

        <CartPageBottomWave />
      </main>

      <StorefrontFooter />
    </div>
  );
}
