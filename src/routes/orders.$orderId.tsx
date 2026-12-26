import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Bike,
  Calendar,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  CookingPot,
  ExternalLink,
  Home,
  Info,
  Landmark,
  Layers,
  MapPin,
  Package,
  Phone,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Trash2,
  Utensils,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { siteContentService } from "@/services/site-content-service";
import { ensureAreaSession } from "@/lib/route-guards";
import { shouldUseBackendApi } from "@/services/api";
import { pricingService } from "@/services/pricing-service";
import { resolveImageUrl } from "@/lib/images";
import { formatMoney } from "@/lib/pricing";
import { areValidCoordinates, buildExternalMapUrl } from "@/lib/maps/providers";
import { formatOrderTimestamp } from "@/lib/order-workflow";
import { customerService } from "@/services/customer-service";
import { menuService } from "@/services/menu-service";
import { realtimeService } from "@/services/realtime-service";
import { storefrontOrdersService } from "@/services/storefront-orders-service";
import { useMenuCatalog } from "@/stores/menu-store";
import {
  formatPaymentStatus,
  type Order,
  type OrderStatus,
  type PaymentStatus,
  type Product,
} from "@/types";
import { BrandLogo } from "@/components/common/BrandLogo";
import { SafeImage } from "@/components/common/SafeImage";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { OrdersModal } from "@/components/admin/OrdersModal";
import { OrderEmptyState } from "@/components/storefront/OrderEmptyState";
import { CartHeadingAccent, CartPageBottomWave } from "@/components/storefront/CartDecorations";
import { OrdersHeaderWave, OrdersSideDoodles } from "@/components/storefront/OrdersDecorations";

export const Route = createFileRoute("/orders/$orderId")({
  ssr: false,
  beforeLoad: ({ location }) => ensureAreaSession("customer", location.pathname),
  head: () => siteContentService.head("orderDetails"),
  component: OrderDetailsPage,
});

function formatPlacedDateTime(order: Order): string {
  if (order.placedDate && order.placedTime) {
    return `Placed on ${order.placedDate} at ${order.placedTime}`;
  }
  if (order.createdAt) {
    return `Placed on ${formatOrderTimestamp(order.createdAt)}`;
  }
  return "Order date recorded";
}

function getEffectiveStatus(order: Order, cancelledLocally: boolean): OrderStatus {
  return cancelledLocally ? "Cancelled" : order.status;
}

function statusPillConfig(status: OrderStatus): {
  classes: string;
  icon: typeof CheckCircle2;
  label: string;
} {
  switch (status) {
    case "Completed":
      return {
        classes: "bg-[#dcfce7] text-[#15803d] border border-[#bbf7d0]",
        icon: CheckCircle2,
        label: "Completed",
      };
    case "Ready for Pickup":
      return {
        classes: "bg-[#dcfce7] text-[#15803d] border border-[#bbf7d0]",
        icon: Package,
        label: "Ready for Pickup",
      };
    case "Rejected":
      return {
        classes: "bg-[#fde8e8] text-[#b91c1c] border border-[#f8c8c8]",
        icon: X,
        label: "Rejected",
      };
    case "Cancelled":
      return {
        classes: "bg-[#f5eaea] text-[#8f2929] border border-[#e6cfcf]",
        icon: XCircle,
        label: "Cancelled",
      };
    case "Preparing":
      return {
        classes: "bg-[#fef3c7] text-[#b45309] border border-[#fde68a]",
        icon: CookingPot,
        label: "Preparing",
      };
    case "Accepted":
      return {
        classes: "bg-[#dbeafe] text-[#1d4ed8] border border-[#bfdbfe]",
        icon: ChefHat,
        label: "Accepted",
      };
    case "New":
    case "Pending":
    default:
      return {
        classes: "bg-[#f3ede2] text-[#4f423a] border border-[#e5dac8]",
        icon: Clock,
        label: status,
      };
  }
}

