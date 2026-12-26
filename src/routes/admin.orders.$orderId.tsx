import { createFileRoute, Link } from "@tanstack/react-router";
import { pricingService } from "@/services/pricing-service";
import { shouldUseBackendApi } from "@/services/api";
import { orderService } from "@/services/order-service";
import { paymentsService } from "@/services/admin-payments-service";
import { realtimeService } from "@/services/realtime-service";
import { mapFrontendStatusToBackend } from "@/services/backend-mappers";
import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/layout/AdminShell";
import { toast } from "sonner";
import { useOrder, orderActions } from "@/stores/orders-store";
import type { OrderStatus } from "@/types";
import { OrdersModal } from "@/components/admin/OrdersModal";
import { formatMoney, MAX_PREP_EXTENSION } from "@/lib/pricing";
import { getEstimatedPrepCountdown } from "@/lib/prep-countdown";
import {
  formatOrderTimestamp,
  getAllowedStageActions,
  getOrderStageMetadata,
  resolveOrderBackendStatus,
} from "@/lib/order-workflow";
import { buildExternalMapUrl, areValidCoordinates } from "@/lib/maps/providers";
import { Icon } from "@/components/common/Icon";
import { privateHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/orders/$orderId")({
  head: () =>
    privateHead(
      "Admin — Order Details & Management | House of Munch",
      "Manage House of Munch orders in the owner admin portal.",
    ),
  component: Page,
});

