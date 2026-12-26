import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Archive, RotateCcw, Trash2 } from "lucide-react";
import { AdminShell } from "@/components/layout/AdminShell";
import { toast } from "sonner";
import { shouldUseBackendApi } from "@/services/api";
import { orderService } from "@/services/order-service";
import { realtimeService } from "@/services/realtime-service";
import { mapFrontendStatusToBackend } from "@/services/backend-mappers";
import { useOrders, statusCounts, summarizeItems, orderActions } from "@/stores/orders-store";
import type { Order, OrderStatus } from "@/types";
import { formatMoney } from "@/lib/pricing";
import { getEstimatedPrepCountdown } from "@/lib/prep-countdown";
import {
  formatOrderTimestamp,
  getAllowedStageActions,
  getOrderStageLabelByFrontendStatus,
} from "@/lib/order-workflow";
import { OrdersModal } from "@/components/admin/OrdersModal";
import { OrdersStatusPill } from "@/components/admin/OrdersStatusPill";
import { paginateItems } from "@/lib/pagination";
import { PaginationControls } from "@/components/common/PaginationControls";
import { Icon } from "@/components/common/Icon";
import { privateHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/orders/")({
  head: () =>
    privateHead(
      "Admin — Orders Management | House of Munch",
      "Manage House of Munch orders in the owner admin portal.",
    ),
  component: Page,
});

const FILTER_ORDER: readonly OrderStatus[] = [
  "New",
  "Accepted",
  "Preparing",
  "Ready for Pickup",
  "Completed",
  "Rejected",
  "Cancelled",
  "Pending",
];

