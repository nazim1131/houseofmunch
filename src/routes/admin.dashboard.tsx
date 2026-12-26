import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/layout/AdminShell";
import { shouldUseBackendApi } from "@/services/api";
import {
  adminDashboardService,
  type MappedAdminDashboardView,
} from "@/services/admin-dashboard-service";
import { realtimeService } from "@/services/realtime-service";
import { useOrders, statusCounts } from "@/stores/orders-store";
import { formatMoney } from "@/lib/pricing";
import { OrdersStatusPill } from "@/components/admin/OrdersStatusPill";
import type { OrderStatus } from "@/types";
import { privateHead } from "@/lib/seo";
export const Route = createFileRoute("/admin/dashboard")({
  head: () =>
    privateHead(
      "Admin — Dashboard | House of Munch",
      "Manage House of Munch dashboard in the owner admin workspace.",
    ),
  component: Page,
});

const CHART_STATUSES: readonly { status: OrderStatus; label: string; colorClass: string }[] = [
  { status: "New", label: "New", colorClass: "bg-primary-red" },
  { status: "Pending", label: "Pending", colorClass: "bg-primary-yellow" },
  { status: "Accepted", label: "Accepted", colorClass: "bg-secondary-blue" },
  { status: "Preparing", label: "Preparing", colorClass: "bg-primary-yellow" },
  { status: "Ready for Pickup", label: "Ready", colorClass: "bg-success" },
  { status: "Completed", label: "Done", colorClass: "bg-success" },
];