function Page() {
  const apiMode = shouldUseBackendApi();
  const { orderId } = Route.useParams();
  const order = useOrder(orderId);
  const [modal, setModal] = useState<"reject" | "extend" | null>(null);
  const [actionNote, setActionNote] = useState("");
  const [loading, setLoading] = useState(() => !order && apiMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [partnerLabel, setPartnerLabel] = useState("");
  const [trackingRef, setTrackingRef] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fetchOrder = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setLoadError(null);
    try {
      const loaded = await orderService.getAdmin(orderId);
      setPartnerLabel(loaded.manualDispatch?.partnerLabel ?? "");
      setTrackingRef(loaded.manualDispatch?.trackingReference ?? "");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load order.");
    } finally {
      setLoading(false);
    }
  }, [apiMode, orderId]);

  useEffect(() => {
    setModal(null);
    setActionNote("");
    if (!apiMode) return;
    void fetchOrder();
    const unsubGlobal = realtimeService.subscribe({
      onOrderEvent: (_e, updated) => {
        if (updated.id === orderId || updated._id === orderId) {
          orderActions.upsertOrder(updated);
        }
      },
    });
    const unsubOrder = realtimeService.subscribeToOrder(orderId, (snap) => {
      orderActions.upsertOrder(snap);
    });
    return () => {
      unsubOrder();
      unsubGlobal();
    };
  }, [apiMode, orderId, fetchOrder]);

  useEffect(() => {
    setNowMs(Date.now());
  }, [order?.status, order?.estimatedReadyAt, order?.serverClockOffsetMs]);

  useEffect(() => {
    if (order?.status !== "Preparing" || !order.estimatedReadyAt) return;
    const syncClock = () => setNowMs(Date.now());
    const intervalId = window.setInterval(syncClock, 1000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") syncClock();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", syncClock);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", syncClock);
    };
  }, [order?.status, order?.estimatedReadyAt]);

  async function changeStatus(status: OrderStatus) {
    if (!order || busy) return;
    if (!apiMode) {
      orderActions.setStatus(order.id, status);
      setModal(null);
      const note = `Demo: order moved to ${getOrderStageMetadata(mapFrontendStatusToBackend(status)).shortLabel}.`;
      setActionNote(note);
      toast.info(note);
      return;
    }
    setBusy(true);
    try {
      const backendStatus = mapFrontendStatusToBackend(status);
      const updated = await orderService.updateAdminStatus(
        order.id,
        backendStatus,
        status === "Rejected" ? "Rejected by owner admin." : undefined,
      );
      setModal(null);
      const msg = `Order #${updated.id} moved to ${getOrderStageMetadata(updated).shortLabel}.`;
      setActionNote(msg);
      toast.success(msg);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update order status.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelOrder() {
    if (!order || busy || !apiMode) return;
    setBusy(true);
    try {
      const updated = await orderService.cancelAdminOrder(order.id, "Cancelled by owner admin.");
      setModal(null);
      setActionNote(`Order #${updated.id} cancelled.`);
      toast.success(`Order #${updated.id} cancelled.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel order.");
    } finally {
      setBusy(false);
    }
  }

  async function initiateRefund() {
    if (!order || busy || !apiMode) return;
    setBusy(true);
    try {
      const updated = await paymentsService.initiateRefund(
        order.id,
        "Admin-authorized refund from Order Details.",
      );
      orderActions.upsertOrder(updated);
      toast.success("Refund initiated via Razorpay.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not initiate refund.");
    } finally {
      setBusy(false);
    }
  }

  async function saveDispatch() {
    if (!order || busy || !apiMode) return;
    setBusy(true);
    try {
      await orderService.updateAdminDelivery(order.id, {
        booked: true,
        ...(partnerLabel.trim() ? { partnerLabel: partnerLabel.trim() } : {}),
        ...(trackingRef.trim() ? { trackingReference: trackingRef.trim() } : {}),
      });
      toast.success("Manual dispatch recorded.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save delivery dispatch.");
    } finally {
      setBusy(false);
    }
  }

  async function extend(minutes: number) {
    if (!order || busy) return;
    if (!apiMode) {
      const added = orderActions.extendPrep(order.id, minutes);
      setActionNote(
        added
          ? `Demo: preparation extended by ${added} minutes. No real SMS was sent.`
          : "Maximum extension of 10 minutes reached.",
      );
      setModal(null);
      toast.info(
        added
          ? `Demo: added ${added} minutes; no real SMS sent.`
          : "Maximum extension of 10 minutes reached.",
      );
      return;
    }
    setBusy(true);
    try {
      const updated = await orderService.extendAdminPrep(order.id, minutes);
      setModal(null);
      const msg = `Preparation extended (+${updated.prepExtension}m total).`;
      setActionNote(msg);
      toast.success(msg);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not extend preparation time.");
    } finally {
      setBusy(false);
    }
  }

  if (loading && !order) {
    return (
      <AdminShell active="orders" page="orderDetails">
        <main className="p-gutter-lg flex flex-col gap-gutter-md">
          <h1 className="font-headline text-headline-md text-light-on-surface">Order Details</h1>
          <p role="status" className="font-body text-body-md text-light-on-surface-variant">
            Loading order details...
          </p>
        </main>
      </AdminShell>
    );
  }
  if (loadError && !order) {
    return (
      <AdminShell active="orders" page="orderDetails">
        <main className="p-gutter-lg flex flex-col gap-gutter-md">
          <h1 className="font-headline text-headline-md text-light-on-surface">Order Details</h1>
          <p role="alert" className="font-body text-body-md text-error">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void fetchOrder()}
            className="min-h-11 w-fit inline-flex items-center px-gutter-lg py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
          >
            Retry
          </button>
        </main>
      </AdminShell>
    );
  }
  if (!order)
    return (
      <AdminShell active="orders" page="orderDetails">
        <main className="p-gutter-lg">
          <h1 className="font-headline text-headline-md">Order not found</h1>
          <Link to="/admin/orders" className="text-light-primary">
            Back to Orders
          </Link>
        </main>
      </AdminShell>
    );

  const stageMeta = getOrderStageMetadata(order);
  const backendStage = resolveOrderBackendStatus(order);
  const allowedActions = getAllowedStageActions(order, "admin");
  const countdown = getEstimatedPrepCountdown(order, nowMs);
  const showRefundAction =
    apiMode &&
    (order.paymentStatus === "paid" || order.paymentStatus === "refund_pending") &&
    (backendStage === "CANCELLED" || backendStage === "REJECTED");

  return (
    <AdminShell active="orders" page="orderDetails">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-md">
          <Link
            to="/admin/orders"
            className="inline-flex items-center gap-gutter-xs py-1 font-label text-label-lg text-light-on-surface-variant hover:text-light-primary"
          >
            <Icon name="arrow_back" className="text-title-lg" />
            <span>Orders</span>
          </Link>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Order #{order.id}
          </h1>
          <span
            id="prep-badge"
            data-testid="admin-order-stage-badge"
            className={`px-gutter-md py-gutter-xs rounded-full ${stageMeta.pillClass} font-label text-label-sm`}
          >
            {stageMeta.badgeLabel}
          </span>
          {order.isArchived ? (
            <span className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm">
              Archived
            </span>
          ) : null}
        </div>
        <div
          data-testid="admin-workflow-actions"
          className="flex flex-wrap items-center gap-gutter-sm"
        >
          {allowedActions.includes("accept") ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void changeStatus("Accepted")}
              className="px-gutter-lg py-gutter-xs rounded-full bg-success text-on-success font-label text-label-sm shadow-sm hover:opacity-90 disabled:opacity-60"
            >
              Accept Order
            </button>
          ) : null}
          {allowedActions.includes("reject") ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => setModal("reject")}
              className="px-gutter-lg py-gutter-xs rounded-full bg-error text-on-error font-label text-label-sm shadow-sm hover:opacity-90 disabled:opacity-60"
            >
              Reject Order
            </button>
          ) : null}
          {allowedActions.includes("extend") ? (
            <button
              type="button"
              disabled={busy || order.prepExtension >= MAX_PREP_EXTENSION}
              onClick={() => setModal("extend")}
              className="px-gutter-lg py-gutter-xs rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm shadow-sm hover:brightness-95 disabled:opacity-50"
            >
              {order.prepExtension >= MAX_PREP_EXTENSION
                ? `Prep Extended (+${MAX_PREP_EXTENSION}m max)`
                : "Extend Prep Time"}
            </button>
          ) : null}
          {allowedActions.includes("start_prep") ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void changeStatus("Preparing")}
              className="px-gutter-lg py-gutter-xs rounded-full bg-warning text-on-warning font-label text-label-sm shadow-sm hover:opacity-90 disabled:opacity-60"
            >
              Start Preparation
            </button>
          ) : null}
          {allowedActions.includes("mark_ready") ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void changeStatus("Ready for Pickup")}
              className="px-gutter-lg py-gutter-xs rounded-full bg-success text-on-success font-label text-label-sm shadow-sm hover:opacity-90 disabled:opacity-60"
            >
              Mark Ready for Pickup
            </button>
          ) : null}
          {allowedActions.includes("complete") ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void changeStatus("Completed")}
              className="px-gutter-lg py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm shadow-sm hover:opacity-90 disabled:opacity-60"
            >
              Complete Order
            </button>
          ) : null}
        </div>
      </header>
      <main className="p-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
          {/* Authoritative Preparation Time Card */}
          <section className="rounded-xl bg-light-secondary-container p-gutter-lg flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-sm text-light-on-secondary-container">
                Preparation Time &amp; Stage Progress
              </span>
              <span className="font-label text-label-sm text-light-on-secondary-container">
                {stageMeta.stageSubtitle}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-gutter-md pt-gutter-xs">
              <div>
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  Suggested Prep Time
                </span>
                <p className="font-headline text-headline-md text-light-on-secondary-container tabular-nums">
                  <span id="prep-mins">{order.prepMinutes + order.prepExtension}</span> mins
                  {order.prepExtension > 0 ? ` (+${order.prepExtension}m)` : ""}
                </p>
              </div>
              <div>
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  Prep Started At
                </span>
                <p className="font-title text-title-md text-light-on-secondary-container tabular-nums">
                  {formatOrderTimestamp(order.preparingAt)}
                </p>
              </div>
              <div>
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  Estimated Ready At
                </span>
                <p className="font-title text-title-md text-light-on-secondary-container tabular-nums">
                  {formatOrderTimestamp(order.estimatedReadyAt)}
                </p>
              </div>
              <div>
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  {backendStage === "PREPARING" ? "Remaining Time" : "Stage Timer"}
                </span>
                <p
                  data-testid="admin-prep-countdown"
                  className={`font-title text-title-md tabular-nums ${countdown.mode === "delayed" ? "text-error" : "text-light-on-secondary-container"}`}
                >
                  {countdown.mode === "hidden"
                    ? stageMeta.shortLabel
                    : (countdown.text ?? stageMeta.shortLabel)}
                </p>
              </div>
            </div>
            <p
              id="notif-status"
              className="font-body text-body-sm text-light-on-secondary-container"
            >
              {actionNote || order.notification}
            </p>
          </section>
          {/* Ordered Products */}
          <section className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant shadow-sm flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Ordered Products
            </h2>
            <div className="divide-y divide-light-outline-variant">
              {order.items.map((item, i) => (
                <div key={i} className="py-gutter-sm flex justify-between">
                  <span>
                    {item.quantity}x {item.name}
                    {item.note ? ` (${item.note})` : ""}
                  </span>
                  <span className="tabular-nums font-bold">{formatMoney(item.total)}</span>
                </div>
              ))}
            </div>
            <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-xs">
              <div className="flex justify-between text-body-sm text-light-on-surface-variant">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatMoney(order.subtotal)}</span>
              </div>
              <div className="flex justify-between text-body-sm text-light-on-surface-variant">
                <span>{pricingService.orderTaxLabel()}</span>
                <span className="tabular-nums">{formatMoney(order.tax)}</span>
              </div>
              <div className="flex justify-between font-title text-title-lg">
                <span>Total Paid Online</span>
                <span className="tabular-nums text-light-primary">{formatMoney(order.total)}</span>
              </div>
            </div>
          </section>
        </div>
        <aside className="lg:col-span-4 flex flex-col gap-gutter-lg">
          <section className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant shadow-sm flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Customer &amp; Delivery
            </h2>
            <p className="font-title text-title-md">{order.customerName}</p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              Contact: {order.customerPhone || "No phone"} • {order.payment}
            </p>
            <p className="font-body text-body-sm text-light-on-surface mt-gutter-xs">
              {order.address}
            </p>
            {order.formattedAddress && order.formattedAddress !== order.address ? (
              <p className="font-body text-body-xs text-light-on-surface-variant">
                Map Address: {order.formattedAddress}
              </p>
            ) : null}
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Landmark: {order.landmark || "—"}
            </p>
            {order.mapPinLabel ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Map Pin Label: {order.mapPinLabel}
              </p>
            ) : null}
            {order.deliveryInstructions ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Delivery Instructions: {order.deliveryInstructions}
              </p>
            ) : null}
            {areValidCoordinates(order.latitude, order.longitude) ? (
              <div className="mt-gutter-sm pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-xs">
                <p className="font-mono text-xs text-light-on-surface tabular-nums">
                  Coordinates: {order.latitude!.toFixed(6)}, {order.longitude!.toFixed(6)}
                </p>
                <a
                  href={buildExternalMapUrl(order.latitude!, order.longitude!)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 w-fit px-3 py-1.5 rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm font-semibold hover:brightness-95 transition"
                >
                  <Icon name="location_on" className="text-base text-primary-red" />
                  <span>View on Map</span>
                  <Icon name="open_in_new" className="text-xs" />
                </a>
              </div>
            ) : (
              <p className="font-body text-body-xs text-light-on-surface-variant mt-gutter-xs">
                No map coordinates attached to this order.
              </p>
            )}
          </section>
          {(apiMode && backendStage === "PENDING_PAYMENT" && order.canCancel) ||
          showRefundAction ? (
            <section className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant shadow-sm flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Payment &amp; Refund Controls
              </h2>
              {apiMode && backendStage === "PENDING_PAYMENT" && order.canCancel ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void cancelOrder()}
                  className="w-full py-gutter-sm rounded-full border border-error text-error font-label text-label-sm disabled:opacity-60"
                >
                  Cancel Unpaid Order
                </button>
              ) : null}
              {showRefundAction ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void initiateRefund()}
                  className="w-full py-gutter-sm rounded-full bg-error text-on-error font-label text-label-sm disabled:opacity-60"
                >
                  Initiate Razorpay Refund
                </button>
              ) : null}
            </section>
          ) : null}
          {apiMode ? (
            <section className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant shadow-sm flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Manual External Dispatch
              </h2>
              <input
                type="text"
                placeholder="Delivery Partner (e.g. Porter / Dunzo)"
                value={partnerLabel}
                onChange={(e) => setPartnerLabel(e.target.value)}
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-sm"
              />
              <input
                type="text"
                placeholder="Tracking / Ride Reference"
                value={trackingRef}
                onChange={(e) => setTrackingRef(e.target.value)}
                className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-sm"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveDispatch()}
                className="w-full py-gutter-sm rounded-full bg-light-surface-container text-light-on-surface font-label text-label-sm disabled:opacity-60"
              >
                {order.manualDispatch?.booked ? "Update Dispatch Record" : "Mark Handed to Partner"}
              </button>
            </section>
          ) : null}
        </aside>
      </main>
      {/* Extend Prep Time Modal (Max 10 mins, awaiting acceptance only) */}
      <OrdersModal
        open={modal === "extend" && allowedActions.includes("extend")}
        onClose={() => setModal(null)}
        id="extend-modal"
        label="Extend Preparation Time"
      >
        <div className="max-w-md w-full max-h-[90vh] overflow-y-auto rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-2xl flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Extend Preparation Time
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Maximum allowed extension per order is <strong>{MAX_PREP_EXTENSION} minutes</strong>.
            The updated estimate is persisted and shared immediately.
          </p>
          {order.prepExtension >= MAX_PREP_EXTENSION ? (
            <p className="text-error font-body text-body-sm">
              Maximum extension of {MAX_PREP_EXTENSION} minutes reached.
            </p>
          ) : null}
          <div className="flex gap-gutter-sm">
            <button
              type="button"
              disabled={order.prepExtension >= MAX_PREP_EXTENSION || busy}
              onClick={() => void extend(5)}
              className="flex-1 py-gutter-sm rounded-full bg-light-surface-container font-label text-label-lg disabled:opacity-50"
            >
              +5 mins
            </button>
            <button
              type="button"
              disabled={order.prepExtension >= MAX_PREP_EXTENSION || busy}
              onClick={() => void extend(10)}
              className="flex-1 py-gutter-sm rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-lg disabled:opacity-50"
            >
              +10 mins (Max)
            </button>
          </div>
          <button
            type="button"
            onClick={() => setModal(null)}
            className="text-center font-label text-label-sm text-light-on-surface-variant pt-gutter-xs"
          >
            Cancel
          </button>
        </div>
      </OrdersModal>
      {/* Reject Order Confirmation Modal (Stage 1 Admin only) */}
      <OrdersModal
        open={modal === "reject" && allowedActions.includes("reject")}
        onClose={() => setModal(null)}
        id="reject-modal"
        label="Reject Order"
      >
        <div className="max-w-md w-full max-h-[90vh] overflow-y-auto rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-2xl flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Reject Order #{order.id}?
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Rejecting a paid order moves it to a terminal Rejected state and flags it for refund (
            {formatMoney(order.total)}).
          </p>
          <div className="flex gap-gutter-sm pt-gutter-sm">
            <button
              type="button"
              onClick={() => setModal(null)}
              className="flex-1 py-gutter-sm rounded-full bg-light-surface-container text-light-on-surface font-label text-label-sm"
            >
              Keep Order
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void changeStatus("Rejected")}
              className="flex-1 py-gutter-sm rounded-full bg-error text-on-error font-label text-label-sm disabled:opacity-60"
            >
              Confirm Reject
            </button>
          </div>
        </div>
      </OrdersModal>
    </AdminShell>
  );
}
