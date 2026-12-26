import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminShell } from "@/components/layout/AdminShell";
import { OpsButton, OpsField, OpsError } from "@/components/admin/OpsControls";
import { shouldUseBackendApi } from "@/services/api";
import {
  analyticsService,
  type BackendAdminAnalyticsView,
} from "@/services/admin-analytics-service";
import { useOrders } from "@/stores/orders-store";
import { useMenuCatalog } from "@/stores/menu-store";
import { formatMoney } from "@/lib/pricing";
import { privateHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/analytics")({
  head: () =>
    privateHead(
      "Admin — Analytics & Reports | House of Munch",
      "House of Munch owner admin analytics workspace.",
    ),
  component: OpsAnalyticsPage,
});

function toIsoDate(placedDate: string): string {
  const parsed = new Date(placedDate);
  if (Number.isNaN(parsed.getTime())) return "";
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, "0");
  const d = String(parsed.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function OpsAnalyticsPage() {
  const apiMode = shouldUseBackendApi();
  const [initial] = useState(() => analyticsService.get());
  const orders = useOrders();
  const catalog = useMenuCatalog();
  const [from, setFrom] = useState(() => {
    if (!apiMode) return "2026-12-01";
    const d = new Date(Date.now() - 30 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(() =>
    apiMode ? new Date().toISOString().slice(0, 10) : "2026-12-31",
  );
  const [appliedRange, setAppliedRange] = useState({ from, to });
  const [report, setReport] = useState("All reports");
  const [error, setError] = useState("");
  const [live, setLive] = useState<BackendAdminAnalyticsView | null>(null);
  const [loading, setLoading] = useState(() => apiMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const fetchAnalytics = useCallback(
    async (rangeFrom: string, rangeTo: string) => {
      if (!apiMode) return;
      setLoading(true);
      setLoadError(null);
      try {
        const res = await analyticsService.getAnalytics(rangeFrom, rangeTo);
        setLive(res);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Could not load analytics.");
      } finally {
        setLoading(false);
      }
    },
    [apiMode],
  );

  useEffect(() => {
    void fetchAnalytics(appliedRange.from, appliedRange.to);
  }, [fetchAnalytics, appliedRange.from, appliedRange.to]);

  function applyRange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!from || !to || from > to) {
      setError("Choose a valid date range with the start on or before the end.");
      return;
    }
    setError("");
    setAppliedRange({ from, to });
  }

  async function exportCsv() {
    if (!apiMode || exportingCsv) return;
    if (!appliedRange.from || !appliedRange.to || appliedRange.from > appliedRange.to) {
      setError("Choose a valid date range before exporting.");
      return;
    }
    setExportingCsv(true);
    try {
      const { filename, csv } = await analyticsService.exportCsv(
        appliedRange.from,
        appliedRange.to,
      );
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success(`Exported ${filename}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not export analytics CSV.");
    } finally {
      setExportingCsv(false);
    }
  }

  const filteredOrders = orders.filter((o) => {
    const iso = toIsoDate(o.placedDate);
    if (!iso) return false;
    return iso >= appliedRange.from && iso <= appliedRange.to;
  });

  const paidOrders = filteredOrders.filter((o) => o.paymentStatus === "paid");
  const paidVolume = live
    ? live.summary.paidRevenue
    : paidOrders.reduce((sum, o) => sum + o.total, 0);
  const paidCount = live ? live.summary.paidOrdersCount : paidOrders.length;
  const matchingCount = live ? live.summary.totalOrders : filteredOrders.length;
  const avgOrderValue = live
    ? live.summary.averageOrderValue
    : paidOrders.length > 0
      ? paidVolume / paidOrders.length
      : 0;

  const categoryMap = new Map<string, number>();
  const productQtyMap = new Map<string, number>();
  if (!live) {
    for (const order of filteredOrders) {
      for (const item of order.items) {
        productQtyMap.set(item.name, (productQtyMap.get(item.name) ?? 0) + item.quantity);
        const matchedProduct = catalog.products.find(
          (p) => p.name.toLowerCase() === item.name.toLowerCase(),
        );
        const categoryName =
          catalog.categories.find((c) => c.id === matchedProduct?.categoryId)?.name ?? "Other";
        categoryMap.set(categoryName, (categoryMap.get(categoryName) ?? 0) + item.total);
      }
    }
  }

  const totalCategoryValue = Array.from(categoryMap.values()).reduce((a, b) => a + b, 0);
  const categoryRows = live
    ? live.categoryBreakdown.map((row) => ({
        name: row.categoryName,
        revenue: row.revenue,
        pct: row.sharePercent,
      }))
    : Array.from(categoryMap.entries())
        .map(([name, revenue]) => ({
          name,
          revenue,
          pct: totalCategoryValue > 0 ? Math.round((revenue / totalCategoryValue) * 100) : 0,
        }))
        .sort((a, b) => b.revenue - a.revenue);

  const bestSelling = live
    ? live.topProducts.map((p) => ({ name: p.name, count: p.quantitySold }))
    : Array.from(productQtyMap.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);

  return (
    <AdminShell active="analytics">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <h1 className="font-headline text-headline-md text-light-on-surface">
          Analytics &amp; Reports
        </h1>
        <span className="px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
          {apiMode ? "Live Backend Analytics" : "Sample Order Dataset • Backend API Pending"}
        </span>
      </header>
      <main className="p-gutter-lg flex flex-col gap-gutter-lg">
        {!apiMode ? (
          <div
            role="note"
            className="rounded-xl bg-light-secondary-container text-light-on-secondary-container p-gutter-md font-body text-body-sm"
          >
            Metrics below are calculated from the {orders.length} in-session sample orders matching
            the selected date range ({appliedRange.from} to {appliedRange.to}). Multi-month trends
            and CSV exports require the NestJS analytics backend.
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-xl bg-light-surface-lowest border border-error/30 p-gutter-md flex items-center justify-between gap-gutter-md"
          >
            <span className="font-body text-body-sm text-error">{loadError}</span>
            <button
              type="button"
              onClick={() => void fetchAnalytics(appliedRange.from, appliedRange.to)}
              className="px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
            >
              Retry
            </button>
          </div>
        ) : null}
        <form noValidate onSubmit={applyRange} className="flex flex-wrap items-end gap-gutter-md">
          <OpsField label="From" type="date" value={from} onChange={setFrom} required />
          <OpsField label="To" type="date" value={to} onChange={setTo} required />
          <OpsButton type="submit">Apply Date Range</OpsButton>
          <label className="flex flex-col gap-gutter-xs font-label text-label-sm">
            Report
            <select
              value={report}
              onChange={(e) => setReport(e.target.value)}
              className="min-h-11 rounded-md border border-light-outline-variant bg-light-surface-lowest px-3 font-body text-body-md"
            >
              {initial.reports.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          {apiMode ? (
            <OpsButton onClick={() => void exportCsv()} disabled={exportingCsv}>
              {exportingCsv ? "Exporting CSV..." : "Export CSV"}
            </OpsButton>
          ) : (
            <OpsButton disabled title="Requires backend report export endpoint">
              Export CSV (Backend Unavailable)
            </OpsButton>
          )}
          <OpsError message={error} />
        </form>
        {loading && !live ? (
          <div
            role="status"
            className="rounded-xl bg-light-surface-lowest p-gutter-xl border border-light-outline-variant text-center font-body text-body-md text-light-on-surface-variant"
          >
            Loading analytics report...
          </div>
        ) : (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
              <article className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Filtered Paid Volume
                </span>
                <p className="font-headline text-headline-md text-light-primary tabular-nums mt-gutter-xs">
                  {formatMoney(paidVolume)}
                </p>
              </article>
              <article className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Paid Orders
                </span>
                <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-gutter-xs">
                  {paidCount}
                </p>
              </article>
              <article className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Matching Orders
                </span>
                <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-gutter-xs">
                  {matchingCount}
                </p>
              </article>
              <article className="rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Avg Paid Order Value
                </span>
                <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-gutter-xs">
                  {formatMoney(avgOrderValue)}
                </p>
              </article>
            </section>
            {matchingCount === 0 ? (
              <div
                role="status"
                className="rounded-xl bg-light-surface-lowest p-gutter-xl border border-light-outline-variant text-center"
              >
                <h2 className="font-title text-title-lg text-light-on-surface">
                  No orders in selected date range
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant mt-1">
                  {apiMode
                    ? "Try expanding the date range to inspect recorded orders."
                    : "Expand the date range to inspect sample orders."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
                <section
                  className={`${report === "Best-Selling Products" ? "hidden " : ""}lg:col-span-7 rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant flex flex-col gap-gutter-md`}
                >
                  <h2 className="font-headline text-headline-md">Category Performance</h2>
                  <div className="flex flex-col gap-gutter-md">
                    {categoryRows.map((row, idx) => (
                      <div key={row.name}>
                        <div className="flex justify-between font-label text-label-sm mb-gutter-xs">
                          <span>{row.name}</span>
                          <span className="tabular-nums">
                            {formatMoney(row.revenue)} ({row.pct}%)
                          </span>
                        </div>
                        <div className="w-full h-3 rounded-full bg-light-surface-container">
                          <div
                            className={`h-3 rounded-full ${idx % 2 === 0 ? "bg-primary-red" : "bg-primary-yellow"}`}
                            style={{ width: `${row.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
                <section
                  className={`${report === "Category Performance" ? "hidden " : ""}lg:col-span-5 rounded-xl bg-light-surface-lowest p-gutter-lg border border-light-outline-variant flex flex-col gap-gutter-md`}
                >
                  <h2 className="font-headline text-headline-md">Best-Selling Products</h2>
                  <ul className="divide-y divide-light-outline-variant">
                    {bestSelling.map((product) => (
                      <li key={product.name} className="py-gutter-sm flex justify-between">
                        <span className="font-title text-title-md">{product.name}</span>
                        <span className="tabular-nums font-bold">{product.count} units</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            )}
          </>
        )}
      </main>
    </AdminShell>
  );
}