function paymentBadgeConfig(
  paymentStatus: PaymentStatus,
  refundStatus?: string,
): {
  label: string;
  classes: string;
  icon: typeof CheckCircle2;
} {
  if (refundStatus?.toUpperCase() === "PARTIALLY_REFUNDED") {
    return {
      label: "Partially Refunded",
      classes: "bg-[#fef3c7] text-[#92400e] border border-[#fde68a]",
      icon: RefreshCw,
    };
  }
  switch (paymentStatus) {
    case "paid":
      return {
        label: "Paid Online",
        classes: "bg-[#dcfce7] text-[#15803d] border border-[#bbf7d0]",
        icon: CheckCircle2,
      };
    case "refund_pending":
      return {
        label: "Refund Pending",
        classes: "bg-[#faecc3] text-[#734a10] border border-[#f0d998]",
        icon: RefreshCw,
      };
    case "refunded":
      return {
        label: "Refunded",
        classes: "bg-[#e0f2fe] text-[#0369a1] border border-[#bae6fd]",
        icon: CheckCircle2,
      };
    case "failed":
      return {
        label: "Payment Failed",
        classes: "bg-[#fde8e8] text-[#b91c1c] border border-[#f8c8c8]",
        icon: XCircle,
      };
    case "pending":
    default:
      return {
        label: "Payment Pending",
        classes: "bg-[#f3ede2] text-[#4f423a] border border-[#e5dac8]",
        icon: Clock,
      };
  }
}

function findItemThumbnail(
  productId: string | undefined,
  itemName: string,
  products: Product[],
): string | undefined {
  const matched = products.find(
    (p) =>
      (productId && (p.id === productId || p.slug === productId || p._id === productId)) ||
      p.name === itemName,
  );
  return matched ? resolveImageUrl(matched.image) : undefined;
}

interface TimelineStage {
  key: string;
  label: string;
  detail: string;
  state: "completed" | "current" | "terminal" | "pending";
  icon: typeof Check;
}

function buildOrderTimelineStages(order: Order, effectiveStatus: OrderStatus): TimelineStage[] {
  const placedText =
    order.placedDate && order.placedTime
      ? `${order.placedDate} at ${order.placedTime}`
      : order.createdAt
        ? formatOrderTimestamp(order.createdAt)
        : "Recorded";

  if (effectiveStatus === "Rejected" || effectiveStatus === "Cancelled") {
    const terminalTimestamp = order.updatedAt ? formatOrderTimestamp(order.updatedAt) : placedText;
    const reasonText =
      effectiveStatus === "Rejected" ? order.rejectionReason : order.cancellationReason;
    return [
      {
        key: "placed",
        label: "Order Placed",
        detail: placedText,
        state: "completed",
        icon: Check,
      },
      {
        key: effectiveStatus.toLowerCase(),
        label: effectiveStatus,
        detail: reasonText ? `${terminalTimestamp} • ${reasonText}` : terminalTimestamp,
        state: "terminal",
        icon: X,
      },
    ];
  }

  const stageIdx =
    effectiveStatus === "Completed"
      ? 4
      : effectiveStatus === "Ready for Pickup"
        ? 3
        : effectiveStatus === "Preparing"
          ? 2
          : effectiveStatus === "Accepted"
            ? 1
            : 0;

  const stateAt = (idx: number): TimelineStage["state"] => {
    if (effectiveStatus === "Completed") return "completed";
    if (idx < stageIdx) return "completed";
    if (idx === stageIdx) return "current";
    return "pending";
  };

  return [
    {
      key: "placed",
      label: "Order Placed",
      detail: placedText,
      state: stateAt(0),
      icon: Check,
    },
    {
      key: "accepted",
      label: "Order Accepted",
      detail:
        stageIdx >= 1
          ? stageIdx === 1 && order.updatedAt
            ? formatOrderTimestamp(order.updatedAt)
            : "Confirmed by kitchen"
          : "Pending",
      state: stateAt(1),
      icon: stateAt(1) === "completed" ? Check : ChefHat,
    },
    {
      key: "preparing",
      label: "Preparing",
      detail:
        stageIdx >= 2
          ? order.preparingAt
            ? formatOrderTimestamp(order.preparingAt)
            : stageIdx === 2
              ? "In Kitchen Now"
              : "Prepared"
          : "Pending",
      state: stateAt(2),
      icon: stateAt(2) === "completed" ? Check : CookingPot,
    },
    {
      key: "ready",
      label: "Ready for Pickup",
      detail:
        stageIdx >= 3
          ? order.readyAt
            ? formatOrderTimestamp(order.readyAt)
            : stageIdx === 3
              ? "Ready at Kitchen"
              : "Ready"
          : "Pending",
      state: stateAt(3),
      icon: stateAt(3) === "completed" ? Check : Package,
    },
    {
      key: "completed",
      label: "Completed",
      detail:
        effectiveStatus === "Completed"
          ? order.updatedAt
            ? formatOrderTimestamp(order.updatedAt)
            : "Delivered"
          : "Pending",
      state: stateAt(4),
      icon: stateAt(4) === "completed" ? Check : Bike,
    },
  ];
}

