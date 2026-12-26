import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ManagerShell } from "@/components/layout/ManagerShell";
import { toast } from "sonner";
import { shouldUseBackendApi } from "@/services/api";
import { orderService } from "@/services/order-service";
import { mapBackendOrder } from "@/services/backend-mappers";
import { realtimeService } from "@/services/realtime-service";
import { useOrder, orderActions } from "@/stores/orders-store";
import { MAX_PREP_EXTENSION } from "@/lib/pricing";
import { getEstimatedPrepCountdown } from "@/lib/prep-countdown";
import {
  formatOrderTimestamp,
  getAllowedStageActions,
  getOrderStageMetadata,
  resolveOrderBackendStatus,
} from "@/lib/order-workflow";
import { managerOrdersService } from "@/services/manager-orders-service";
import { ManagerOrderActions } from "@/components/manager/ManagerOrderActions";
import { OrdersModal } from "@/components/admin/OrdersModal";
import { privateHead } from "@/lib/seo";

export const Route = createFileRoute("/manager/orders/$orderId")({
  head: () =>
    privateHead(
      "Manager — Order Details | House of Munch",
      "Manager order details and operations view.",
    ),
  component: ManagerPage,
});

function ManagerPage() {
  const apiMode = shouldUseBackendApi();
  const { orderId } = Route.useParams();
  const order = useOrder(orderId);
  const [loading, setLoading] = useState(() => !order && apiMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [extendModalOpen, setExtendModalOpen] = useState(false);
  const [extending, setExtending] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadOrder = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setLoadError(null);
    try {
      await orderService.getManager(orderId);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load order.");
    } finally {
      setLoading(false);
    }
  }, [apiMode, orderId]);

  useEffect(() => {
    setExtendModalOpen(false);
    if (!apiMode) return;
    void loadOrder();
    const unsubGlobal = realtimeService.subscribe({
      onKitchenUpdate: (raw) => {
        const mapped = mapBackendOrder(raw);
        if (mapped.id === orderId || mapped._id === orderId) {
          orderActions.upsertOrder(mapped);
        }
      },
      onOrderEvent: (_ev, updated) => {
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
  }, [apiMode, orderId, loadOrder]);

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

  async function handleExtendPrep(minutes: number) {
    if (!order || extending) return;
    if (!apiMode) {
      const added = orderActions.extendPrep(order.id, minutes);
      setExtendModalOpen(false);
      toast(
        added
          ? `Demo: added ${added} minutes of prep time — no real SMS was sent.`
          : `Maximum prep extension reached (${MAX_PREP_EXTENSION} minutes total).`,
      );
      return;
    }
    setExtending(true);
    try {
      const updated = await orderService.extendManagerPrep(order.id, minutes);
      setExtendModalOpen(false);
      toast.success(`Prep extended (+${updated.prepExtension}m total).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not extend preparation time.");
    } finally {
      setExtending(false);
    }
  }

  if (loading && !order) {
    return (
      <ManagerShell active="orders" page="orderDetails">
        <main className="p-gutter-lg flex flex-col gap-gutter-md">
          <h1 className="font-headline text-headline-md text-light-on-surface">Order Details</h1>
          <p role="status" className="font-body text-body-md text-light-on-surface-variant">
            Loading kitchen order...
          </p>
        </main>
      </ManagerShell>
    );
  }
  if (loadError && !order) {
    return (
      <ManagerShell active="orders" page="orderDetails">
        <main className="p-gutter-lg flex flex-col gap-gutter-md">
          <h1 className="font-headline text-headline-md text-light-on-surface">Order Details</h1>
          <p role="alert" className="font-body text-body-md text-error">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void loadOrder()}
            className="min-h-11 w-fit inline-flex items-center px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
          >
            Retry
          </button>
        </main>
      </ManagerShell>
    );
  }
  if (!order)
    return (
      <ManagerShell active="orders" page="orderDetails">
        <main className="p-gutter-lg flex flex-col gap-gutter-md">
          <h1 className="font-headline text-headline-md">Order not found</h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            No kitchen order exists with ID {orderId}.
          </p>
          <Link to="/manager/orders" className="font-label text-label-lg text-light-primary">
            ← Orders
          </Link>
        </main>
      </ManagerShell>
    );

  const stageMeta = getOrderStageMetadata(order);
  const backendStage = resolveOrderBackendStatus(order);
  const allowedActions = getAllowedStageActions(order, "manager");
  const countdown = getEstimatedPrepCountdown(order, nowMs);

  return (
    <ManagerShell active="orders" page="orderDetails">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap gap-gutter-md items-center justify-between">
        <div className="flex flex-wrap items-center gap-gutter-md">
          <Link
            to="/manager/orders"
            className="inline-flex items-center py-1 font-label text-label-lg text-light-on-surface-variant hover:text-light-primary"
          >
            ← Orders
          </Link>
          <h1 className="font-headline text-headline-md">Order #{order.id}</h1>
          <span
            data-testid="manager-order-stage-badge"
            className={`px-gutter-md py-gutter-xs rounded-full ${stageMeta.pillClass} font-label text-label-sm`}
          >
            {stageMeta.badgeLabel}
          </span>
        </div>
        <div data-testid="manager-workflow-actions" className="flex flex-wrap gap-gutter-sm">
          <ManagerOrderActions
            order={order}
            {...(allowedActions.includes("extend")
              ? { onOpenExtendPrep: () => setExtendModalOpen(true) }
              : {})}
            hideTerminalLabel
          />
        </div>
      </header>
      <main className="p-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
          <section className="rounded-xl bg-light-secondary-container p-gutter-lg flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-sm text-light-on-secondary-container">
                Kitchen Stage &amp; Prep Schedule
              </span>
              <span className="font-label text-label-sm text-light-on-secondary-container">
                {stageMeta.stageSubtitle}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md pt-gutter-xs">
              <div>
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  Estimated Prep
                </span>
                <p className="font-headline text-headline-md text-light-on-secondary-container tabular-nums">
                  {order.prepMinutes + order.prepExtension} mins
                  {order.prepExtension > 0 ? ` (+${order.prepExtension}m)` : ""}
                </p>
              </div>
              <div>
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  Started / Ready Target
                </span>
                <p className="font-title text-title-md text-light-on-secondary-container tabular-nums">
                  {formatOrderTimestamp(order.preparingAt)} →{" "}
                  {formatOrderTimestamp(order.estimatedReadyAt)}
                </p>
              </div>
              <div>
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  {backendStage === "PREPARING" ? "Remaining Time" : "Stage Timer"}
                </span>
                <p
                  data-testid="manager-prep-countdown"
                  className={`font-title text-title-md tabular-nums ${countdown.mode === "delayed" ? "text-error" : "text-light-on-secondary-container"}`}
                >
                  {countdown.mode === "hidden"
                    ? stageMeta.shortLabel
                    : (countdown.text ?? stageMeta.shortLabel)}
                </p>
              </div>
            </div>
          </section>
          <section className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-md">Kitchen Prep Checklist</h2>
            <div className="divide-y divide-light-outline-variant">
              {order.items.map((item, index) => (
                <div
                  key={`${item.name}-${index}`}
                  className="py-gutter-sm flex flex-wrap gap-gutter-sm justify-between"
                >
                  <span>
                    {item.quantity}x {item.name}
                    {item.note ? ` (${item.note})` : ""}
                  </span>
                  <span className="font-label text-label-sm text-light-primary">
                    {managerOrdersService.station(item.name)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
        <aside className="lg:col-span-4 rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-md">Handoff Details</h2>
          <p className="font-title text-title-md">{order.customerName}</p>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {order.address.replace(/, Market District$/, "")}
          </p>
          {order.landmark ? (
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Landmark: {order.landmark}
            </p>
          ) : null}
          {order.deliveryInstructions ? (
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Instructions: {order.deliveryInstructions}
            </p>
          ) : null}
          <p className="font-body text-body-sm text-light-on-surface-variant" aria-live="polite">
            Stage: {stageMeta.badgeLabel}
            {order.prepExtension > 0
              ? ` • Extended +${order.prepExtension}m / ${MAX_PREP_EXTENSION}m max${apiMode ? "" : " (demo)"}`
              : ""}
          </p>
        </aside>
      </main>
      <OrdersModal
        open={extendModalOpen && allowedActions.includes("extend")}
        onClose={() => setExtendModalOpen(false)}
        id="manager-extend-modal"
        label="Extend Preparation Time"
      >
        <div className="max-w-md w-full max-h-[90vh] overflow-y-auto rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-2xl flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Extend Preparation Time
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Maximum allowed extension per order is <strong>{MAX_PREP_EXTENSION} minutes</strong>.
          </p>
          <div className="flex gap-gutter-sm">
            <button
              type="button"
              disabled={order.prepExtension >= MAX_PREP_EXTENSION || extending}
              onClick={() => void handleExtendPrep(5)}
              className="flex-1 py-gutter-sm rounded-full bg-light-surface-container font-label text-label-lg disabled:opacity-50"
            >
              +5 mins
            </button>
            <button
              type="button"
              disabled={order.prepExtension >= MAX_PREP_EXTENSION || extending}
              onClick={() => void handleExtendPrep(10)}
              className="flex-1 py-gutter-sm rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-lg disabled:opacity-50"
            >
              +10 mins (Max)
            </button>
          </div>
          <button
            type="button"
            onClick={() => setExtendModalOpen(false)}
            className="text-center font-label text-label-sm text-light-on-surface-variant pt-gutter-xs"
          >
            Cancel
          </button>
        </div>
      </OrdersModal>
    </ManagerShell>
  );
}
