import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ManagerShell } from "@/components/layout/ManagerShell";
import { shouldUseBackendApi } from "@/services/api";
import {
  managerCustomersService,
  type ManagerCustomerSupportRow,
} from "@/services/manager-customers-service";
import { paginateItems } from "@/lib/pagination";
import { PaginationControls } from "@/components/common/PaginationControls";
import { privateHead } from "@/lib/seo";
export const Route = createFileRoute("/manager/customers")({
  head: () =>
    privateHead(
      "Manager — Customer Information | House of Munch",
      "Manager customer support and operations view.",
    ),
  component: ManagerPage,
});
function ManagerPage() {
  const apiMode = shouldUseBackendApi();
  const mockCustomers = managerCustomersService.list();
  const [liveRows, setLiveRows] = useState<ManagerCustomerSupportRow[]>([]);
  const [loading, setLoading] = useState(() => apiMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const loadCustomers = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await managerCustomersService.listSupportRows({ limit: 100 });
      setLiveRows(res.items);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load support customers.");
    } finally {
      setLoading(false);
    }
  }, [apiMode]);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const customers = apiMode
    ? liveRows.map((row) => ({
        orderId: row.orderNumber,
        name: row.customerName,
        phone: row.customerPhone || "—",
        area: row.deliveryArea || "—",
      }))
    : mockCustomers;

  const filtered = customers.filter((c) =>
    `${c.name} ${c.phone} ${c.orderId} ${c.area}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const paginated = paginateItems(filtered, page, pageSize);
  return (
    <ManagerShell active="customers">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <h1 className="font-headline text-headline-md">Customer Information</h1>
        <span className="px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
          Order Support View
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
              onClick={() => void loadCustomers()}
              className="px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <p role="status" className="font-body text-body-sm text-light-on-surface-variant">
            Loading active order support contacts...
          </p>
        ) : null}
        <div>
          <input
            type="search"
            aria-label="Search support customers"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search customer, order ID, or area..."
            className="min-h-11 w-full sm:w-72 rounded-full border border-light-outline-variant bg-light-surface-lowest px-gutter-md py-gutter-xs font-body text-body-sm"
          />
        </div>
        <div className="rounded-xl bg-light-surface-lowest border border-light-outline-variant shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container">
              <tr>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Customer
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Contact Number
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Active Order
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Delivery Area
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {paginated.items.map((customer) => (
                <tr key={customer.orderId}>
                  <td className="px-gutter-lg py-gutter-md font-title text-title-md">
                    {customer.name}
                  </td>
                  <td className="px-gutter-lg py-gutter-md tabular-nums">
                    <a
                      href={`tel:${customer.phone.replace(/[^+\d]/g, "")}`}
                      className="inline-flex items-center min-h-6 hover:underline"
                    >
                      {customer.phone}
                    </a>
                  </td>
                  <td className="px-gutter-lg py-gutter-md font-mono text-mono-md">
                    <Link
                      to="/manager/orders/$orderId"
                      params={{ orderId: customer.orderId }}
                      className="inline-flex items-center min-h-6 hover:underline"
                    >
                      #{customer.orderId}
                    </Link>
                  </td>
                  <td className="px-gutter-lg py-gutter-md">{customer.area}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-gutter-lg py-gutter-md text-light-on-surface-variant"
                  >
                    No matching customers.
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
          itemLabel="customers"
        />
      </main>
    </ManagerShell>
  );
}