function getTimelineBannerMessage(
  order: Order,
  effectiveStatus: OrderStatus,
  canCancel: boolean,
): string {
  if (canCancel) {
    return "You may cancel this order because kitchen preparation has not started yet.";
  }
  if (effectiveStatus === "Ready for Pickup") {
    return order.manualDispatch?.booked
      ? `Delivery booked${order.manualDispatch.partnerLabel ? ` via ${order.manualDispatch.partnerLabel}` : ""}${order.manualDispatch.trackingReference ? ` (Ref: ${order.manualDispatch.trackingReference})` : ""}. Delivery charges are paid directly to the delivery partner.`
      : "Your order is ready for pickup and handoff to the external delivery partner. Delivery charges are paid directly to the delivery partner.";
  }
  if (effectiveStatus === "Completed") {
    return "This order has been completed. Thank you for ordering with House of Munch!";
  }
  if (effectiveStatus === "Rejected") {
    return order.paymentStatus === "refund_pending"
      ? "This order was rejected by the kitchen. Refund is currently being processed and cancellation is unavailable."
      : order.paymentStatus === "refunded"
        ? "This order was rejected by the kitchen and your refund has been processed."
        : "This order was rejected by the kitchen and is now closed.";
  }
  if (effectiveStatus === "Cancelled") {
    if (!shouldUseBackendApi()) {
      return "Demo cancellation recorded. No real payment or refund transaction occurred.";
    }
    return order.paymentStatus === "refunded"
      ? "This order was cancelled and your refund has been completed."
      : order.paymentStatus === "refund_pending"
        ? "This order was cancelled. Your refund is being processed to your original payment method."
        : "This order has been cancelled and is now closed.";
  }
  return "Cancellation is unavailable after kitchen preparation has started.";
}

function formatPaymentMethodLabel(order: Order): string {
  if (order.paymentMethod?.trim()) {
    const clean = order.paymentMethod.trim();
    return clean.toUpperCase() === "UPI" ? "UPI (Online)" : clean;
  }
  const fallback = storefrontOrdersService.presentation(order).paymentLabel;
  if (fallback === "Refund Pending" || fallback === "Refunded") {
    return "Paid Online";
  }
  return fallback || "Paid Online";
}