function Page() {
  const apiMode = shouldUseBackendApi();
  const storeOrders = useOrders();
  const activeOrders = storeOrders.filter((o) => !o.isArchived);
  const counts = statusCounts(activeOrders);
  const [viewMode, setViewMode] = useState<"active" | "archived">("active");
  const [filter, setFilter] = useState<OrderStatus | "all">("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(() => apiMode);
  const [error, setError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [archivedOrders, setArchivedOrders] = useState<Order[]>([]);
  const [archivedLoaded, setArchivedLoaded] = useState(false);
  const [archivedLoading, setArchivedLoading] = useState(false);
  const [archivedError, setArchivedError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Order | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [restoringOrderId, setRestoringOrderId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setError(null);
    try {
      await orderService.listAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load orders.");
    } finally {
      setLoading(false);
    }
  }, [apiMode]);

  const loadArchivedOrders = useCallback(async () => {
    if (!apiMode) {
      setArchivedLoaded(true);
      return;
    }
    setArchivedLoading(true);
    setArchivedError(null);
    try {
      const items = await orderService.listAdmin({ archived: true });
      setArchivedOrders(items);
      setArchivedLoaded(true);
    } catch (err) {
      setArchivedError(err instanceof Error ? err.message : "Could not load archived orders.");
    } finally {
      setArchivedLoading(false);
    }
  }, [apiMode]);

  useEffect(() => {
    if (!apiMode) return;
    void loadOrders();
    return realtimeService.subscribe({
      onAdminIncomingOrder: (incomingOrder) => {
        if (incomingOrder.isArchived) return;
        orderActions.upsertOrder(incomingOrder);
        toast.info(`New paid order #${incomingOrder.id} arrived.`);
      },
      onOrderEvent: (_event, updated) => {
        if (updated.isArchived) {
          orderActions.removeOrder(updated._id ?? updated.id);
          return;
        }
        orderActions.upsertOrder(updated);
      },
      onSyncOrders: (synced) => {
        for (const o of synced) {
          if (o.isArchived) orderActions.removeOrder(o._id ?? o.id);
          else orderActions.upsertOrder(o);
        }
      },
    });
  }, [apiMode, loadOrders]);

  const demoArchivedOrders = storeOrders.filter((o) => Boolean(o.isArchived));
  const displayedArchived = apiMode ? archivedOrders : demoArchivedOrders;

  const incoming =
    viewMode === "active"
      ? activeOrders.find((o) =>
          apiMode ? o.backendStatus === "PENDING_ACCEPTANCE" : o.status === "New",
        )
      : undefined;

  const searchNormalized = search.trim().replace(/^#/, "").toLowerCase();
  const baseList =
    viewMode === "archived"
      ? displayedArchived
      : activeOrders.filter((o) => filter === "all" || o.status === filter);

  const visible = baseList.filter((o) =>
    `${o.id} ${o.customerName} ${o.customerPhone} ${summarizeItems(o)}`
      .toLowerCase()
      .includes(searchNormalized),
  );
  const paginated = paginateItems(visible, page, pageSize);

  async function transitionOrder(order: Order, nextFrontendStatus: OrderStatus) {
    if (busyOrderId) return;
    if (!apiMode) {
      orderActions.setStatus(order.id, nextFrontendStatus);
      toast.info(`Demo: order #${order.id} moved to ${nextFrontendStatus}.`);
      return;
    }
    setBusyOrderId(order.id);
    try {
      const targetBackendStatus = mapFrontendStatusToBackend(nextFrontendStatus);
      const updated = await orderService.updateAdminStatus(
        order.id,
        targetBackendStatus,
        nextFrontendStatus === "Rejected" ? "Rejected by owner admin." : undefined,
      );
      toast.success(
        `Order #${updated.id} moved to ${getOrderStageLabelByFrontendStatus(updated.status)}.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update order status.");
    } finally {
      setBusyOrderId(null);
    }
  }

  function openDeleteConfirm(order: Order) {
    setDeleteError(null);
    setPendingDelete(order);
  }

  function closeDeleteConfirm() {
    if (deletingOrderId) return;
    setPendingDelete(null);
    setDeleteError(null);
  }

  async function confirmArchiveOrder() {
    if (!pendingDelete || deletingOrderId) return;
    const targetKey = pendingDelete._id ?? pendingDelete.id;
    setDeletingOrderId(targetKey);
    setDeleteError(null);
    try {
      if (!apiMode) {
        orderActions.upsertOrder({
          ...pendingDelete,
          isArchived: true,
          archivedAt: new Date().toISOString(),
        });
        toast.info(`Demo: order #${pendingDelete.id} moved to Archived Orders.`);
        setPendingDelete(null);
        return;
      }
      const res = await orderService.archiveAdminOrder(targetKey);
      setArchivedOrders((prev) => {
        const filtered = prev.filter(
          (item) => item.id !== res.order.id && item._id !== res.order._id,
        );
        return [res.order, ...filtered];
      });
      setArchivedLoaded(true);
      setPendingDelete(null);
      if (paginated.items.length === 1 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      }
      toast.success(`Order #${res.order.id} removed from active list and archived safely.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not archive order.";
      setDeleteError(msg);
      toast.error(msg);
    } finally {
      setDeletingOrderId(null);
    }
  }

  async function handleRestoreOrder(order: Order) {
    const targetKey = order._id ?? order.id;
    if (restoringOrderId) return;
    setRestoringOrderId(targetKey);
    try {
      if (!apiMode) {
        const { archivedAt: _at, archivedBy: _by, archivedByName: _byName, ...restOrder } = order;
        orderActions.upsertOrder({
          ...restOrder,
          isArchived: false,
        });
        toast.info(`Demo: order #${order.id} restored to active Orders Management.`);
        return;
      }
      const res = await orderService.restoreAdminOrder(targetKey);
      setArchivedOrders((prev) =>
        prev.filter((item) => item.id !== res.order.id && item._id !== res.order._id),
      );
      if (paginated.items.length === 1 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      }
      toast.success(`Order #${res.order.id} restored to active Orders Management.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not restore order.");
    } finally {
      setRestoringOrderId(null);
    }
  }

  return (
    <AdminShell active="orders">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-md">
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Orders Management
          </h1>
          <span className="px-gutter-md py-gutter-xs rounded-full bg-success text-on-success font-label text-label-sm">
            Store Open
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-md">
          <div className="relative flex items-center">
            <Icon
              name="search"
              className="text-title-md text-light-on-surface-variant absolute left-3"
            />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              aria-label="Search Order ID or customer"
              type="search"
              placeholder="Search Order ID or customer..."
              className="min-h-11 w-full sm:w-64 rounded-full border border-light-outline-variant bg-light-surface pl-9 pr-gutter-md py-gutter-xs font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant"
            />
          </div>
          <Link
            to="/admin/notifications"
            aria-label="Notifications"
            className="relative w-10 h-10 rounded-full bg-light-surface flex items-center justify-center text-light-on-surface"
          >
            <Icon name="notifications" className="text-title-lg" />
            <span className="w-2.5 h-2.5 rounded-full bg-primary-red absolute top-2 right-2"></span>
          </Link>
        </div>
      </header>
      <main className="p-gutter-lg flex flex-col gap-gutter-lg">
        {error ? (
          <div
            role="alert"
            className="rounded-xl bg-light-surface-lowest border border-error/30 p-gutter-md flex items-center justify-between gap-gutter-md"
          >
            <span className="font-body text-body-sm text-error">{error}</span>
            <button
              type="button"
              onClick={() => void loadOrders()}
              className="px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
            >
              Retry
            </button>
          </div>
        ) : null}
        {viewMode === "archived" && archivedError ? (
          <div
            role="alert"
            className="rounded-xl bg-light-surface-lowest border border-error/30 p-gutter-md flex items-center justify-between gap-gutter-md"
          >
            <span className="font-body text-body-sm text-error">{archivedError}</span>
            <button
              type="button"
              onClick={() => void loadArchivedOrders()}
              className="px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
            >
              Retry
            </button>
          </div>
        ) : null}
        {(viewMode === "active" && loading && activeOrders.length === 0) ||
        (viewMode === "archived" && archivedLoading && displayedArchived.length === 0) ? (
          <p role="status" className="font-body text-body-sm text-light-on-surface-variant">
            {viewMode === "archived" ? "Loading archived orders..." : "Loading orders..."}
          </p>
        ) : null}
        {/* Prominent Incoming Order Alert (Stage 1: New / Awaiting Acceptance) */}
        {incoming ? (
          <section
            id="incoming-alert"
            className="rounded-xl bg-primary-red text-light-on-primary p-gutter-lg shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-gutter-md"
          >
            <div className="flex items-start md:items-center gap-gutter-md">
              <span className="w-12 h-12 rounded-full bg-primary-yellow text-light-on-secondary flex items-center justify-center shrink-0">
                <Icon name="notifications_active" className="text-headline-md" />
              </span>
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <span className="px-gutter-sm py-gutter-xs rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm">
                    NEW / AWAITING ACCEPTANCE
                  </span>
                  <span className="font-mono text-mono-md text-light-on-primary">
                    #{incoming.id}
                  </span>
                  <span className="font-body text-body-sm text-light-primary-container">
                    {incoming.placedTime} • Prep: {incoming.prepMinutes + incoming.prepExtension}{" "}
                    mins
                  </span>
                </div>
                <p className="font-title text-title-md text-light-on-primary">
                  {incoming.customerName} — {summarizeItems(incoming)} •{" "}
                  <span className="tabular-nums">{formatMoney(incoming.total ?? 0)}</span> (Paid
                  Online)
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
              <button
                type="button"
                disabled={busyOrderId === incoming.id}
                onClick={() => void transitionOrder(incoming, "Accepted")}
                className="px-gutter-lg py-gutter-sm rounded-full bg-success text-on-success font-label text-label-sm shadow-sm hover:opacity-90 disabled:opacity-60"
              >
                Accept Order
              </button>
              <button
                type="button"
                disabled={busyOrderId === incoming.id}
                onClick={() => void transitionOrder(incoming, "Rejected")}
                className="px-gutter-lg py-gutter-sm rounded-full bg-error text-on-error font-label text-label-sm hover:opacity-90 disabled:opacity-60"
              >
                Reject Order
              </button>
              <Link
                to="/admin/orders/$orderId"
                params={{ orderId: incoming.id }}
                className="px-gutter-lg py-gutter-sm rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm hover:brightness-95"
              >
                Extend Prep Time
              </Link>
            </div>
          </section>
        ) : null}
        {/* Stage Filter Tabs + Archived View Switch */}
        <div className="flex items-center gap-gutter-sm overflow-x-auto pb-gutter-xs">
          {(["all", ...FILTER_ORDER] as const).map((status) => {
            const selected = viewMode === "active" && filter === status;
            return (
              <button
                key={status}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setViewMode("active");
                  setFilter(status);
                  setPage(1);
                }}
                className={`min-h-11 px-gutter-md py-gutter-sm rounded-full ${selected ? "bg-primary-red text-light-on-primary" : "bg-light-surface-lowest border border-light-outline-variant text-light-on-surface"} font-label text-label-sm shrink-0`}
              >
                {status === "all" ? "All" : getOrderStageLabelByFrontendStatus(status)} (
                {status === "all" ? activeOrders.length : counts[status]})
              </button>
            );
          })}
          <span aria-hidden="true" className="h-6 w-px bg-light-outline-variant mx-1 shrink-0" />
          <button
            type="button"
            aria-pressed={viewMode === "archived"}
            onClick={() => {
              setViewMode("archived");
              setPage(1);
              void loadArchivedOrders();
            }}
            className={`min-h-11 px-gutter-md py-gutter-sm rounded-full inline-flex items-center gap-1.5 ${viewMode === "archived" ? "bg-primary-red text-light-on-primary" : "bg-light-surface-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-surface"} font-label text-label-sm shrink-0`}
          >
            <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Archived Orders
              {archivedLoaded || displayedArchived.length > 0
                ? ` (${displayedArchived.length})`
                : ""}
            </span>
          </button>
        </div>
        {viewMode === "archived" ? (
          <div className="rounded-xl bg-light-surface-container/60 border border-light-outline-variant px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <Archive className="w-4 h-4 text-primary-red shrink-0" aria-hidden="true" />
              <p className="font-body text-body-sm text-light-on-surface">
                <strong>Archived Orders</strong> — Removed from the operational list while
                preserving all payment, refund, customer, and audit records.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setViewMode("active");
                setPage(1);
              }}
              className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-lowest border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface shrink-0"
            >
              Back to Active Orders
            </button>
          </div>
        ) : null}
        {/* Orders Data Table */}
        <div className="w-full rounded-xl bg-light-surface-lowest border border-light-outline-variant overflow-x-auto shadow-sm">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container">
              <tr>
                <th
                  scope="col"
                  className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant"
                >
                  Order ID
                </th>
                <th
                  scope="col"
                  className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant"
                >
                  Customer
                </th>
                <th
                  scope="col"
                  className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant"
                >
                  Total
                </th>
                <th
                  scope="col"
                  className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant"
                >
                  Created
                </th>
                <th
                  scope="col"
                  className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant"
                >
                  Prep / Deadline
                </th>
                <th
                  scope="col"
                  className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant"
                >
                  Status
                </th>
                <th
                  scope="col"
                  className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant"
                >
                  Next Action
                </th>
                <th
                  scope="col"
                  className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant text-right"
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {paginated.items.map((o) => {
                const actions = viewMode === "active" ? getAllowedStageActions(o, "admin") : [];
                const rowBusy = busyOrderId === o.id;
                const targetKey = o._id ?? o.id;
                const countdown = getEstimatedPrepCountdown(o);
                return (
                  <tr key={o.id} className="hover:bg-light-surface transition-colors">
                    <td className="px-gutter-lg py-gutter-md font-mono text-mono-md text-light-on-surface whitespace-nowrap">
                      <Link
                        to="/admin/orders/$orderId"
                        params={{ orderId: o.id }}
                        className="hover:underline"
                      >
                        #{o.id}
                      </Link>
                    </td>
                    <td className="px-gutter-lg py-gutter-md font-body text-body-md text-light-on-surface">
                      <div>{o.customerName}</div>
                      <div className="text-body-sm text-light-on-surface-variant">
                        {summarizeItems(o)}
                      </div>
                    </td>
                    <td className="px-gutter-lg py-gutter-md font-body text-body-md text-light-on-surface tabular-nums whitespace-nowrap">
                      {formatMoney(o.total)}
                    </td>
                    <td className="px-gutter-lg py-gutter-md font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                      {o.placedDate ? `${o.placedDate} • ` : ""}
                      {o.placedTime}
                    </td>
                    <td className="px-gutter-lg py-gutter-md font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                      {viewMode === "archived" && o.archivedAt
                        ? `Archived ${formatOrderTimestamp(o.archivedAt)}`
                        : o.status === "Preparing" && o.estimatedReadyAt
                          ? `Ready ${formatOrderTimestamp(o.estimatedReadyAt)} (${countdown.text ?? `${o.prepMinutes + o.prepExtension}m`})`
                          : `${o.prepMinutes + o.prepExtension} mins`}
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <OrdersStatusPill status={o.status} />
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        {actions.includes("accept") ? (
                          <button
                            type="button"
                            disabled={rowBusy}
                            onClick={() => void transitionOrder(o, "Accepted")}
                            className="px-gutter-sm py-gutter-xs rounded-full bg-success text-on-success font-label text-label-sm disabled:opacity-60"
                          >
                            Accept Order
                          </button>
                        ) : null}
                        {actions.includes("start_prep") ? (
                          <button
                            type="button"
                            disabled={rowBusy}
                            onClick={() => void transitionOrder(o, "Preparing")}
                            className="px-gutter-sm py-gutter-xs rounded-full bg-warning text-on-warning font-label text-label-sm disabled:opacity-60"
                          >
                            Start Preparation
                          </button>
                        ) : null}
                        {actions.includes("mark_ready") ? (
                          <button
                            type="button"
                            disabled={rowBusy}
                            onClick={() => void transitionOrder(o, "Ready for Pickup")}
                            className="px-gutter-sm py-gutter-xs rounded-full bg-success text-on-success font-label text-label-sm disabled:opacity-60"
                          >
                            Mark Ready for Pickup
                          </button>
                        ) : null}
                        {actions.includes("complete") ? (
                          <button
                            type="button"
                            disabled={rowBusy}
                            onClick={() => void transitionOrder(o, "Completed")}
                            className="px-gutter-sm py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm disabled:opacity-60"
                          >
                            Complete Order
                          </button>
                        ) : null}
                        {actions.length === 0 ? (
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            —
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <div className="flex items-center justify-end gap-gutter-xs whitespace-nowrap">
                        <Link
                          to="/admin/orders/$orderId"
                          params={{ orderId: o.id }}
                          className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container text-light-on-surface font-label text-label-sm hover:brightness-95"
                        >
                          View
                        </Link>
                        {viewMode === "active" ? (
                          <button
                            type="button"
                            disabled={deletingOrderId === targetKey}
                            onClick={() => openDeleteConfirm(o)}
                            aria-label={`Delete order #${o.id}`}
                            title={`Delete order #${o.id}`}
                            className="w-9 h-9 inline-flex items-center justify-center rounded-full border border-error/25 bg-error/10 text-error hover:bg-error hover:text-on-error transition-colors disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={restoringOrderId === targetKey}
                            onClick={() => void handleRestoreOrder(o)}
                            aria-label={`Restore order #${o.id}`}
                            className="px-gutter-md py-gutter-xs rounded-full border border-success/35 bg-success/10 text-success hover:bg-success hover:text-on-success font-label text-label-sm inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {restoringOrderId === targetKey ? "Restoring..." : "Restore"}
                            </span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-gutter-lg text-light-on-surface-variant">
                    {viewMode === "archived" ? "No archived orders found." : "No matching orders."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <PaginationControls
          page={paginated.page}
          pageSize={paginated.pageSize}
          totalItems={paginated.totalItems}
          totalPages={paginated.totalPages}
          startIndex={paginated.startIndex}
          endIndex={paginated.endIndex}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel={viewMode === "archived" ? "archived orders" : "orders"}
        />
      </main>
      <OrdersModal
        open={Boolean(pendingDelete)}
        id="delete-order-modal"
        label="Delete Order?"
        onClose={closeDeleteConfirm}
      >
        {pendingDelete ? (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex items-start gap-gutter-sm">
              <span className="w-10 h-10 rounded-full bg-error/10 text-error flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  Delete Order?
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                  Are you sure you want to remove this order from the active order management list?
                  The order and its payment history will be retained for records.
                </p>
              </div>
            </div>
            <div className="rounded-xl bg-light-surface border border-light-outline-variant p-gutter-md grid grid-cols-2 gap-gutter-sm">
              <div>
                <span className="block font-label text-label-xs text-light-on-surface-variant">
                  Order Number
                </span>
                <span className="font-mono text-mono-md text-light-on-surface">
                  #{pendingDelete.id}
                </span>
              </div>
              <div>
                <span className="block font-label text-label-xs text-light-on-surface-variant">
                  Order Total
                </span>
                <span className="font-title text-title-sm text-light-on-surface tabular-nums">
                  {formatMoney(pendingDelete.total)}
                </span>
              </div>
              <div>
                <span className="block font-label text-label-xs text-light-on-surface-variant">
                  Customer Name
                </span>
                <span className="font-body text-body-sm text-light-on-surface">
                  {pendingDelete.customerName}
                </span>
              </div>
              <div>
                <span className="block font-label text-label-xs text-light-on-surface-variant mb-1">
                  Current Status
                </span>
                <OrdersStatusPill status={pendingDelete.status} />
              </div>
            </div>
            {deleteError ? (
              <p role="alert" className="font-body text-body-sm text-error">
                {deleteError}
              </p>
            ) : null}
            <div className="flex items-center justify-end gap-gutter-sm pt-1">
              <button
                type="button"
                disabled={Boolean(deletingOrderId)}
                onClick={closeDeleteConfirm}
                className="min-h-10 px-gutter-lg py-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingOrderId)}
                onClick={() => void confirmArchiveOrder()}
                className="min-h-10 px-gutter-lg py-gutter-xs rounded-full bg-error text-on-error font-label text-label-sm hover:opacity-90 disabled:opacity-60"
              >
                {deletingOrderId ? "Deleting..." : "Delete Order"}
              </button>
            </div>
          </div>
        ) : null}
      </OrdersModal>
    </AdminShell>
  );
}
