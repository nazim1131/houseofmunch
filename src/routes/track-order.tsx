import { Fragment, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Bike,
  Check,
  ChefHat,
  Clock,
  CookingPot,
  ExternalLink,
  Home,
  Info,
  Landmark,
  List,
  MapPin,
  MapPinned,
  Package,
  ShoppingBag,
  Utensils,
  XCircle,
} from "lucide-react";
import { siteContentService } from "@/services/site-content-service";
import { ensureAreaSession } from "@/lib/route-guards";
import { shouldUseBackendApi } from "@/services/api";
import { menuService } from "@/services/menu-service";
import { realtimeService } from "@/services/realtime-service";
import { storefrontOrdersService } from "@/services/storefront-orders-service";
import { useMenuCatalog } from "@/stores/menu-store";
import { formatMoney } from "@/lib/pricing";
import { resolveImageUrl } from "@/lib/images";
import { buildExternalMapUrl, areValidCoordinates } from "@/lib/maps/providers";
import { getEstimatedPrepCountdown } from "@/lib/prep-countdown";
import { formatOrderTimestamp } from "@/lib/order-workflow";
import { formatPaymentStatus, type Order } from "@/types";
import { OrderEmptyState } from "@/components/storefront/OrderEmptyState";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { SafeImage } from "@/components/common/SafeImage";
import { BrandLogo } from "@/components/common/BrandLogo";
import { CartHeadingAccent, CartPageBottomWave } from "@/components/storefront/CartDecorations";
import { TrackOrderSideDoodles } from "@/components/storefront/TrackOrderDecorations";

export const Route = createFileRoute("/track-order")({
  ssr: false,
  beforeLoad: ({ location }) => ensureAreaSession("customer", location.pathname),
  head: () => siteContentService.head("trackOrder"),
  component: TrackOrderPage,
});

interface TrackerStep {
  key: string;
  label: string;
  detail: string;
  state: "completed" | "current" | "pending";
}

function deriveTrackerStageIndex(order: Order): number {
  switch (order.status) {
    case "Completed":
      return 4;
    case "Ready for Pickup":
      return 3;
    case "Preparing":
      return 2;
    case "Accepted":
      return 1;
    case "New":
    case "Pending":
    case "Cancelled":
    case "Rejected":
    default:
      return 0;
  }
}

function buildTrackerSteps(order: Order): TrackerStep[] {
  const isTerminated = order.status === "Cancelled" || order.status === "Rejected";
  const stageIdx = deriveTrackerStageIndex(order);
  const placedText =
    order.placedTime ||
    (order.createdAt ? formatOrderTimestamp(order.createdAt) : "") ||
    "Recorded";

  const stepState = (idx: number): "completed" | "current" | "pending" => {
    if (isTerminated) {
      return idx === 0 ? "completed" : "pending";
    }
    if (order.status === "Completed") return "completed";
    if (idx < stageIdx) return "completed";
    if (idx === stageIdx) return "current";
    return "pending";
  };

  const acceptedDetail =
    stageIdx >= 1 && !isTerminated
      ? stageIdx === 1 && order.updatedAt
        ? formatOrderTimestamp(order.updatedAt)
        : "Accepted"
      : "Pending";

  const preparingDetail =
    stageIdx >= 2 && !isTerminated
      ? order.preparingAt
        ? formatOrderTimestamp(order.preparingAt)
        : stageIdx === 2
          ? "In Kitchen Now"
          : "Prepared"
      : "Pending";

  const readyDetail =
    stageIdx >= 3 && !isTerminated
      ? order.readyAt
        ? formatOrderTimestamp(order.readyAt)
        : stageIdx === 3
          ? "Ready Now"
          : "Ready"
      : "Pending";

  const completedDetail =
    order.status === "Completed"
      ? order.updatedAt
        ? formatOrderTimestamp(order.updatedAt)
        : "Delivered"
      : "Pending";

  return [
    {
      key: "placed",
      label: "Order Placed",
      detail: placedText,
      state: stepState(0),
    },
    {
      key: "accepted",
      label: "Order Accepted",
      detail: acceptedDetail,
      state: stepState(1),
    },
    {
      key: "preparing",
      label: "Preparing",
      detail: preparingDetail,
      state: stepState(2),
    },
    {
      key: "ready",
      label: "Ready for Pickup",
      detail: readyDetail,
      state: stepState(3),
    },
    {
      key: "completed",
      label: "Completed",
      detail: completedDetail,
      state: stepState(4),
    },
  ];
}