function OrderDetailsPage() {
  const { orderId } = Route.useParams();
  const apiMode = shouldUseBackendApi();
  const demoOrders = storefrontOrdersService.useDemoOrders();
  const customerOrders = storefrontOrdersService.useCustomerOrders();
  const catalog = useMenuCatalog();
  const order = apiMode
    ? (customerOrders.find((entry) => entry.id === orderId || entry._id === orderId) ??
      demoOrders.find((entry) => entry.id === orderId || entry._id === orderId))
    : (customerService.getOrder(orderId) ?? demoOrders.find((entry) => entry.id === orderId));
  const [loading, setLoading] = useState(() => !order && apiMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelled, setCancelled] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!shouldUseBackendApi()) return;
    setLoading(true);
    setLoadError(null);
    try {
      await storefrontOrdersService.fetchOrder(orderId);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load order details.");
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void menuService.listProducts().catch(() => null);
    setCancelOpen(false);
    setCancelled(false);
    if (!apiMode) return;
    void loadOrder();
    const unsubGlobal = realtimeService.subscribe({
      onOrderEvent: (_ev, updated) => {
        if (updated.id === orderId || updated._id === orderId) {
          storefrontOrdersService.applyRealtimeOrder(updated);
        }
      },
      onSyncOrders: (synced) => {
        storefrontOrdersService.applySyncOrders(synced);
      },
    });
    const unsubOrder = realtimeService.subscribeToOrder(orderId, (snap) => {
      storefrontOrdersService.applyRealtimeOrder(snap);
    });
    return () => {
      unsubOrder();
      unsubGlobal();
    };
  }, [apiMode, orderId, loadOrder]);

  if (loading && !order) {
    return (
      <div className="bg-warm-cream text-[#1f120c] font-body antialiased min-h-screen flex flex-col items-center justify-center gap-4 p-6">
        <BrandLogo variant="auth" compact surface="light" />
        <p role="status" className="font-body text-sm sm:text-base text-[#6f5d54]">
          Loading order details...
        </p>
      </div>
    );
  }
  if (loadError && !order) {
    return <OrderEmptyState title="Could not load order" message={loadError} />;
  }
  if (!order) {
    return (
      <OrderEmptyState
        title="Order not found"
        message={
          apiMode
            ? "We couldn’t find that order in your order history."
            : "We couldn’t find that order in your demo history."
        }
      />
    );
  }

  const effectiveStatus = getEffectiveStatus(order, cancelled);
  const canCancel = !cancelled && storefrontOrdersService.canCancel(order);
  const pill = statusPillConfig(effectiveStatus);
  const StatusPillIcon = pill.icon;
  const paymentBadge = paymentBadgeConfig(order.paymentStatus, order.refundStatus);
  const PaymentBadgeIcon = paymentBadge.icon;
  const timelineStages = buildOrderTimelineStages(order, effectiveStatus);
  const hasCoordinates = areValidCoordinates(order.latitude, order.longitude);
  const mapUrl = hasCoordinates ? buildExternalMapUrl(order.latitude!, order.longitude!) : null;
  const fullAddress =
    order.formattedAddress &&
    order.formattedAddress.trim() &&
    !order.address.includes(order.formattedAddress.trim())
      ? `${order.address}, ${order.formattedAddress}`
      : order.address;
  const taxLines =
    order.taxLines && order.taxLines.length > 0
      ? order.taxLines
      : [{ id: "tax", label: pricingService.orderTaxLabel(), amount: order.tax }];

  return (
    <div className="bg-warm-cream text-[#1f120c] font-body antialiased min-h-screen flex flex-col">
      {/* Dedicated Header with Back Link, Centered Brand, Yellow Order Pill + Wave */}
      <header className="sticky top-0 z-40">
        <div className="bg-[#b9150e] text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 h-16 sm:h-[68px] flex items-center justify-between gap-2 sm:gap-4">
            <Link
              to="/orders"
              className="inline-flex items-center gap-1.5 sm:gap-2 py-1.5 font-label text-xs sm:text-sm font-semibold text-white hover:opacity-90 transition whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>My Orders</span>
            </Link>

            <Link to="/" className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              <BrandLogo variant="header" compact surface="red" />
              <span className="hidden sm:inline font-display text-lg sm:text-[22px] font-bold tracking-tight text-white whitespace-nowrap">
                House of Munch
              </span>
            </Link>

            <span className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-full bg-primary-yellow text-[#23150e] font-label text-xs sm:text-sm font-bold shadow-sm whitespace-nowrap shrink-0">
              <Receipt className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Order #{order.id}</span>
            </span>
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

        <div className="relative z-10 max-w-[1000px] mx-auto w-full px-4 sm:px-6 pt-5 sm:pt-8 pb-10 flex flex-col gap-6">
          {/* Heading + Status + Placement/Payment Meta + Eligible Actions */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0 flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                <ShoppingBag
                  className="w-7 h-7 sm:w-8 sm:h-8 text-[#c81e1e] stroke-[2.2] shrink-0"
                  aria-hidden="true"
                />
                <h1 className="font-display text-2xl sm:text-[32px] font-extrabold text-[#1f120c] tracking-tight break-words">
                  Order #{order.id}
                </h1>
                <span
                  id="order-status-pill"
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-xs sm:text-sm font-semibold whitespace-nowrap ${pill.classes}`}
                >
                  <StatusPillIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{pill.label}</span>
                </span>
                <CartHeadingAccent />
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[#5c4b43] sm:pl-10">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#c81e1e] shrink-0" aria-hidden="true" />
                  <span>{formatPlacedDateTime(order)}</span>
                </span>
                <span aria-hidden="true" className="text-[#c9b79f]">
                  |
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <PaymentBadgeIcon
                    className="w-4 h-4 text-[#6f5d54] shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {cancelled && !apiMode
                      ? "Demo: Cancelled • No real refund initiated"
                      : formatPaymentStatus(order.paymentStatus)}
                  </span>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {canCancel ? (
                <button
                  id="cancel-open-btn"
                  type="button"
                  disabled={cancelling}
                  onClick={() => setCancelOpen(true)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full border border-[#c81e1e] bg-white hover:bg-[#fff5f5] text-[#c81e1e] font-label text-xs sm:text-sm font-semibold shadow-xs transition whitespace-nowrap w-full md:w-fit"
                >
                  <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Cancel Order</span>
                </button>
              ) : effectiveStatus === "Preparing" || effectiveStatus === "Ready for Pickup" ? (
                <Link
                  to="/track-order"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-primary-red hover:brightness-95 text-white font-label text-xs sm:text-sm font-semibold shadow-xs transition whitespace-nowrap w-full md:w-fit"
                >
                  <span>Track Live</span>
                </Link>
              ) : null}
            </div>
          </div>

          {/* Two-Column Main Details */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: Ordered Items + Payment Details */}
            <div className="lg:col-span-6 flex flex-col gap-6">
              {/* Ordered Items Card */}
              <section
                aria-label="Ordered Items"
                className="rounded-3xl bg-white border border-[#efe4d2] shadow-[0_6px_22px_rgba(43,24,16,0.05)] p-5 sm:p-6 flex flex-col gap-4"
              >
                <div className="flex items-center gap-2.5">
                  <Utensils className="w-5 h-5 text-[#c81e1e] shrink-0" aria-hidden="true" />
                  <h2 className="font-headline text-lg sm:text-xl font-bold text-[#1f120c]">
                    Ordered Items
                  </h2>
                </div>

                <ul className="divide-y divide-[#f2eadc]">
                  {order.items.map((item, index) => {
                    const thumbSrc = findItemThumbnail(item.productId, item.name, catalog.products);
                    return (
                      <li
                        key={`${item.name}-${index}`}
                        className="py-3 first:pt-1 flex items-center justify-between gap-3.5"
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-[#faf5ec] border border-[#efe2d5] shrink-0">
                            <SafeImage
                              src={thumbSrc}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex flex-col gap-0.5">
                            <p className="font-title text-sm sm:text-[15px] font-bold text-[#1f120c] leading-snug break-words">
                              {item.quantity} × {item.name}
                            </p>
                            {item.note ? (
                              <p className="font-body text-xs text-[#6f5d54] break-words">
                                {item.note}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        <span className="font-title text-sm sm:text-[15px] font-bold text-[#1f120c] tabular-nums shrink-0">
                          {formatMoney(item.total)}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                <div className="pt-2 border-t border-[#f2eadc] flex flex-col gap-2">
                  <div className="flex justify-between items-center font-body text-xs sm:text-sm text-[#5c4b43]">
                    <span>Subtotal</span>
                    <span className="font-medium text-[#1f120c] tabular-nums">
                      {formatMoney(order.subtotal)}
                    </span>
                  </div>
                  {taxLines.map((line) => (
                    <div
                      key={line.id}
                      className="flex justify-between items-center font-body text-xs sm:text-sm text-[#5c4b43]"
                    >
                      <span>{line.label}</span>
                      <span className="font-medium text-[#1f120c] tabular-nums">
                        {formatMoney(line.amount)}
                      </span>
                    </div>
                  ))}
                  <div className="mt-1 rounded-xl bg-[#fdf0f0] px-4 py-3 flex items-center justify-between gap-3">
                    <span className="font-display text-base sm:text-lg font-extrabold text-[#1f120c]">
                      Order Total
                    </span>
                    <span className="font-display text-lg sm:text-xl font-extrabold text-[#c81e1e] tabular-nums">
                      {formatMoney(order.total)}
                    </span>
                  </div>
                </div>
              </section>

              {/* Payment Details Card */}
              <section
                aria-label="Payment Details"
                className="rounded-3xl bg-white border border-[#efe4d2] shadow-[0_6px_22px_rgba(43,24,16,0.05)] p-5 sm:p-6 flex flex-col gap-4"
              >
                <div className="flex items-center gap-2.5">
                  <Wallet className="w-5 h-5 text-[#c81e1e] shrink-0" aria-hidden="true" />
                  <h2 className="font-headline text-lg sm:text-xl font-bold text-[#1f120c]">
                    Payment Details
                  </h2>
                </div>

                <dl className="flex flex-col gap-3 text-xs sm:text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="font-body text-[#5c4b43]">Payment Status</dt>
                    <dd>
                      <span
                        data-testid="payment-status-badge"
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-xs font-semibold whitespace-nowrap ${paymentBadge.classes}`}
                      >
                        <PaymentBadgeIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{paymentBadge.label}</span>
                      </span>
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <dt className="font-body text-[#5c4b43]">Payment Method</dt>
                    <dd className="font-title font-semibold text-[#1f120c]">
                      {formatPaymentMethodLabel(order)}
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <dt className="font-body text-[#5c4b43]">
                      {order.paymentStatus === "paid" ||
                      order.paymentStatus === "refund_pending" ||
                      order.paymentStatus === "refunded"
                        ? "Amount Paid"
                        : "Order Amount"}
                    </dt>
                    <dd className="font-title font-bold text-[#1f120c] tabular-nums">
                      {formatMoney(order.total)}
                    </dd>
                  </div>

                  {typeof order.refundAmountPaise === "number" && order.refundAmountPaise > 0 ? (
                    <div className="flex items-center justify-between gap-3 pt-1 border-t border-[#f2eadc]">
                      <dt className="font-body text-[#5c4b43]">Refund Amount</dt>
                      <dd className="font-title font-bold text-[#0369a1] tabular-nums">
                        {formatMoney(order.refundAmountPaise / 100)}
                      </dd>
                    </div>
                  ) : null}

                  {order.paymentFailureReason ? (
                    <div className="rounded-xl bg-[#fde8e8] px-3.5 py-2 text-xs text-[#b91c1c]">
                      {order.paymentFailureReason}
                    </div>
                  ) : null}
                </dl>
              </section>
            </div>

            {/* RIGHT COLUMN: Delivery Information + Pale-Pink Order Timeline */}
            <div className="lg:col-span-6 flex flex-col gap-6">
              {/* Delivery Information Card */}
              <section
                aria-label="Delivery Information"
                className="rounded-3xl bg-white border border-[#efe4d2] shadow-[0_6px_22px_rgba(43,24,16,0.05)] p-5 sm:p-6 flex flex-col gap-4"
              >
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-5 h-5 text-[#c81e1e] shrink-0" aria-hidden="true" />
                  <h2 className="font-headline text-lg sm:text-xl font-bold text-[#1f120c]">
                    Delivery Information
                  </h2>
                </div>

                <div className="flex flex-col gap-4">
                  <div className="flex items-start gap-3">
                    <Home className="w-5 h-5 text-[#d94826] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <p className="font-title text-sm font-bold text-[#1f120c]">
                        Delivery Address
                      </p>
                      <p className="font-body text-xs sm:text-sm text-[#5c4b43] leading-relaxed break-words">
                        {fullAddress || "Delivery address recorded"}
                      </p>
                      {order.deliveryInstructions ? (
                        <p className="font-body text-xs text-[#6f5d54] mt-0.5 break-words">
                          Instructions: {order.deliveryInstructions}
                        </p>
                      ) : null}
                      {mapUrl ? (
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-label font-semibold text-[#c81e1e] hover:underline w-fit mt-1.5"
                        >
                          <span>
                            View on Map{order.mapPinLabel ? ` (${order.mapPinLabel})` : ""}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  </div>

                  {order.landmark?.trim() ? (
                    <div className="flex items-start gap-3">
                      <Landmark
                        className="w-5 h-5 text-[#c81e1e] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex flex-col gap-0.5">
                        <p className="font-title text-sm font-bold text-[#1f120c]">Landmark</p>
                        <p className="font-body text-xs sm:text-sm text-[#5c4b43] break-words">
                          {order.landmark}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {order.customerPhone?.trim() ? (
                    <div className="flex items-start gap-3">
                      <Phone className="w-4 h-4 text-[#c81e1e] shrink-0 mt-1" aria-hidden="true" />
                      <div className="min-w-0 flex flex-col gap-0.5">
                        <p className="font-title text-sm font-bold text-[#1f120c]">
                          Handoff Contact
                        </p>
                        <p className="font-body text-xs sm:text-sm text-[#5c4b43] tabular-nums">
                          {order.customerPhone}
                        </p>
                      </div>
                    </div>
                  ) : null}
                </div>
              </section>

              {/* Pale-Pink Order Timeline Card */}
              <section
                aria-label="Order Timeline"
                className="rounded-3xl bg-[#fdf3f4] border border-[#f5dadd] shadow-[0_6px_22px_rgba(43,24,16,0.04)] p-5 sm:p-6 flex flex-col gap-4"
              >
                <div className="flex items-center gap-2.5">
                  <Layers className="w-5 h-5 text-[#c81e1e] shrink-0" aria-hidden="true" />
                  <h2 className="font-headline text-lg sm:text-xl font-bold text-[#1f120c]">
                    Order Timeline
                  </h2>
                </div>

                <ol className="flex flex-col">
                  {timelineStages.map((stage, idx) => {
                    const StageIcon = stage.icon;
                    const isLast = idx === timelineStages.length - 1;
                    const circleClass =
                      stage.state === "completed"
                        ? "bg-[#2e9f2c] text-white"
                        : stage.state === "terminal"
                          ? "bg-[#c81e1e] text-white"
                          : stage.state === "current"
                            ? "bg-primary-yellow text-[#23150e] ring-4 ring-[#fde9a6]"
                            : "bg-[#efe5df] text-[#8a7970]";
                    return (
                      <li key={stage.key} className="flex items-stretch gap-3.5">
                        <div className="flex flex-col items-center">
                          <span
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 z-10 ${circleClass}`}
                          >
                            <StageIcon className="w-4 h-4 stroke-[2.6]" aria-hidden="true" />
                          </span>
                          {!isLast ? (
                            <span
                              aria-hidden="true"
                              className="w-0.5 flex-1 min-h-[22px] bg-[#e2d4d1]"
                            />
                          ) : null}
                        </div>
                        <div className={`min-w-0 flex-1 ${isLast ? "pb-0" : "pb-4"}`}>
                          <p
                            className={`font-title text-sm sm:text-[15px] font-bold leading-snug ${
                              stage.state === "pending" ? "text-[#7a6b63]" : "text-[#1f120c]"
                            }`}
                          >
                            {stage.label}
                          </p>
                          <p className="font-body text-xs text-[#6f5d54] tabular-nums mt-0.5">
                            {stage.detail}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>

                {order.refundedAt && order.paymentStatus === "refunded" ? (
                  <div className="rounded-xl bg-white/80 border border-[#bae6fd] px-3.5 py-2.5 flex items-center gap-2 text-xs text-[#0369a1]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      Refund completed on {formatOrderTimestamp(order.refundedAt)}
                      {order.razorpayRefundId ? ` • Ref ${order.razorpayRefundId}` : ""}
                    </span>
                  </div>
                ) : null}

                <div
                  data-testid="timeline-info-banner"
                  className="rounded-2xl bg-[#fbf0d4] border border-[#f2deb0] px-4 py-3 flex items-start gap-2.5"
                >
                  <Info className="w-4 h-4 text-[#9a6309] shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="font-body text-xs sm:text-[13px] text-[#5c4b43] leading-relaxed">
                    {getTimelineBannerMessage(order, effectiveStatus, canCancel)}
                  </p>
                </div>
              </section>
            </div>
          </div>
        </div>

        <CartPageBottomWave />
      </main>

      {/* Order Cancellation Confirmation Modal */}
      <OrdersModal
        open={cancelOpen}
        id="cancel-modal"
        label="Cancel order"
        onClose={() => setCancelOpen(false)}
      >
        <div className="max-w-md w-full rounded-3xl bg-white p-6 sm:p-7 shadow-2xl border border-[#efe4d2] flex flex-col gap-4">
          <h2 className="font-headline text-xl font-bold text-[#1f120c]">
            Cancel Order #{order.id}?
          </h2>
          <p className="font-body text-sm text-[#5c4b43] leading-relaxed">
            Kitchen preparation has not started yet. Cancelling will initiate a full refund of{" "}
            <strong className="text-[#1f120c]">{formatMoney(order.total)}</strong> to your original
            online payment method.
          </p>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setCancelOpen(false)}
              className="px-5 py-2.5 rounded-full bg-[#faf5ec] border border-[#e7d7bf] text-[#1f120c] font-label text-xs sm:text-sm font-semibold"
            >
              Keep Order
            </button>
            <button
              type="button"
              disabled={cancelling}
              onClick={() => {
                if (!canCancel || cancelling) return;
                if (!apiMode) {
                  setCancelOpen(false);
                  setCancelled(true);
                  toast("Demo cancellation — no real refund was initiated");
                  return;
                }
                setCancelling(true);
                void storefrontOrdersService
                  .cancelOrder(order.id)
                  .then(() => {
                    setCancelOpen(false);
                    setCancelled(true);
                    toast.success("Order cancelled.");
                  })
                  .catch((err) => {
                    toast.error(err instanceof Error ? err.message : "Could not cancel order.");
                  })
                  .finally(() => setCancelling(false));
              }}
              className="px-5 py-2.5 rounded-full bg-[#c81e1e] hover:brightness-95 text-white font-label text-xs sm:text-sm font-semibold disabled:opacity-60"
            >
              {cancelling ? "Cancelling..." : "Confirm Cancellation"}
            </button>
          </div>
        </div>
      </OrdersModal>

      <StorefrontFooter />
    </div>
  );
}
