import { createFileRoute } from "@tanstack/react-router";
import { ManagerShell } from "@/components/layout/ManagerShell";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { formatProductPrice } from "@/lib/pricing";
import { paginateItems } from "@/lib/pagination";
import { PaginationControls } from "@/components/common/PaginationControls";
import { shouldUseBackendApi } from "@/services/api";
import { managerMenuService, type ManagerMenuItem } from "@/services/manager-menu-service";
import { menuActions } from "@/stores/menu-store";
import { privateHead } from "@/lib/seo";
export const Route = createFileRoute("/manager/menu")({
  head: () =>
    privateHead(
      "Manager — Menu Management | House of Munch",
      "Manager menu availability management.",
    ),
  component: ManagerPage,
});
function ManagerPage() {
  const apiMode = shouldUseBackendApi();
  const [items, setItems] = useState<ManagerMenuItem[]>(() => managerMenuService.list());
  const [loading, setLoading] = useState(() => apiMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const loadMenu = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setLoadError(null);
    try {
      const list = await managerMenuService.listFromBackend();
      setItems(list);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load menu availability.");
    } finally {
      setLoading(false);
    }
  }, [apiMode]);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  const filtered = items.filter(({ product, category }) =>
    `${product.name} ${category}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const paginated = paginateItems(filtered, page, pageSize);
  function toggleAvailability(id: string) {
    if (apiMode) {
      toast.info("Read-only shift stock view: only the Owner Admin can modify menu availability.");
      return;
    }
    const item = items.find((entry) => entry.product.id === id);
    if (!item) return;
    const nextAvailable = !item.product.available;
    menuActions.setProductAvailability(id, nextAvailable);
    setItems((previous) =>
      previous.map((entry) =>
        entry.product.id === id
          ? {
              ...entry,
              product: {
                ...entry.product,
                available: nextAvailable,
              },
            }
          : entry,
      ),
    );
    toast(`Demo: ${item.product.name} marked ${nextAvailable ? "in stock" : "out of stock"}.`);
  }
  return (
    <ManagerShell active="menu">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between">
        <h1 className="font-headline text-headline-md">Menu Availability (Authorized Access)</h1>
        <span className="px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
          {apiMode
            ? "Read-Only Stock View • Owner Controls Edits"
            : "Toggle Availability Only • Delete Restricted"}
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
              onClick={() => void loadMenu()}
              className="px-gutter-md py-gutter-xs rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <p role="status" className="font-body text-body-sm text-light-on-surface-variant">
            Loading kitchen menu availability...
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <input
            type="search"
            aria-label="Search menu availability"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search dish or category..."
            className="min-h-11 w-full sm:w-64 rounded-full border border-light-outline-variant bg-light-surface-lowest px-gutter-md py-gutter-xs font-body text-body-sm"
          />
        </div>
        <div className="rounded-xl bg-light-surface-lowest border border-light-outline-variant shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container">
              <tr>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Dish
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Category
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Price
                </th>
                <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Stock Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {paginated.items.map(({ product, category }) => (
                <tr key={product.id}>
                  <td className="px-gutter-lg py-gutter-md font-title text-title-md">
                    {product.name}
                  </td>
                  <td className="px-gutter-lg py-gutter-md">{category}</td>
                  <td className="px-gutter-lg py-gutter-md tabular-nums">
                    {formatProductPrice(product)}
                  </td>
                  <td className="px-gutter-lg py-gutter-md">
                    {apiMode ? (
                      <span
                        className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm ${product.available ? "bg-success text-on-success" : "bg-error text-on-error"}`}
                      >
                        {product.available ? "In Stock" : "Out of Stock"}
                      </span>
                    ) : (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={product.available}
                        aria-label={`${product.name} availability`}
                        onClick={() => toggleAvailability(product.id)}
                        className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm ${product.available ? "bg-success text-on-success" : "bg-error text-on-error"}`}
                      >
                        {product.available ? "In Stock" : "Marked Out of Stock"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-gutter-lg py-gutter-md text-light-on-surface-variant"
                  >
                    No matching dishes.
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
          itemLabel="dishes"
        />
      </main>
    </ManagerShell>
  );
}
