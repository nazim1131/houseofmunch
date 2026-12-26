import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ManagerShell } from "@/components/layout/ManagerShell";
import { shouldUseBackendApi } from "@/services/api";
import type { BackendDeliveryQueueRow } from "@/services/admin-delivery-service";
import { managerDeliveryService } from "@/services/manager-delivery-service";
import { paginateItems } from "@/lib/pagination";
import { PaginationControls } from "@/components/common/PaginationControls";
import { privateHead } from "@/lib/seo";
export const Route = createFileRoute("/manager/delivery")({
  head: () =>
    privateHead(
      "Manager — Delivery Information | House of Munch",
      "Manager delivery handoff information.",
    ),
  component: ManagerPage,
});
function ManagerPage() {
  const apiMode = shouldUseBackendApi();
  const mockDeliveries = managerDeliveryService.list();
  const [liveRows, setLiveRows] = useState<BackendDeliveryQueueRow[]>([]);
  const [loading, setLoading] = useState(() => apiMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const loadDeliveries = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await managerDeliveryService.listDeliveryQueue({ limit: 100 });
      setLiveRows(res.items);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load delivery queue.");
    } finally {
      setLoading(false);
    }
  }, [apiMode]);

  useEffect(() => {
    void loadDeliveries();
  }, [loadDeliveries]);

  const deliveries = apiMode
    ? liveRows.map((row) => ({
        orderId: row.orderNumber,
        address: `${row.address}${row.landmark ? ` • Landmark: ${row.landmark}` : ""}`,
        collected: row.manualDispatch.booked,
        status: row.manualDispatch.booked
          ? `Handed to Partner${row.manualDispatch.partnerLabel ? ` (${row.manualDispatch.partnerLabel})` : ""}`
          : "Awaiting Partner Pickup",
      }))
    : mockDeliveries;

  const filtered = deliveries.filter((d) =>
    `${d.orderId} ${d.address} ${d.status}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const paginated = paginateItems(filtered, page, pageSize);
  return (
    <ManagerShell active="delivery">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <h1 className="font-headline text-headline-md">Delivery Handoff Information</h1>
        <span className="px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
          External Partner Dispatch
        </span>
      </header>
      <main className="p-gutter-lg flex flex-col gap-gutter-md">
        {loadError ? (
          <div
            role="alert"
            className="rounded-xl bg-light-surface-lowest border border-error/30 p-gutter-md flex items-center justify-between gap-gutter-md"
          >
            <span className="font-body text-body-sm text-error">{loadError}</span>
            <button
              type="button"
              onClick={() => void loadDeliveries()}
              className="px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <p role="status" className="font-body text-body-sm text-light-on-surface-variant">
            Loading delivery handoff queue...
          </p>
        ) : null}
        <div>
          <input
            type="search"
            aria-label="Search deliveries"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search order ID, address, or status..."
            className="min-h-11 w-full sm:w-72 rounded-full border border-light-outline-variant bg-light-surface-lowest px-gutter-md py-gutter-xs font-body text-body-sm"
          />
        </div>
        <div className="rounded-xl bg-light-surface-lowest border border-light-outline-variant shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container">
              <tr>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Order ID
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Address &amp; Landmark
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  External Dispatch Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {paginated.items.map((delivery) => (
                <tr key={delivery.orderId}>
                  <td className="px-gutter-lg py-gutter-md font-mono text-mono-md">
                    <Link
                      to="/manager/orders/$orderId"
                      params={{ orderId: delivery.orderId }}
                      className="inline-flex items-center min-h-6 hover:underline"
                    >
                      #{delivery.orderId}
                    </Link>
                  </td>
                  <td className="px-gutter-lg py-gutter-md">{delivery.address}</td>
                  <td className="px-gutter-lg py-gutter-md">
                    <span
                      className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm ${delivery.collected ? "bg-success text-on-success" : "bg-warning text-on-warning"}`}
                    >
                      {delivery.status}
                    </span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={3}
                    className="px-gutter-lg py-gutter-md text-light-on-surface-variant"
                  >
                    No matching delivery handoffs.
                  </td>
                </tr>
              )}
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
          itemLabel="deliveries"
        />
      </main>
    </ManagerShell>
  );
}
