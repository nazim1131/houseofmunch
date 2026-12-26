import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ManagerShell } from "@/components/layout/ManagerShell";
import { useCallback, useEffect, useState } from "react";
import type { OrderStatus } from "@/types";
import { shouldUseBackendApi } from "@/services/api";
import { orderService } from "@/services/order-service";
import { mapBackendOrder } from "@/services/backend-mappers";
import { realtimeService } from "@/services/realtime-service";
import { orderActions, useOrders, summarizeItems } from "@/stores/orders-store";
import { formatMoney } from "@/lib/pricing";
import { getEstimatedPrepCountdown } from "@/lib/prep-countdown";
import { formatOrderTimestamp } from "@/lib/order-workflow";
import { managerOrdersService } from "@/services/manager-orders-service";
import { ManagerOrderActions } from "@/components/manager/ManagerOrderActions";
import { OrdersStatusPill } from "@/components/admin/OrdersStatusPill";
import { paginateItems } from "@/lib/pagination";
import { PaginationControls } from "@/components/common/PaginationControls";
import { privateHead } from "@/lib/seo";

export const Route = createFileRoute("/manager/orders/")({
  head: () =>
    privateHead(
      "Manager — Orders Management | House of Munch",
      "Manager orders queue and fulfillment workspace.",
    ),
  component: ManagerPage,
});

function ManagerPage() {
  const apiMode = shouldUseBackendApi();
  const navigate = useNavigate();
  const orders = useOrders();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"All" | OrderStatus>("All");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(() => apiMode);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setError(null);
    try {
      await orderService.listManager();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load kitchen queue.");
    } finally {
      setLoading(false);
    }
  }, [apiMode]);

  useEffect(() => {
    if (!apiMode) return;
    void loadOrders();
    return realtimeService.subscribe({
      onKitchenUpdate: (raw) => {
        orderActions.upsertOrder(mapBackendOrder(raw));
      },
      onOrderEvent: (_e, updated) => {
        orderActions.upsertOrder(updated);
      },
      onSyncOrders: (synced) => {
        for (const o of synced) orderActions.upsertOrder(o);
      },
    });
  }, [apiMode, loadOrders]);

  const filters = managerOrdersService.filters();
  const filtered = managerOrdersService.filter(orders, query, status);
  const paginated = paginateItems(filtered, page, pageSize);

  return (
    <ManagerShell active="orders">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between">
        <div className="flex items-center gap-gutter-md">
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Manager Orders Queue
          </h1>
          <span className="px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
            Staff Manager
          </span>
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
        ) : loading && orders.length === 0 ? (
          <p role="status" className="font-body text-body-sm text-light-on-surface-variant">
            Loading kitchen queue...
          </p>
        ) : null}
        <div className="flex flex-wrap gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Search orders</span>
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Order ID, customer, or dish"
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm max-w-full"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Status</span>
            <select
              value={status}
              onChange={(event) => {
                const selected = filters.find((filter) => filter.value === event.target.value);
                if (selected) {
                  setStatus(selected.value);
                  setPage(1);
                }
              }}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            >
              {filters.map((filter) => (
                <option key={filter.value} value={filter.value}>
                  {filter.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="rounded-xl bg-light-surface-lowest border border-light-outline-variant shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container">
              <tr>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Order ID
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Customer
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Amount
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Created
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Prep / Deadline
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Status
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Next Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {paginated.items.map((order) => {
                const countdown = getEstimatedPrepCountdown(order);
                return (
                  <tr
                    key={order.id}
                    onClick={() =>
                      void navigate({
                        to: "/manager/orders/$orderId",
                        params: { orderId: order.id },
                      })
                    }
                    className="cursor-pointer hover:bg-light-surface"
                  >
                    <td className="px-gutter-lg py-gutter-md font-mono text-mono-md whitespace-nowrap">
                      <Link
                        to="/manager/orders/$orderId"
                        params={{ orderId: order.id }}
                        className="inline-flex items-center min-h-6 hover:underline"
                      >
                        #{order.id}
                      </Link>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <div>{order.customerName}</div>
                      <div className="text-body-sm text-light-on-surface-variant">
                        {summarizeItems(order)}
                      </div>
                    </td>
                    <td className="px-gutter-lg py-gutter-md tabular-nums whitespace-nowrap">
                      {order.total > 0 ? formatMoney(order.total) : "—"}
                    </td>
                    <td className="px-gutter-lg py-gutter-md text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                      {order.placedDate ? `${order.placedDate} • ` : ""}
                      {order.placedTime}
                    </td>
                    <td className="px-gutter-lg py-gutter-md text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                      {order.status === "Preparing" && order.estimatedReadyAt
                        ? `Ready ${formatOrderTimestamp(order.estimatedReadyAt)} (${countdown.text ?? `${order.prepMinutes + order.prepExtension}m`})`
                        : `${order.prepMinutes + order.prepExtension} mins`}
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <OrdersStatusPill status={order.status} />
                    </td>
                    <td
                      className="px-gutter-lg py-gutter-md"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        <ManagerOrderActions order={order} hideTerminalLabel />
                        <Link
                          to="/manager/orders/$orderId"
                          params={{ orderId: order.id }}
                          className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container text-light-on-surface font-label text-label-sm"
                        >
                          {order.status === "Completed" ||
                          order.status === "Rejected" ||
                          order.status === "Cancelled"
                            ? "View"
                            : "Manage"}
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-gutter-lg py-gutter-md text-light-on-surface-variant"
                  >
                    No orders match your search and status filter.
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
          itemLabel="orders"
        />
      </main>
    </ManagerShell>
  );
}