function renderStageIcon(key: string, state: "completed" | "current" | "pending") {
  if (state === "completed" || (state === "current" && key === "placed")) {
    return <Check className="w-5 h-5 stroke-[2.6]" aria-hidden="true" />;
  }
  switch (key) {
    case "placed":
      return <Clock className="w-5 h-5" aria-hidden="true" />;
    case "accepted":
      return <ChefHat className="w-5 h-5" aria-hidden="true" />;
    case "preparing":
      return <CookingPot className="w-5 h-5" aria-hidden="true" />;
    case "ready":
      return <Package className="w-5 h-5" aria-hidden="true" />;
    default:
      return <Bike className="w-5 h-5" aria-hidden="true" />;
  }
}

function TrackOrderPage() {
  const apiMode = shouldUseBackendApi();
  const order = storefrontOrdersService.useCurrentOrder();
  const catalog = useMenuCatalog();
  const [loading, setLoading] = useState(() => !order && apiMode);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!apiMode) return;
    let active = true;
    void storefrontOrdersService
      .fetchCurrentOrder()
      .catch(() => null)
      .finally(() => {
        if (active) setLoading(false);
      });

    if (catalog.products.length === 0) {
      void menuService.listProducts().catch(() => {});
    }

    const unsub = realtimeService.subscribe({
      onOrderEvent: (_ev, updated) => {
        storefrontOrdersService.applyRealtimeOrder(updated);
      },
      onSyncOrders: (synced) => {
        storefrontOrdersService.applySyncOrders(synced);
      },
    });
    return () => {
      active = false;
      unsub();
    };
  }, [apiMode, catalog.products.length]);

  useEffect(() => {
    if (!apiMode || !order?.id) return;
    return realtimeService.subscribeToOrder(order.id, (snap) => {
      storefrontOrdersService.applyRealtimeOrder(snap);
    });
  }, [apiMode, order?.id]);

  useEffect(() => {
    setNowMs(Date.now());
  }, [order?.status, order?.estimatedReadyAt, order?.serverClockOffsetMs]);

  useEffect(() => {
    if (order?.status !== "Preparing" || !order.estimatedReadyAt) return;

    const syncClock = () => setNowMs(Date.now());
    const intervalId = window.setInterval(syncClock, 1000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncClock();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", syncClock);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", syncClock);
    };
  }, [order?.status, order?.estimatedReadyAt]);

  if (loading && !order) {
    return (
      <div className="bg-warm-cream text-light-on-surface font-body antialiased min-h-screen flex flex-col items-center justify-center gap-gutter-md p-gutter-lg">
        <BrandLogo variant="auth" compact surface="light" />
        <p role="status" className="font-body text-body-md text-light-on-surface-variant">
          Loading live order tracker...
        </p>
      </div>
    );
  }

  if (!order) {
    return (
      <OrderEmptyState
        title="No order to track"
        message="Your next kitchen adventure starts on our menu."
      />
    );
  }

  const countdown = getEstimatedPrepCountdown(
    order,
    nowMs,
    storefrontOrdersService.presentation(order).remainingMinutes,
  );
  const steps = buildTrackerSteps(order);
  const isTerminated = order.status === "Cancelled" || order.status === "Rejected";
  const showActiveCountdownBadge =
    order.status === "Preparing" && countdown.mode !== "hidden" && Boolean(countdown.text);
  const hasCoordinates = areValidCoordinates(order.latitude, order.longitude);
  const mapUrl = hasCoordinates ? buildExternalMapUrl(order.latitude!, order.longitude!) : null;
  const fullAddress =
    order.formattedAddress &&
    order.formattedAddress.trim() &&
    !order.address.includes(order.formattedAddress.trim())
      ? `${order.address}, ${order.formattedAddress}`
      : order.address;

  const findProductThumbnail = (productId?: string, itemName?: string): string | undefined => {
    const matched = catalog.products.find(
      (p) =>
        (productId && (p.id === productId || p.slug === productId || p._id === productId)) ||
        (itemName && p.name === itemName),
    );
    return matched ? resolveImageUrl(matched.image) : undefined;
  };

  return (
    <div className="bg-warm-cream text-[#2b1810] font-body antialiased min-h-screen flex flex-col">
      {/* Dedicated Tracking Top Header */}
      <header className="sticky top-0 z-40 bg-primary-red text-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 h-16 sm:h-[72px] flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 shrink-0">
            <BrandLogo variant="header" compact surface="red" />
            <span className="font-display text-lg sm:text-[22px] font-bold tracking-tight text-white whitespace-nowrap">
              House of Munch
            </span>
          </Link>
          <Link
            to="/orders"
            className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 rounded-full bg-primary-yellow text-[#23150e] font-label text-xs sm:text-sm font-semibold shadow-xs hover:brightness-95 transition whitespace-nowrap"
          >
            <List className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>All My Orders</span>
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 w-full bg-warm-cream relative overflow-x-clip flex flex-col justify-between"
      >
        <TrackOrderSideDoodles />

        <div className="relative z-10 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-10 pt-8 sm:pt-11 pb-14 sm:pb-20 flex flex-col gap-6 sm:gap-8">
          {/* Centered Heading */}
          <header className="flex flex-col items-center text-center">
            <h1 className="font-display text-3xl sm:text-[40px] leading-tight font-bold text-[#2b1810] inline-flex items-center justify-center flex-wrap gap-2.5">
              <span
                className="w-9 h-9 rounded-full border-2 border-primary-red/80 bg-[#fdeceb] text-primary-red inline-flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <MapPinned className="w-5 h-5" />
              </span>
              <span>Track Your Order</span>
              <CartHeadingAccent />
            </h1>
            <p className="font-body text-sm sm:text-base text-[#5c4b43] mt-1.5 max-w-lg">
              Follow your order in real-time, from kitchen to delivery.
            </p>
          </header>

          {/* Card 1: Live Kitchen Progress */}
          <section
            aria-label="Live Kitchen Progress"
            className="rounded-3xl bg-white border border-[#f0e5d4] shadow-[0_8px_28px_rgba(43,24,16,0.06)] p-5 sm:p-8 flex flex-col gap-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Utensils className="w-5 h-5 text-primary-red shrink-0" aria-hidden="true" />
                <h2 className="font-headline text-xl sm:text-2xl font-bold text-[#2b1810]">
                  Live Kitchen Progress
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {showActiveCountdownBadge ? (
                  <div
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-xs sm:text-sm font-semibold tabular-nums ${
                      countdown.mode === "delayed"
                        ? "bg-[#fce6e4] text-primary-red border border-[#f2bdb9]"
                        : "bg-primary-yellow text-[#23150e]"
                    }`}
                  >
                    <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span data-testid="prep-countdown-value">{countdown.text}</span>
                  </div>
                ) : null}
                <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-[#faebd3] border border-[#eedbb9] font-mono text-xs sm:text-sm font-semibold text-[#5a3b20]">
                  Order #{order.id}
                </span>
              </div>
            </div>

            {isTerminated ? (
              <div
                role="alert"
                data-testid="terminal-order-banner"
                className="rounded-2xl bg-[#fdf0ef] border border-[#f4c6c2] p-4 sm:p-5 flex items-start gap-3"
              >
                <XCircle className="w-5 h-5 text-primary-red shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex flex-col gap-1">
                  <p className="font-title text-base sm:text-lg font-bold text-[#7a1b14]">
                    {order.status === "Rejected" ? "Order Rejected" : "Order Cancelled"}
                  </p>
                  <p className="font-body text-sm text-[#6b3935]">
                    {order.status === "Rejected"
                      ? order.rejectionReason || "This order could not be accepted by the kitchen."
                      : order.cancellationReason || "This order was cancelled."}
                    {order.paymentStatus !== "pending"
                      ? ` • Payment: ${formatPaymentStatus(order.paymentStatus)}`
                      : ""}
                  </p>
                </div>
              </div>
            ) : null}

            {/* Desktop Horizontal 5-Stage Progress Tracker */}
            <div className="hidden md:flex items-start justify-between w-full pt-2">
              {steps.map((step, index) => {
                const isCompleted = step.state === "completed";
                const isCurrent = step.state === "current";
                const circleActive = isCompleted || isCurrent;
                const nextStep = steps[index + 1];
                const segmentDone =
                  nextStep && (nextStep.state === "completed" || nextStep.state === "current");

                return (
                  <Fragment key={step.key}>
                    <div className="flex flex-col items-center text-center w-36 shrink-0">
                      <div
                        className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                          isCompleted
                            ? "bg-primary-red text-white shadow-sm"
                            : isCurrent
                              ? step.key === "placed"
                                ? "bg-primary-red text-white ring-4 ring-primary-yellow/60 shadow-sm"
                                : "bg-primary-yellow text-[#23150e] ring-4 ring-primary-yellow/40 shadow-sm"
                              : "bg-[#f4eee5] text-[#6d645e] border border-[#e3d9cb]"
                        }`}
                      >
                        {renderStageIcon(step.key, step.state)}
                      </div>
                      <div
                        className={`mt-3 px-3.5 py-2 rounded-xl transition-colors w-full ${
                          isCurrent ? "bg-[#fce7a2]" : "bg-transparent"
                        }`}
                      >
                        <p
                          className={`font-title text-sm font-bold leading-snug ${
                            circleActive ? "text-[#2b1810]" : "text-[#4f4641]"
                          }`}
                        >
                          {step.label}
                        </p>
                        <p
                          className={`font-body text-xs mt-0.5 tabular-nums ${
                            isCurrent
                              ? "text-[#5a3b14] font-medium"
                              : circleActive
                                ? "text-[#6f5d54]"
                                : "text-[#8e847e]"
                          }`}
                        >
                          {step.detail}
                        </p>
                      </div>
                    </div>

                    {index < steps.length - 1 ? (
                      <div
                        aria-hidden="true"
                        className={`flex-1 h-[3px] mt-[21px] -mx-3 rounded-full ${
                          segmentDone ? "bg-primary-red" : "bg-[#dcd7d0]"
                        }`}
                      />
                    ) : null}
                  </Fragment>
                );
              })}
            </div>

            {/* Mobile Vertical 5-Stage Progress Tracker */}
            <div className="flex flex-col md:hidden">
              {steps.map((step, index) => {
                const isCompleted = step.state === "completed";
                const isCurrent = step.state === "current";
                const circleActive = isCompleted || isCurrent;
                const nextStep = steps[index + 1];
                const segmentDone =
                  nextStep && (nextStep.state === "completed" || nextStep.state === "current");

                return (
                  <div key={step.key} className="flex items-stretch gap-3.5">
                    <div className="flex flex-col items-center">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                          isCompleted
                            ? "bg-primary-red text-white shadow-xs"
                            : isCurrent
                              ? step.key === "placed"
                                ? "bg-primary-red text-white ring-4 ring-primary-yellow/60"
                                : "bg-primary-yellow text-[#23150e] ring-4 ring-primary-yellow/40"
                              : "bg-[#f4eee5] text-[#6d645e] border border-[#e3d9cb]"
                        }`}
                      >
                        {renderStageIcon(step.key, step.state)}
                      </div>
                      {index < steps.length - 1 ? (
                        <div
                          aria-hidden="true"
                          className={`w-[3px] flex-1 min-h-5 my-1 rounded-full ${
                            segmentDone ? "bg-primary-red" : "bg-[#dcd7d0]"
                          }`}
                        />
                      ) : null}
                    </div>
                    <div className={`flex-1 pb-4 ${index === steps.length - 1 ? "pb-0" : ""}`}>
                      <div
                        className={`px-3.5 py-2 rounded-xl flex items-center justify-between gap-2 ${
                          isCurrent ? "bg-[#fce7a2]" : "bg-[#faf5ec]"
                        }`}
                      >
                        <p
                          className={`font-title text-sm font-bold ${
                            circleActive ? "text-[#2b1810]" : "text-[#4f4641]"
                          }`}
                        >
                          {step.label}
                        </p>
                        <span className="font-body text-xs text-[#6f5d54] tabular-nums shrink-0">
                          {step.detail}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Active Ready / Delayed Helper Note inside Progress Card */}
            {order.status === "Ready for Pickup" ? (
              <div className="rounded-2xl bg-[#eef8f0] border border-[#c6e5cc] px-4 py-3 flex items-center gap-2.5 text-[#1f5c2e] font-label text-sm font-semibold">
                <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span data-testid="prep-countdown-value">Ready for Pickup</span>
              </div>
            ) : order.status === "Preparing" && countdown.mode === "delayed" ? (
              <div className="rounded-2xl bg-[#fdf3de] border border-[#f0d8a3] px-4 py-2.5 flex items-center gap-2 text-[#734a10] font-body text-xs sm:text-sm">
                <AlertTriangle className="w-4 h-4 shrink-0 text-primary-red" aria-hidden="true" />
                <span>
                  Our kitchen is finishing up your order carefully. Thank you for your patience.
                </span>
              </div>
            ) : null}
          </section>

          {/* Lower Two-Column Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            {/* Left Card: Order Details */}
            <section
              aria-label="Order Details"
              className="rounded-3xl bg-white border border-[#f0e5d4] shadow-[0_8px_28px_rgba(43,24,16,0.06)] p-5 sm:p-8 flex flex-col justify-between gap-5"
            >
              <div className="flex flex-col gap-5">
                <div className="flex items-center gap-2.5">
                  <ShoppingBag className="w-5 h-5 text-primary-red shrink-0" aria-hidden="true" />
                  <h2 className="font-headline text-xl sm:text-2xl font-bold text-[#2b1810]">
                    Order Details
                  </h2>
                </div>

                <ul className="flex flex-col gap-3.5">
                  {order.items.map((item, index) => {
                    const thumbSrc = findProductThumbnail(item.productId, item.name);
                    return (
                      <li
                        key={`${item.name}-${index}`}
                        className="flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden bg-[#faf3e8] border border-[#efe2cd] shrink-0">
                            <SafeImage
                              src={thumbSrc}
                              alt={item.name}
                              fallbackLabel={item.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="font-title text-sm sm:text-base font-bold text-[#2b1810] leading-snug">
                              {item.quantity} × {item.name}
                            </p>
                            {item.note ? (
                              <p className="font-body text-xs text-[#6f5d54] truncate">
                                {item.note}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        <span className="font-title text-sm sm:text-base font-bold text-[#2b1810] tabular-nums shrink-0">
                          {formatMoney(item.total)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="rounded-2xl bg-[#fcf0ef] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
                <span className="font-title text-sm sm:text-base font-bold text-[#2b1810]">
                  {order.paymentStatus === "paid"
                    ? "Paid Online (incl. tax)"
                    : `Order Total (${formatPaymentStatus(order.paymentStatus)})`}
                </span>
                <span className="font-display text-lg sm:text-xl font-bold text-primary-red tabular-nums shrink-0">
                  {formatMoney(order.total)}
                </span>
              </div>
            </section>

            {/* Right Card: Delivery Information */}
            <section
              aria-label="Delivery Information"
              className="rounded-3xl bg-white border border-[#f0e5d4] shadow-[0_8px_28px_rgba(43,24,16,0.06)] p-5 sm:p-8 flex flex-col justify-between gap-5"
            >
              <div className="flex flex-col gap-5">
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-5 h-5 text-primary-red shrink-0" aria-hidden="true" />
                  <h2 className="font-headline text-xl sm:text-2xl font-bold text-[#2b1810]">
                    Delivery Information
                  </h2>
                </div>

                <div className="flex flex-col gap-4">
                  <div className="flex items-start gap-3">
                    <Home className="w-5 h-5 text-primary-red shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="flex flex-col gap-1 min-w-0">
                      <p className="font-body text-sm sm:text-base text-[#2b1810] leading-relaxed break-words">
                        {fullAddress}
                      </p>
                      {order.deliveryInstructions ? (
                        <p className="font-body text-xs sm:text-sm text-[#6f5d54]">
                          Instructions: {order.deliveryInstructions}
                        </p>
                      ) : null}
                      {mapUrl ? (
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-label font-semibold text-primary-red hover:underline w-fit mt-0.5"
                        >
                          <span>
                            View Pinned Location{order.mapPinLabel ? ` (${order.mapPinLabel})` : ""}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  </div>

                  {order.landmark?.trim() ? (
                    <div className="flex items-start gap-3">
                      <Landmark
                        className="w-5 h-5 text-primary-red shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <p className="font-body text-sm sm:text-base text-[#5c4b43]">
                        Landmark: {order.landmark}
                      </p>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="rounded-2xl bg-[#fbf0d9] border border-[#f2deb4] p-4 flex items-start gap-3">
                <Info className="w-5 h-5 text-[#734a10] shrink-0 mt-0.5" aria-hidden="true" />
                <p className="font-body text-xs sm:text-sm text-[#5a3b14] leading-relaxed">
                  {order.manualDispatch?.booked
                    ? `External delivery dispatched${order.manualDispatch.partnerLabel ? ` (${order.manualDispatch.partnerLabel})` : ""}${order.manualDispatch.trackingReference ? ` • Ref: ${order.manualDispatch.trackingReference}` : ""}. Delivery charges are paid directly to the delivery partner.`
                    : "Once marked Ready for Pickup, your order is handed off to the external delivery partner. Delivery charges are paid directly to the delivery partner."}
                </p>
              </div>
            </section>
          </div>
        </div>

        <CartPageBottomWave />
      </main>

      <StorefrontFooter />
    </div>
  );
}