function Page() {
  const apiMode = shouldUseBackendApi();
  const storeOrders = useOrders();
  const [live, setLive] = useState<MappedAdminDashboardView | null>(null);
  const [loading, setLoading] = useState(() => apiMode);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setError(null);
    try {
      const view = await adminDashboardService.getDashboard();
      setLive(view);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load dashboard metrics.");
    } finally {
      setLoading(false);
    }
  }, [apiMode]);

  useEffect(() => {
    if (!apiMode) return;
    void loadDashboard();
    return realtimeService.subscribe({
      onAdminIncomingOrder: () => {
        void loadDashboard();
      },
      onOrderEvent: () => {
        void loadDashboard();
      },
      onSyncOrders: () => {
        void loadDashboard();
      },
    });
  }, [apiMode, loadDashboard]);

  const counts = live
    ? {
        New: live.ordersSummary.pendingAcceptanceCount ?? 0,
        Pending: live.ordersSummary.pendingPaymentCount,
        Accepted: live.ordersSummary.confirmedCount,
        Preparing: live.ordersSummary.preparingCount,
        "Ready for Pickup": live.ordersSummary.readyCount,
        Completed: live.ordersSummary.completedCount,
        Cancelled: live.ordersSummary.cancelledCount,
        Rejected: live.ordersSummary.rejectedCount,
      }
    : statusCounts(storeOrders);

  const totalOrdersCount = live ? live.ordersSummary.totalOrders : storeOrders.length;
  const paidRevenue = live
    ? live.revenueSummary.paidRevenue
    : storeOrders.filter((o) => o.paymentStatus === "paid").reduce((sum, o) => sum + o.total, 0);

  const popularMap = new Map<string, number>();
  if (!live) {
    for (const order of storeOrders) {
      for (const item of order.items) {
        popularMap.set(item.name, (popularMap.get(item.name) ?? 0) + item.quantity);
      }
    }
  }
  const popularItems: Array<[string, number]> = live
    ? live.popularItems.map((entry) => [entry.name, entry.quantitySold])
    : Array.from(popularMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

  const maxStatusCount = Math.max(1, ...CHART_STATUSES.map((entry) => counts[entry.status]));

  const kpis = [
    {
      label: "Total Orders",
      value: String(totalOrdersCount),
      note: apiMode
        ? `${live?.ordersSummary.activeKitchenCount ?? 0} active in kitchen`
        : "Current session orders",
      valueClass: "font-headline text-headline-md text-light-on-surface tabular-nums mt-gutter-xs",
      noteClass: "font-label text-label-sm text-light-on-surface-variant",
    },
    {
      label: "Paid Order Value",
      value: formatMoney(paidRevenue),
      note: apiMode
        ? `${live?.revenueSummary.paidOrdersCount ?? 0} paid orders`
        : "From recorded sample orders",
      valueClass: "font-headline text-headline-md text-light-primary tabular-nums mt-gutter-xs",
      noteClass: "font-label text-label-sm text-light-on-surface-variant",
    },
    {
      label: "Pending",
      value: String(counts.New + counts.Pending),
      note: apiMode
        ? `${counts.Pending} awaiting payment`
        : `${counts.New} new • ${counts.Pending} pending`,
      valueClass:
        "font-headline text-headline-md text-light-on-secondary-container tabular-nums mt-gutter-xs",
      noteClass: "font-label text-label-sm text-light-on-surface-variant",
    },
    {
      label: "Accepted",
      value: String(counts.Accepted),
      note: "Awaiting kitchen prep",
      valueClass: "font-headline text-headline-md text-light-on-surface tabular-nums mt-gutter-xs",
      noteClass: "font-label text-label-sm text-light-on-surface-variant",
    },
    {
      label: "Preparing",
      value: String(counts.Preparing),
      note: "In kitchen now",
      valueClass: "font-headline text-headline-md text-light-primary tabular-nums mt-gutter-xs",
      noteClass: "font-label text-label-sm text-light-on-surface-variant",
    },
    {
      label: "Completed",
      value: String(counts.Completed),
      note: `${counts.Rejected + counts.Cancelled} rejected/cancelled`,
      valueClass: "font-headline text-headline-md text-success tabular-nums mt-gutter-xs",
      noteClass: "font-label text-label-sm text-light-on-surface-variant",
    },
  ];

  const recentOrders = live ? live.recentOrders : storeOrders.slice(0, 5);
  return (
    <AdminShell active="dashboard">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <h1 className="font-headline text-headline-md text-light-on-surface">Kitchen Overview</h1>
          <span
            className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm whitespace-nowrap shrink-0 ${
              live && !live.store.storeOpen
                ? "bg-error text-on-error"
                : "bg-success text-on-success"
            }`}
          >
            {live ? (live.store.storeOpen ? "Store Open" : "Store Closed") : "Store Open"}
          </span>
        </div>
        <Link
          to="/admin/orders"
          className="min-h-11 inline-flex items-center px-gutter-lg py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm whitespace-nowrap shrink-0"
        >
          View Live Orders ({apiMode ? counts.Accepted : counts.New} New)
        </Link>
      </header>
      <main className="p-gutter-lg flex flex-col gap-gutter-lg">
        {!apiMode ? (
          <div
            role="note"
            className="rounded-xl bg-light-secondary-container text-light-on-secondary-container p-gutter-md font-body text-body-sm"
          >
            Showing metrics derived from in-session sample orders. Historical restaurant sales and
            live order telemetry require the NestJS backend API.
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-xl bg-light-surface-lowest border border-error/30 p-gutter-md flex items-center justify-between gap-gutter-md"
          >
            <span className="font-body text-body-sm text-error">{error}</span>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
            >
              Retry
            </button>
          </div>
        ) : loading && !live ? (
          <div role="status" className="font-body text-body-sm text-light-on-surface-variant">
            Loading live dashboard metrics...
          </div>
        ) : null}
        {/* Top KPIs */}
        <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-gutter-md">
          {kpis.map((k) => (
            <article
              key={k.label}
              className="rounded-xl bg-light-surface-lowest p-gutter-md border border-light-outline-variant shadow-sm"
            >
              <span className="font-label text-label-sm text-light-on-surface-variant">
                {k.label}
              </span>
              <p className={k.valueClass}>{k.value}</p>
              <span className={k.noteClass}>{k.note}</span>
            </article>
          ))}
        </section>
        {/* Charts & Popular Items */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
          {/* Order Status Distribution Chart */}
          <section className="lg:col-span-8 rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant shadow-sm flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Order Status Breakdown
              </h2>
              <span className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container text-light-on-surface font-label text-label-sm tabular-nums">
                {apiMode
                  ? `${totalOrdersCount} orders`
                  : `${storeOrders.length} active sample orders`}
              </span>
            </div>
            {totalOrdersCount === 0 ? (
              <div
                role="status"
                className="h-48 flex items-center justify-center rounded-xl bg-light-surface text-light-on-surface-variant font-body text-body-md"
              >
                No order data available yet.
              </div>
            ) : (
              <div className="grid grid-cols-6 gap-gutter-sm items-end h-48 pt-gutter-md">
                {CHART_STATUSES.map((entry) => {
                  const value = counts[entry.status];
                  const pct =
                    value > 0 ? Math.max(12, Math.round((value / maxStatusCount) * 100)) : 4;
                  return (
                    <div
                      key={entry.status}
                      className="flex flex-col items-center gap-gutter-xs h-full justify-end"
                    >
                      <span className="font-label text-label-sm tabular-nums text-light-on-surface">
                        {value}
                      </span>
                      <div className="w-full h-32 flex items-end justify-center">
                        <div
                          className={`w-full max-w-12 rounded-t-md ${value > 0 ? entry.colorClass : "bg-light-surface-container"}`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="font-label text-label-sm text-light-on-surface-variant text-center">
                        {entry.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          {/* Popular Items */}
          <section className="lg:col-span-4 rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant shadow-sm flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Popular Items in Orders
            </h2>
            {popularItems.length === 0 ? (
              <p role="status" className="font-body text-body-md text-light-on-surface-variant">
                No ordered items recorded yet.
              </p>
            ) : (
              <ul className="flex flex-col gap-gutter-sm divide-y divide-light-outline-variant">
                {popularItems.map(([itemName, quantity]) => (
                  <li
                    key={itemName}
                    className="pt-gutter-sm first:pt-0 flex items-center justify-between gap-gutter-sm"
                  >
                    <span className="font-title text-title-md text-light-on-surface">
                      {itemName}
                    </span>
                    <span className="px-gutter-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm tabular-nums shrink-0">
                      {quantity} ordered
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        {/* Recent Orders */}
        <section className="rounded-xl bg-light-surface-lowest border border-light-outline-variant shadow-sm overflow-x-auto">
          <div className="p-gutter-lg flex items-center justify-between border-b border-light-outline-variant">
            <h2 className="font-headline text-headline-md text-light-on-surface">Recent Orders</h2>
            <Link
              to="/admin/orders"
              className="inline-flex items-center py-1 font-label text-label-lg text-light-primary hover:underline"
            >
              Manage All →
            </Link>
          </div>
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container">
              <tr>
                <th className="px-gutter-lg py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                  Order ID
                </th>
                <th className="px-gutter-lg py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                  Customer
                </th>
                <th className="px-gutter-lg py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                  Total
                </th>
                <th className="px-gutter-lg py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {recentOrders.map((o) => (
                <tr key={o.id}>
                  <td className="px-gutter-lg py-gutter-md font-mono text-mono-md">
                    <Link
                      to="/admin/orders/$orderId"
                      params={{ orderId: o.id }}
                      className="inline-flex items-center min-h-6 hover:underline"
                    >
                      #{o.id}
                    </Link>
                  </td>
                  <td className="px-gutter-lg py-gutter-md">{o.customerName}</td>
                  <td className="px-gutter-lg py-gutter-md tabular-nums">{formatMoney(o.total)}</td>
                  <td className="px-gutter-lg py-gutter-md">
                    <OrdersStatusPill status={o.status} />
                  </td>
                </tr>
              ))}
              {recentOrders.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-gutter-lg py-gutter-md text-light-on-surface-variant"
                  >
                    No recent orders available.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </main>
    </AdminShell>
  );
}
